"""Generation: closure, domain scoping, and baseline reuse."""

from __future__ import annotations

import re
import unittest
from dataclasses import replace

from twake_profile_editor.generator import (
    Generated,
    Scope,
    UnscopedDomainRule,
    baselines_for,
    domain_scope,
    generate,
)
from twake_profile_editor.inventory import INVENTORY
from twake_profile_editor.model import Application, Inventory, Kind, Mode, must, page
from twake_profile_editor.profiles import IncludeDirective, find_profile, profiles_for
from twake_profile_editor.resolver import Resolver, Rule

MAIL_GLOBAL = Scope(Application.MAIL, Mode.GLOBAL)
MAIL_DOMAIN = Scope(Application.MAIL, Mode.DOMAIN)
CALENDAR_GLOBAL = Scope(Application.CALENDAR, Mode.GLOBAL)
CALENDAR_DOMAIN = Scope(Application.CALENDAR, Mode.DOMAIN)


def grant_all(scope: Scope) -> dict[str, bool]:
    scoped = INVENTORY.for_scope(scope.application, scope.mode)
    return {node.id: True for node in scoped.nodes}


def endpoints_of(generated: Generated) -> set[tuple[str, str]]:
    return {
        (verb, rule.endpoint)
        for rule in generated.rules
        if isinstance(rule, Rule)
        for verb in (rule.verb or ())
    }


#: The rules the vendored mail baseline holds and webadmin-proxy's own copy does not
#: (UPSTREAM.md, "Known, deliberate difference").
VENDORED_ONLY_MAIL_RULES = (
    Rule(endpoint="/users/%@{domain}/templates?action=provision&from=%@{domain}", verb=("POST",)),
    Rule(endpoint="/users/{user}/templates", verb=("POST",), denied=True),
    Rule(endpoint="/domains/{domain}/templates?action=provision&from=%@{domain}", verb=("POST",)),
    Rule(endpoint="/domains/{targetDomain}/templates", verb=("POST",), denied=True),
    Rule(endpoint="/mappings/sources/{target}", denied=True),
)

#: The grants webadmin-proxy's own mail baseline holds and the vendored one does not.
UPSTREAM_ONLY_MAIL_GRANTS = (Rule(endpoint="/mappings/sources/%@{domain}"),)


def upstream_mail_baseline():
    """The proxy's own classpath copy, which an include really expands to.

    The vendored one minus its local security differences, plus the reverse
    lookup grant upstream still holds (see UPSTREAM.md).
    """
    vendored = find_profile("classpath://functional-admin-mail-baseline.json")
    rules = tuple(rule for rule in vendored.rules if rule not in VENDORED_ONLY_MAIL_RULES)
    assert len(rules) == len(vendored.rules) - len(VENDORED_ONLY_MAIL_RULES)
    return replace(vendored, rules=(*rules, *UPSTREAM_ONLY_MAIL_GRANTS))


#: The vendored calendar baseline binds the legacy resource list to ``GET``;
#: webadmin-proxy's own copy grants every verb on it (UPSTREAM.md, #1028).
VENDORED_CALENDAR_RESOURCES_LIST = Rule(endpoint="/resources?domain={domain}", verb=("GET",))
UPSTREAM_CALENDAR_RESOURCES_LIST = Rule(endpoint="/resources?domain={domain}")


CALENDAR_ALIASES_DENY = Rule(
    endpoint="/domains/{targetDomain}/aliases/{source}", verb=("PUT", "DELETE"), denied=True
)


def upstream_calendar_baseline():
    """The proxy's own copy of the calendar baseline, which an include really expands to."""
    vendored = find_profile("classpath://functional-admin-calendar-baseline.json")
    assert VENDORED_CALENDAR_RESOURCES_LIST in vendored.rules
    rules = tuple(
        UPSTREAM_CALENDAR_RESOURCES_LIST if rule == VENDORED_CALENDAR_RESOURCES_LIST else rule
        for rule in vendored.rules
    )
    return replace(vendored, rules=rules)


def _is_unreleased_tenant_deny(rule: Rule) -> bool:
    """The account, domain, quota, space and admin denies webadmin-proxy 1.2.1 lacks."""
    return rule.denied and rule.endpoint in (
        "/domains/{targetDomain}?action=deleteData",
        "/domains/{targetDomain}",
        "/users/{targetUser}",
        "/quota/users/{targetUser}",
        "/quota/domains/{targetDomain}",
        "/domains/{targetDomain}/team-mailboxes/{name}/space",
        "/spaces/bindings/{targetDomain}/{name}",
        "/domains/{targetDomain}/admins/{user}",
    )


def _released(baseline, denies: int):
    rules = tuple(rule for rule in baseline.rules if not _is_unreleased_tenant_deny(rule))
    assert len(rules) == len(baseline.rules) - denies
    return replace(baseline, rules=rules)


def released_mail_baseline():
    """The mail baseline an include expands to on webadmin-proxy 1.2.1."""
    return _released(upstream_mail_baseline(), denies=7)


def released_calendar_baseline():
    """The calendar baseline an include expands to on webadmin-proxy 1.2.1."""
    baseline = _released(upstream_calendar_baseline(), denies=3)
    # The mail baseline of 1.2.1 already has this deny, the calendar one does not
    assert CALENDAR_ALIASES_DENY in baseline.rules
    return replace(baseline, rules=tuple(rule for rule in baseline.rules if rule != CALENDAR_ALIASES_DENY))


#: The rules of the vendored support profile that webadmin-proxy 1.2.1, its latest
#: release, does not have.
UNRELEASED_SUPPORT_RULES = (
    Rule(endpoint="/users/{user}/mailboxes?task=restore", verb=("POST",), denied=True),
    Rule(endpoint="/messages", verb=("DELETE",), denied=True),
    Rule(endpoint="/users/{user}/mailboxes/*", verb=("POST", "PATCH"), denied=True),
)


def released_support_baseline():
    """The support profile an include expands to on webadmin-proxy 1.2.1."""
    vendored = find_profile("classpath://linagora-mail-support-profile.json")
    rules = tuple(rule for rule in vendored.rules if rule not in UNRELEASED_SUPPORT_RULES)
    assert len(rules) == len(vendored.rules) - len(UNRELEASED_SUPPORT_RULES)
    return replace(vendored, rules=rules)


def support_over_upstream_mail_baseline():
    """The vendored support profile, its mail baseline include expanded to the proxy's copy."""
    vendored = find_profile("classpath://linagora-mail-support-profile.json")
    mail_baseline = find_profile("classpath://functional-admin-mail-baseline.json").rules
    own = vendored.rules[: len(vendored.rules) - len(mail_baseline)]
    assert vendored.rules[len(own):] == mail_baseline
    return replace(vendored, rules=(*own, *upstream_mail_baseline().rules))


def expand(rules, baseline) -> list[Rule]:
    """Replace the include directive by the baseline's rules, as the proxy does."""
    return [
        expanded_rule
        for rule in rules
        for expanded_rule in (baseline.rules if isinstance(rule, IncludeDirective) else [rule])
    ]


# ---------------------------------------------------------------------------
# Downward closure
# ---------------------------------------------------------------------------


# ---------------------------------------------------------------------------
# Emission shape
# ---------------------------------------------------------------------------


# ---------------------------------------------------------------------------
# Domain scoping
# ---------------------------------------------------------------------------


# ---------------------------------------------------------------------------
# Baseline reuse
# ---------------------------------------------------------------------------


class GeneratorTest(unittest.TestCase):
    def test_an_action_inside_a_refused_page_is_dropped(self):
        answers = grant_all(MAIL_GLOBAL)
        answers["domains"] = False
        generated = generate(INVENTORY, MAIL_GLOBAL, answers)
        assert ("GET", "/domains") not in endpoints_of(generated)
        assert ("PUT", "/domains/{domain}") not in endpoints_of(generated)



    def test_overruled_answers_are_reported_rather_than_silently_applied(self):
        answers = grant_all(MAIL_GLOBAL)
        answers["domains"] = False  # but everything below stayed true
        generated = generate(INVENTORY, MAIL_GLOBAL, answers)
        overruled = {correction.node_id for correction in generated.corrections}
        assert "domains.aliases" in overruled
        assert "domains.aliases.add" in overruled
        assert all("domains" in node_id for node_id in overruled)



    def test_a_refused_add_alias_refuses_keeping_a_renamed_team_mailbox_old_address(self):
        """Both questions grant the same call: the grant must not undo the refusal (#1029)."""
        for scope, baseline_uri in (
            (MAIL_GLOBAL, "classpath://linagora-mail-support-profile.json"),
            (MAIL_DOMAIN, "classpath://functional-admin-mail-baseline.json"),
        ):
            with self.subTest(scope=scope):
                baseline = find_profile(baseline_uri)
                answers = grant_all(scope)
                answers["users.aliases.add"] = False
                generated = generate(INVENTORY, scope, answers, baseline)

                corrections = {c.node_id: c for c in generated.corrections}
                kept = corrections["domains.team-mailboxes.rename-keep-old-address"]
                assert "users.aliases.add" in kept.reason.en
                assert "users.aliases.add" in kept.reason.fr
                pattern = "/address/aliases/{username}/sources/{alias}"
                if scope.is_domain:
                    pattern = domain_scope(pattern)
                assert ("PUT", pattern) not in generated.granted
                assert Resolver(expand(generated.rules, baseline)).is_allowed("PUT", pattern) is False

    def test_a_refused_users_page_refuses_keeping_a_renamed_team_mailbox_old_address(self):
        answers = grant_all(MAIL_GLOBAL)
        answers["users"] = False
        generated = generate(INVENTORY, MAIL_GLOBAL, answers)
        overruled = {correction.node_id for correction in generated.corrections}
        assert "domains.team-mailboxes.rename-keep-old-address" in overruled
        assert ("PUT", "/address/aliases/{username}/sources/{alias}") not in generated.granted

    def test_a_granted_add_alias_keeps_the_old_address_question_granted(self):
        generated = generate(INVENTORY, MAIL_GLOBAL, grant_all(MAIL_GLOBAL))
        assert generated.corrections == []
        assert ("PUT", "/address/aliases/{username}/sources/{alias}") in generated.granted

    def test_corrections_are_reported_in_both_languages(self):
        answers = grant_all(MAIL_GLOBAL)
        answers["domains"] = False
        correction = generate(INVENTORY, MAIL_GLOBAL, answers).corrections[0]
        assert correction.reason.en != correction.reason.fr
        assert correction.reason.fr



    def test_granting_nothing_produces_a_profile_denying_every_call(self):
        """An empty list would allow every call: webadmin-proxy skips the check."""
        for scope in (MAIL_GLOBAL, MAIL_DOMAIN):
            generated = generate(INVENTORY, scope, {})
            assert generated.to_json() == [{"denied": True, "endpoint": "/*"}]
            assert generated.warnings
            resolver = Resolver(generated.rules)
            for verb in ("GET", "POST", "PUT", "DELETE", "PATCH"):
                assert not resolver.is_allowed(verb, "/users/a@a.org")
                assert not resolver.is_allowed(verb, "/")



    def test_verbs_on_one_endpoint_are_merged_into_a_single_rule(self):
        generated = generate(INVENTORY, MAIL_GLOBAL, grant_all(MAIL_GLOBAL))
        domain_rules = [
            rule
            for rule in generated.rules
            if isinstance(rule, Rule) and rule.endpoint == "/domains/{domain}"
        ]
        assert len(domain_rules) == 1
        assert set(domain_rules[0].verb) == {"PUT", "DELETE"}



    def test_an_endpoint_shared_by_two_components_is_emitted_once(self):
        generated = generate(INVENTORY, MAIL_GLOBAL, grant_all(MAIL_GLOBAL))
        endpoints = [rule.endpoint for rule in generated.rules if isinstance(rule, Rule)]
        assert len(endpoints) == len(set(endpoints))



    def test_the_frontend_gate_is_emitted_next_to_the_call_it_guards(self):
        """Without the gate the reindex button would never be rendered."""
        generated = generate(INVENTORY, MAIL_GLOBAL, grant_all(MAIL_GLOBAL))
        emitted = endpoints_of(generated)
        assert ("POST", "/users/{username}/mailboxes?task=reIndex") in emitted
        assert ("POST", "/users/{username}/mailboxes") in emitted



    def test_output_is_deterministic(self):
        answers = grant_all(MAIL_DOMAIN)
        first = generate(INVENTORY, MAIL_DOMAIN, answers).to_json()
        second = generate(INVENTORY, MAIL_DOMAIN, answers).to_json()
        assert first == second



    def test_global_mode_leaves_patterns_alone(self):
        generated = generate(INVENTORY, MAIL_GLOBAL, grant_all(MAIL_GLOBAL))
        assert ("GET", "/users") in endpoints_of(generated)
        assert not any("%@" in rule.endpoint for rule in generated.rules if isinstance(rule, Rule))



    def test_domain_mode_emits_the_matching_claim_restriction(self):
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN))
        assert generated.restrictions == {
            "domain": {"backing.claim": "email", "operator": "HAS_DOMAIN"}
        }



    def test_global_mode_emits_no_restriction(self):
        generated = generate(INVENTORY, MAIL_GLOBAL, grant_all(MAIL_GLOBAL))
        assert generated.restrictions == {}



    def test_the_output_is_a_bare_rule_array_an_include_can_point_at(self):
        """A client entry references the file directly, so no wrapper object."""
        emitted = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN)).to_json()
        assert isinstance(emitted, list)
        assert all(isinstance(entry, dict) and "endpoint" in entry for entry in emitted)



    def test_the_restrictions_stay_out_of_the_include_target(self):
        """An include target holds rules only; the restrictions belong to the client."""
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN))
        assert generated.restrictions
        assert not any("url.patterns.restrictions" in entry for entry in generated.to_json())



    def test_every_domain_rule_is_pinned_to_the_domain_without_exemption(self):
        for application in Application:
            scope = Scope(application, Mode.DOMAIN)
            generated = generate(INVENTORY, scope, grant_all(scope))
            unscoped = [
                rule.endpoint
                for rule in generated.rules
                if isinstance(rule, Rule) and "{domain}" not in rule.endpoint
            ]
            assert unscoped == [], application
            assert generated.warnings == [], application

    def test_a_domain_admin_only_reaches_the_mailing_lists_of_the_domain(self):
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN))
        # What HAS_DOMAIN does for an administrator of a.org
        resolver = Resolver(
            [replace(rule, endpoint=rule.endpoint.replace("{domain}", "a.org")) for rule in generated.rules]
        )
        for verb in ("GET", "PUT", "DELETE"):
            assert resolver.is_allowed(verb, "/mailingLists/all@a.org")
            assert resolver.is_allowed(verb, "/mailingLists/all@lists.a.org")
        assert resolver.is_allowed("PUT", "/mailingLists/all@a.org/members/x@else.org")
        for path in (
            "/mailingLists/all@b.org",
            "/mailingLists/all@b.org/members/x@a.org",
            "/mailingLists/all@b.org/owners/x@a.org",
        ):
            assert not resolver.is_allowed("GET", path), path
            assert not resolver.is_allowed("PUT", path), path
            assert not resolver.is_allowed("DELETE", path), path

    def test_a_domain_admin_only_reindexes_the_contact_autocomplete_of_the_domain(self):
        generated = generate(INVENTORY, CALENDAR_DOMAIN, grant_all(CALENDAR_DOMAIN))
        # What HAS_DOMAIN does for an administrator of a.org
        resolver = Resolver(
            [replace(rule, endpoint=rule.endpoint.replace("{domain}", "a.org"))
             for rule in generated.rules if isinstance(rule, Rule)]
        )
        assert resolver.is_allowed("POST", "/domains/a.org/contacts/autocomplete?task=reindex")
        assert resolver.is_allowed("POST", "/users/alice@a.org/contacts/autocomplete?task=reindex")
        for path in (
            "/contacts/autocomplete?task=reindex",
            "/domains/b.org/contacts/autocomplete?task=reindex",
            "/users/bob@b.org/contacts/autocomplete?task=reindex",
            "/users/bob@b.org/contacts/autocomplete?task=reindex&domain=a.org",
        ):
            assert not resolver.is_allowed("POST", path), path

    def test_a_platform_operator_reindexes_the_contact_autocomplete_of_everyone(self):
        generated = generate(INVENTORY, CALENDAR_GLOBAL, grant_all(CALENDAR_GLOBAL))
        assert Resolver(generated.rules).is_allowed("POST", "/contacts/autocomplete?task=reindex")

    def test_a_domain_admin_cannot_start_the_platform_wide_spaces_sync(self):
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN))
        assert not Resolver(generated.rules).is_allowed("POST", "/spaces?action=sync")

    def test_a_domain_admin_cannot_bind_a_team_mailbox_of_its_domain_to_a_deleted_space(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline)
        for resolver in (
            Resolver(generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN)).rules),
            Resolver(baseline.rules),
            Resolver(expand(generated.rules, baseline)),
        ):
            assert not resolver.is_allowed("PUT", "/spaces/bindings/a.org/sales")

    def test_a_platform_operator_may_bind_a_team_mailbox_to_a_deleted_space(self):
        generated = generate(INVENTORY, MAIL_GLOBAL, grant_all(MAIL_GLOBAL))
        assert Resolver(generated.rules).is_allowed("PUT", "/spaces/bindings/a.org/sales")

    def test_a_domain_admin_cannot_copy_the_directory_of_another_domain(self):
        for application in Application:
            scope = Scope(application, Mode.DOMAIN)
            generated = generate(INVENTORY, scope, grant_all(scope))
            resolver = Resolver([rule for rule in generated.rules if isinstance(rule, Rule)])
            assert not resolver.is_allowed(
                "POST", "/domains/a.org/addressbooks/dab?action=copyFrom&sourceDomain=b.org"
            ), application

    def test_a_platform_operator_may_copy_the_directory_of_another_domain(self):
        scope = Scope(Application.CALENDAR, Mode.GLOBAL)
        generated = generate(INVENTORY, scope, grant_all(scope))
        assert Resolver(generated.rules).is_allowed(
            "POST", "/domains/a.org/addressbooks/dab?action=copyFrom&sourceDomain=b.org"
        )

    PROVISION_FROM_OTHER_DOMAIN = (
        "/users/a@a.org/templates?action=provision&from=b@b.org&folderName=INBOX",
        "/domains/a.org/templates?action=provision&from=b@b.org&folderName=INBOX",
    )
    PROVISION_FROM_OWN_DOMAIN = (
        "/users/a@a.org/templates?action=provision&from=c@a.org&folderName=Templates",
        "/domains/a.org/templates?action=provision&from=c@a.org&folderName=Templates",
    )

    def test_a_domain_admin_cannot_provision_templates_from_another_domain(self):
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN))
        resolver = Resolver(generated.rules)
        for url in self.PROVISION_FROM_OTHER_DOMAIN:
            assert not resolver.is_allowed("POST", url), url
        for url in self.PROVISION_FROM_OWN_DOMAIN:
            assert resolver.is_allowed("POST", url), url

    def test_the_mail_baseline_cannot_provision_templates_from_another_domain(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline)
        for resolver in (
            Resolver(baseline.rules),
            Resolver(expand(generated.rules, baseline)),
            Resolver(expand(generated.rules, upstream_mail_baseline())),
        ):
            for url in self.PROVISION_FROM_OTHER_DOMAIN:
                assert not resolver.is_allowed("POST", url), url
            for url in self.PROVISION_FROM_OWN_DOMAIN:
                assert resolver.is_allowed("POST", url), url

    PLATFORM_WIDE_TASKS = (
        "/messages?user=a@a.org&action=triage",
        "/messages?task=SolveInconsistencies",
        "/quota/users?domain=a.org&task=RecomputeCurrentQuotas",
    )

    def test_the_mail_baseline_refuses_the_platform_wide_message_and_quota_tasks(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline)
        for resolver in (Resolver(baseline.rules), Resolver(expand(generated.rules, baseline))):
            for url in self.PLATFORM_WIDE_TASKS:
                assert not resolver.is_allowed("POST", url), url

    def test_the_mail_baseline_keeps_the_user_cleanup_and_the_domain_quota_listing(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline)
        for resolver in (Resolver(baseline.rules), Resolver(expand(generated.rules, baseline))):
            assert resolver.is_allowed("DELETE", "/messages?user={username}&mailbox=Trash")
            assert resolver.is_allowed("DELETE", "/messages?user=a@a.org&mailbox=Spam&olderThan=5d")
            assert resolver.is_allowed("GET", "/quota/users?domain=a.org")

    #: Backend writes the frontend never calls, which the mail baseline's verb-less
    #: /domains/{domain} and /users/%@{domain} rules used to grant to every tenant role:
    #: PUT /users/{user}?force resets a password, DELETE /domains/{domain} unregisters it.
    NEVER_GRANTED_TO_A_TENANT = (
        ("PUT", "/users/bob@a.org?force"),
        ("PUT", "/users/new@a.org"),
        ("DELETE", "/users/bob@a.org"),
        ("PUT", "/domains/a.org"),
        ("DELETE", "/domains/a.org"),
        ("PUT", "/quota/users/bob@a.org"),
        ("PUT", "/quota/domains/a.org"),
    )

    QUOTA_WRITES = tuple(
        (verb, f"{base}/{limit}")
        for base in ("/quota/users/bob@a.org", "/quota/domains/a.org")
        for limit in ("count", "size")
        for verb in ("PUT", "DELETE")
    )

    #: The base route sets both limits at once: the frontend never calls it, but a
    #: refused "save" must not leave it to the baseline's /domains/{domain}/* allow.
    TEAM_MAILBOX_QUOTA_WRITES = (
        ("PUT", "/domains/a.org/team-mailboxes/sales/quota/limit"),
        *(
            (verb, f"/domains/a.org/team-mailboxes/sales/quota/limit/{limit}")
            for limit in ("count", "size")
            for verb in ("PUT", "DELETE")
        ),
    )

    REFUSED_TO_A_READ_ONLY_TENANT = (
        *NEVER_GRANTED_TO_A_TENANT,
        *QUOTA_WRITES,
        *TEAM_MAILBOX_QUOTA_WRITES,
        ("POST", "/domains/a.org?action=deleteData"),
        ("POST", "/users/bob@a.org?action=deleteData"),
        ("POST", "/domains/a.org/templates?action=provision&from=ceo@a.org&folderName=INBOX&prune=true"),
        ("POST", "/users/bob@a.org/templates?action=provision&from=ceo@a.org"),
    )

    @staticmethod
    def read_only(scope: Scope) -> dict[str, bool]:
        """Every page and section granted, every action refused: a support agent."""
        scoped = INVENTORY.for_scope(scope.application, scope.mode)
        return {node.id: node.kind is not Kind.ACTION for node in scoped.nodes}

    def test_a_read_only_tenant_profile_refuses_every_write_of_the_mail_baseline(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, self.read_only(MAIL_DOMAIN), baseline)
        resolver = Resolver(expand(generated.rules, baseline))
        for verb, url in self.REFUSED_TO_A_READ_ONLY_TENANT:
            assert not resolver.is_allowed(verb, url), f"{verb} {url}"
        assert resolver.is_allowed("GET", "/quota/users/bob@a.org")
        assert resolver.is_allowed("GET", "/quota/domains/a.org")
        assert resolver.is_allowed("GET", "/domains/a.org/team-mailboxes/sales/quota")

    def test_a_read_only_tenant_profile_refuses_every_write_of_the_released_mail_baseline(self):
        """webadmin-proxy 1.2.1 has none of the account, domain and quota denies."""
        vendored = find_profile("classpath://functional-admin-mail-baseline.json")
        released = released_mail_baseline()
        for verb, url in self.NEVER_GRANTED_TO_A_TENANT:
            assert Resolver(released.rules).is_allowed(verb, url), f"{verb} {url}"
        generated = generate(INVENTORY, MAIL_DOMAIN, self.read_only(MAIL_DOMAIN), vendored)
        resolver = Resolver(expand(generated.rules, released))
        for verb, url in self.REFUSED_TO_A_READ_ONLY_TENANT:
            assert not resolver.is_allowed(verb, url), f"{verb} {url}"
        assert resolver.is_allowed("GET", "/quota/users/bob@a.org")
        assert resolver.is_allowed("GET", "/users/bob@a.org/mailboxes")

        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), vendored)
        resolver = Resolver(expand(generated.rules, released))
        for verb, url in self.NEVER_GRANTED_TO_A_TENANT:
            assert not resolver.is_allowed(verb, url), f"{verb} {url}"
        for verb, url in self.QUOTA_WRITES:
            assert resolver.is_allowed(verb, url), f"{verb} {url}"

    def test_a_calendar_tenant_profile_refuses_the_domain_writes_of_the_released_baseline(self):
        vendored = find_profile("classpath://functional-admin-calendar-baseline.json")
        released = released_calendar_baseline()
        writes = (
            ("POST", "/domains/a.org?action=deleteData"),
            ("PUT", "/domains/a.org"),
            ("DELETE", "/domains/a.org"),
            ("PUT", "/users/bob@a.org?force"),
            ("DELETE", "/users/bob@a.org"),
            ("POST", "/domains/a.org/team-calendars"),
            ("DELETE", "/domains/a.org/team-calendars/some-id"),
            ("POST", "/domains/a.org/team-calendars/some-id/members/invitee"),
            ("DELETE", "/domains/a.org/team-addressbooks/some-id"),
            ("DELETE", "/addressbook/domain-members/a.org"),
        )
        generated = generate(INVENTORY, CALENDAR_DOMAIN, self.read_only(CALENDAR_DOMAIN), vendored)
        resolver = Resolver(expand(generated.rules, released))
        for verb, url in writes:
            assert Resolver(released.rules).is_allowed(verb, url), f"{verb} {url}"
            assert not resolver.is_allowed(verb, url), f"{verb} {url}"

    def test_refusing_a_quota_update_refuses_setting_both_limits_at_once(self):
        """In GLOBAL mode too, where no fallback deny applies."""
        for baseline in baselines_for(MAIL_GLOBAL):
            answers = {**grant_all(MAIL_GLOBAL), "users.quota.save": False, "domains.quota.save": False}
            generated = generate(INVENTORY, MAIL_GLOBAL, answers, baseline)
            resolver = Resolver(expand(generated.rules, baseline))
            assert not resolver.is_allowed("PUT", "/quota/users/bob@a.org"), baseline.uri
            assert not resolver.is_allowed("PUT", "/quota/domains/a.org"), baseline.uri

    def test_a_read_only_profile_refuses_the_user_writes_of_the_released_baselines(self):
        """In GLOBAL mode too: no question names these calls, the console never makes them."""
        writes = (
            ("PUT", "/users/bob@a.org?force"),
            ("DELETE", "/users/bob@a.org"),
            ("DELETE", "/users/bob@a.org/authorizedUsers"),
            ("DELETE", "/deletedMessages/users/bob@a.org/messages/some-id"),
        )
        for scope, baseline in (
            (MAIL_GLOBAL, released_support_baseline()),
            (MAIL_GLOBAL, released_mail_baseline()),
            (MAIL_DOMAIN, released_mail_baseline()),
        ):
            rules = generate(INVENTORY, scope, self.read_only(scope), baseline).rules
            resolver = Resolver(expand(rules, baseline))
            for verb, url in writes:
                assert not resolver.is_allowed(verb, url), f"{scope} {baseline.uri} {verb} {url}"

    def test_a_tenant_profile_granting_nothing_over_a_baseline_denies_every_call(self):
        """The include would come without the restriction pinning it to the domain."""
        for scope in (MAIL_DOMAIN, CALENDAR_DOMAIN):
            for baseline in baselines_for(scope):
                generated = generate(INVENTORY, scope, {}, baseline)
                assert generated.to_json() == [{"denied": True, "endpoint": "/*"}]
                assert generated.warnings

    def test_a_tenant_profile_over_a_baseline_always_carries_the_restriction(self):
        for scope in (MAIL_DOMAIN, CALENDAR_DOMAIN):
            for baseline in baselines_for(scope):
                generated = generate(INVENTORY, scope, self.read_only(scope), baseline)
                assert generated.restrictions["domain"]["operator"] == "HAS_DOMAIN"

    def test_a_platform_operator_profile_is_never_the_baseline_of_a_tenant_profile(self):
        for scope in (MAIL_DOMAIN, CALENDAR_DOMAIN):
            assert [profile.uri for profile in baselines_for(scope)] == [
                f"classpath://functional-admin-{scope.application.value.lower()}-baseline.json"
            ]
            for baseline in set(profiles_for(scope.application)) - set(baselines_for(scope)):
                with self.assertRaises(UnscopedDomainRule):
                    generate(INVENTORY, scope, grant_all(scope), baseline)
        assert baselines_for(MAIL_GLOBAL) == profiles_for(Application.MAIL)

    #: Calls giving a team mailbox to a user, whose answer tells whether that user exists.
    TEAM_MAILBOX_USER_WRITES = (
        "/domains/a.org/team-mailboxes/sales/members/{}",
        "/domains/a.org/team-mailboxes/sales/extraSenders/{}",
        "/domains/a.org/team-mailboxes/sales/mailboxes/INBOX/extraAcl/{}",
        # Work%2F2025, as webadmin-proxy 1.2.1 reads it: the whole path decoded
        "/domains/a.org/team-mailboxes/sales/mailboxes/Work/2025/extraAcl/{}",
    )

    def test_a_tenant_profile_only_gives_a_team_mailbox_to_users_of_its_domain(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline)
        resolver = Resolver(expand(generated.rules, upstream_mail_baseline()))
        for url in self.TEAM_MAILBOX_USER_WRITES:
            assert resolver.is_allowed("PUT", url.format("bob@a.org")), url
            assert not resolver.is_allowed("PUT", url.format("eve@b.org")), url
            # x%2Fy@b.org, as webadmin-proxy 1.2.1 reads it
            assert not resolver.is_allowed("PUT", url.format("x/y@b.org")), url
            assert resolver.is_allowed("DELETE", url.format("eve@b.org")), url
            # The console still shows the buttons
            assert resolver.is_allowed("PUT", url.format("{username}")), url

    def test_a_calendar_tenant_profile_only_names_administrators_of_its_domain(self):
        baseline = find_profile("classpath://functional-admin-calendar-baseline.json")
        generated = generate(INVENTORY, CALENDAR_DOMAIN, grant_all(CALENDAR_DOMAIN), baseline)
        for proxy_copy in (upstream_calendar_baseline(), released_calendar_baseline()):
            resolver = Resolver(expand(generated.rules, proxy_copy))
            assert resolver.is_allowed("PUT", "/domains/a.org/admins/bob@a.org")
            assert not resolver.is_allowed("PUT", "/domains/a.org/admins/eve@b.org")
            assert not resolver.is_allowed("PUT", "/domains/a.org/admins/x/y@b.org")
            assert resolver.is_allowed("DELETE", "/domains/a.org/admins/eve@b.org")

    def test_a_calendar_tenant_never_writes_domain_aliases(self):
        """The answer tells whether the source domain, of any tenant, is hosted."""
        vendored = find_profile("classpath://functional-admin-calendar-baseline.json")
        released = released_calendar_baseline()
        generated = generate(INVENTORY, CALENDAR_DOMAIN, grant_all(CALENDAR_DOMAIN), vendored)
        for verb in ("PUT", "DELETE"):
            url = "/domains/a.org/aliases/b.org"
            assert Resolver(released.rules).is_allowed(verb, url), verb
            assert not Resolver(vendored.rules).is_allowed(verb, url), verb
            for proxy_copy in (upstream_calendar_baseline(), released):
                assert not Resolver(expand(generated.rules, proxy_copy)).is_allowed(verb, url), verb

    def test_a_refused_export_or_import_is_refused_whatever_the_spelling_of_its_action(self):
        """The calendar side service trims the action and ignores its case."""
        routes = [
            (scope, node.id, pattern, action)
            for scope in (CALENDAR_GLOBAL, CALENDAR_DOMAIN)
            for node in INVENTORY.for_scope(scope.application, scope.mode).nodes
            for endpoint in node.endpoints
            for _, pattern in endpoint.keys
            for action in ("export", "import")
            if pattern.endswith(f"?action={action}")
        ]
        assert len(routes) > 20
        for scope, node_id, pattern, action in routes:
            other = {"export": "import", "import": "export"}[action]
            path = pattern.partition("?")[0]
            for variable, value in (
                ("{domain}", "a.org"), ("{username}", "bob@a.org"), ("{targetDomain}", "a.org")
            ):
                path = path.replace(variable, value)
            path = re.sub(r"\{[^}]+\}", "some-id", path)
            others = [n for s, n, p, a in routes if (s, a) == (scope, other) and p == pattern.replace(action, other)]
            for baseline in baselines_for(scope):
                answers = {**grant_all(scope), node_id: False}
                generated = generate(INVENTORY, scope, answers, baseline)
                resolver = Resolver(expand(generated.rules, baseline))
                with self.subTest(scope=scope.mode.value, node=node_id, baseline=baseline.uri):
                    for spelling in (action, action.capitalize(), action.upper(), f"%20{action}", f"{action}%20"):
                        assert not resolver.is_allowed("POST", f"{path}?action={spelling}"), spelling
                    # The domain members address book has no import
                    assert not others or resolver.is_allowed("POST", f"{path}?action={other}")

    #: Writes the mail baseline grants but DOMAIN mode has no page for (webadmin-proxy#85).
    DOMAIN_SHARED_DATA_WRITES = (
        ("PUT", "/domains/a.org/signature-templates"),
        ("DELETE", "/domains/a.org/signature-templates"),
        ("POST", "/domains/a.org/contacts"),
        ("PUT", "/domains/a.org/contacts/bob@a.org"),
        ("DELETE", "/domains/a.org/contacts/bob@a.org"),
    )
    APPLY_SIGNATURES = (
        "/domains/a.org/signature-templates?action=apply&overwriteExistingSignatures=true"
    )

    def test_a_tenant_profile_never_writes_the_signature_templates_nor_the_domain_contacts(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        for answers, applies in ((self.read_only(MAIL_DOMAIN), False), (grant_all(MAIL_DOMAIN), True)):
            generated = generate(INVENTORY, MAIL_DOMAIN, answers, baseline)
            resolver = Resolver(expand(generated.rules, upstream_mail_baseline()))
            for verb, url in self.DOMAIN_SHARED_DATA_WRITES:
                assert not resolver.is_allowed(verb, url), f"{verb} {url}"
            assert resolver.is_allowed("GET", "/domains/a.org/contacts")
            assert resolver.is_allowed("GET", "/domains/a.org/signature-templates")
            assert resolver.is_allowed("POST", self.APPLY_SIGNATURES) is applies

    def test_a_calendar_tenant_profile_still_republishes_the_contacts_when_answered_yes(self):
        scope = Scope(Application.CALENDAR, Mode.DOMAIN)
        baseline = find_profile("classpath://functional-admin-calendar-baseline.json")
        generated = generate(INVENTORY, scope, grant_all(scope), baseline)
        assert Resolver(expand(generated.rules, baseline)).is_allowed(
            "POST", "/domains/a.org/contacts?action=republish"
        )

    #: Legacy calendar resource calls the side service does not scope by ``?domain`` (#1028).
    LEGACY_RESOURCE_WRITES = (
        ("POST", "/resources?domain=a.org&task=repositionWriteRights"),
        ("POST", "/resources?domain=a.org"),
        ("PUT", "/resources?domain=a.org"),
        ("PATCH", "/resources?domain=a.org"),
        ("DELETE", "/resources?domain=a.org"),
    )

    def test_a_calendar_tenant_profile_only_lists_the_legacy_resources_of_its_domain(self):
        vendored = find_profile("classpath://functional-admin-calendar-baseline.json")
        upstream = upstream_calendar_baseline()
        for answers in ({}, grant_all(CALENDAR_DOMAIN)):
            generated = generate(INVENTORY, CALENDAR_DOMAIN, answers, vendored)
            resolver = Resolver(expand(generated.rules, upstream))
            for verb, url in self.LEGACY_RESOURCE_WRITES:
                assert Resolver(upstream.rules).is_allowed(verb, url), f"{verb} {url}"
                assert not resolver.is_allowed(verb, url), f"{verb} {url}"
            if answers:
                assert resolver.is_allowed("GET", "/resources?domain=a.org")

    def test_the_vendored_calendar_baseline_lists_the_legacy_resources_only(self):
        resolver = Resolver(find_profile("classpath://functional-admin-calendar-baseline.json").rules)
        assert resolver.is_allowed("GET", "/resources?domain=a.org")
        for verb, url in self.LEGACY_RESOURCE_WRITES:
            assert not resolver.is_allowed(verb, url), f"{verb} {url}"

    def test_a_mail_tenant_profile_carries_no_calendar_resource_deny(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline)
        assert not any(isinstance(rule, Rule) and rule.endpoint == "/resources" for rule in generated.rules)

    #: Moves a user's messages into any folder that user may write (webadmin-proxy#84).
    MAILBOX_TRIAGE = (
        "/users/bob@a.org/mailboxes/INBOX/messages?action=triage",
        "/users/bob@a.org/mailboxes/INBOX/messages",
        # Work%2F2025, as webadmin-proxy 1.2.1 reads it: the whole path decoded
        "/users/bob@a.org/mailboxes/Work/2025/messages?action=triage",
    )

    def test_refusing_to_empty_a_mailbox_refuses_its_triage_over_every_mail_baseline(self):
        for scope, uri in (
            (MAIL_DOMAIN, "classpath://functional-admin-mail-baseline.json"),
            (MAIL_GLOBAL, "classpath://linagora-mail-admin-profile.json"),
            (MAIL_GLOBAL, "classpath://linagora-mail-support-profile.json"),
        ):
            baseline = find_profile(uri)
            answers = {**grant_all(scope), "users.mailboxes.clear": False}
            resolver = Resolver(expand(generate(INVENTORY, scope, answers, baseline).rules, baseline))
            for url in self.MAILBOX_TRIAGE:
                assert not resolver.is_allowed("POST", url), f"{uri} {url}"
            assert resolver.is_allowed("PUT", "/users/bob@a.org/mailboxes/Archive")
            assert resolver.is_allowed("POST", "/users/bob@a.org/mailboxes?task=reIndex")

    def test_refusing_to_empty_a_mailbox_refuses_its_triage_over_the_released_support_profile(self):
        """The proxy expands the include to its own copy, which may lack the vendored deny."""
        vendored = find_profile("classpath://linagora-mail-support-profile.json")
        released = released_support_baseline()
        answers = {**grant_all(MAIL_GLOBAL), "users.mailboxes.clear": False}
        rules = generate(INVENTORY, MAIL_GLOBAL, answers, vendored).rules
        for url in self.MAILBOX_TRIAGE:
            assert Resolver(released.rules).is_allowed("POST", url), url
            assert not Resolver(expand(rules, released)).is_allowed("POST", url), url

    def test_a_refused_call_is_refused_whatever_the_denies_of_the_proxy_baseline(self):
        """No deny of the baseline is relied on: the proxy's copy may not have it."""
        for scope in (MAIL_GLOBAL, MAIL_DOMAIN, CALENDAR_GLOBAL, CALENDAR_DOMAIN):
            for baseline in baselines_for(scope):
                answers = {} if scope.mode is Mode.GLOBAL else self.read_only(scope)
                generated = generate(INVENTORY, scope, answers, baseline)
                granted = set(generated.granted)
                if not answers:
                    assert not generated.warnings, f"{scope} {baseline.uri}"
                grants = tuple(rule for rule in baseline.rules if not rule.denied)
                upstream_only = (
                    UPSTREAM_ONLY_MAIL_GRANTS if Application.MAIL in baseline.applications else ()
                )
                without_denies = replace(baseline, rules=(*grants, *upstream_only))
                resolver = Resolver(expand(generated.rules, without_denies))
                for verb, url in endpoints_of(generate(INVENTORY, scope, grant_all(scope))):
                    if (verb, url) in granted:
                        continue
                    assert not resolver.is_allowed(verb, url), f"{scope} {baseline.uri} {verb} {url}"

    def test_a_refused_mailbox_cleanup_is_refused_over_the_released_support_profile(self):
        cleanup = "/messages?user=bob@a.org&mailbox=Trash&olderThan=30d"
        vendored = find_profile("classpath://linagora-mail-support-profile.json")
        released = released_support_baseline()
        answers = {**grant_all(MAIL_GLOBAL), "users.cleanup-mailbox": False}
        rules = generate(INVENTORY, MAIL_GLOBAL, answers, vendored).rules
        assert Resolver(released.rules).is_allowed("DELETE", cleanup)
        assert not Resolver(expand(rules, released)).is_allowed("DELETE", cleanup)

    def test_a_refused_mapping_sources_removal_is_refused_over_the_proxy_baselines(self):
        """The proxy's mail baseline grants ``/mappings/sources/%@{domain}`` (#1015)."""
        sources = "/mappings/sources/bob@a.org?type=alias"
        answers = {**grant_all(MAIL_GLOBAL), "users.mappings.delete-sources": False}
        for uri in (
            "classpath://linagora-mail-support-profile.json",
            "classpath://functional-admin-mail-baseline.json",
        ):
            vendored = find_profile(uri)
            rules = tuple(rule for rule in vendored.rules if rule not in VENDORED_ONLY_MAIL_RULES)
            released = replace(vendored, rules=(*rules, *UPSTREAM_ONLY_MAIL_GRANTS))
            generated = generate(INVENTORY, MAIL_GLOBAL, answers, vendored)
            resolver = Resolver(expand(generated.rules, released))
            assert Resolver(released.rules).is_allowed("DELETE", sources), uri
            assert not resolver.is_allowed("DELETE", sources), uri
            assert resolver.is_allowed("GET", sources), uri

    def test_a_refused_mapping_sources_lookup_is_refused_over_the_proxy_mail_baseline(self):
        sources = "/mappings/sources/bob@a.org?type=alias"
        answers = {**grant_all(MAIL_GLOBAL), "users.mappings": False}
        vendored = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_GLOBAL, answers, vendored)
        resolver = Resolver(expand(generated.rules, upstream_mail_baseline()))
        for verb in ("GET", "DELETE"):
            assert not resolver.is_allowed(verb, sources), verb

    #: Mailbox cleanups James accepts without the optional parameters the console sends
    MAILBOX_CLEANUPS_WITHOUT_OPTIONAL_PARAMETERS = (
        "/messages?user=bob@a.org&olderThan=1d",
        "/messages?user=bob@a.org&mailbox=INBOX&olderThan=1d",
        "/messages?user=bob@a.org&mailbox=Archive&olderThan=1d",
        "/messages?user=bob@a.org&byExpiresHeader",
    )

    MAILBOX_CLEANUP_BASELINES = (
        (MAIL_GLOBAL, released_support_baseline()),
        (MAIL_DOMAIN, find_profile("classpath://functional-admin-mail-baseline.json")),
        (MAIL_DOMAIN, upstream_mail_baseline()),
    )

    def test_a_refused_mailbox_cleanup_is_refused_without_its_optional_parameters(self):
        for scope, baseline in self.MAILBOX_CLEANUP_BASELINES:
            answers = {**grant_all(scope), "users.cleanup-mailbox": False}
            rules = generate(INVENTORY, scope, answers, baseline).rules
            resolver = Resolver(expand(rules, baseline))
            for url in self.MAILBOX_CLEANUPS_WITHOUT_OPTIONAL_PARAMETERS:
                assert Resolver(baseline.rules).is_allowed("DELETE", url), f"{scope} {url}"
                assert not resolver.is_allowed("DELETE", url), f"{scope} {url}"

    def test_a_granted_mailbox_cleanup_still_allows_the_console_call(self):
        cleanup = "/messages?user=bob@a.org&mailbox=Archive&olderThan=30d&useSavedDate"
        for scope, baseline in self.MAILBOX_CLEANUP_BASELINES:
            rules = generate(INVENTORY, scope, grant_all(scope), baseline).rules
            assert Resolver(expand(rules, baseline)).is_allowed("DELETE", cleanup), scope

    def test_refusing_to_delete_a_mailbox_still_lets_it_be_emptied(self):
        """The deny of ``/mailboxes/*`` covers ``/mailboxes/{mailboxName}/messages``."""
        for scope, uri in (
            (MAIL_DOMAIN, "classpath://functional-admin-mail-baseline.json"),
            (MAIL_GLOBAL, "classpath://linagora-mail-admin-profile.json"),
            (MAIL_GLOBAL, "classpath://linagora-mail-support-profile.json"),
        ):
            baseline = find_profile(uri)
            answers = {**grant_all(scope), "users.mailboxes.delete": False}
            generated = generate(INVENTORY, scope, answers, baseline)
            assert not generated.warnings, uri
            resolver = Resolver(expand(generated.rules, baseline))
            for name in ("INBOX", "Work/2025"):
                assert not resolver.is_allowed("DELETE", f"/users/bob@a.org/mailboxes/{name}")
            assert resolver.is_allowed("DELETE", "/users/bob@a.org/mailboxes/INBOX/messages"), uri
            if scope is MAIL_DOMAIN:
                # Granted by the baseline: the wider deny must not take it back
                assert resolver.is_allowed("DELETE", "/users/bob@a.org/mailboxes/Work/2025/messages")

    #: Refusable calls naming a mailbox, as webadmin-proxy 1.2.1 reads them (#1012).
    MAILBOX_CALLS = (
        ("users.mailboxes.clear", "DELETE", "/users/bob@a.org/mailboxes/{}/messages"),
        ("users.mailboxes.delete", "DELETE", "/users/bob@a.org/mailboxes/{}"),
        ("users.mailboxes.create", "PUT", "/users/bob@a.org/mailboxes/{}"),
    )

    def test_a_refused_mailbox_call_is_refused_for_the_names_holding_a_slash(self):
        """``Work%2F2025`` spans several segments: a deny on ``{mailboxName}`` misses it."""
        baselines = (
            (MAIL_DOMAIN, find_profile("classpath://functional-admin-mail-baseline.json")),
            (MAIL_DOMAIN, upstream_mail_baseline()),
            (MAIL_GLOBAL, find_profile("classpath://linagora-mail-admin-profile.json")),
            (MAIL_GLOBAL, find_profile("classpath://linagora-mail-support-profile.json")),
            (MAIL_GLOBAL, released_support_baseline()),
        )
        for node, verb, path in self.MAILBOX_CALLS:
            for scope, baseline in baselines:
                answers = {**grant_all(scope), node: False}
                generated = generate(INVENTORY, scope, answers, baseline)
                resolver = Resolver(expand(generated.rules, baseline))
                for name in ("INBOX", "Work/2025", "Work/2025/Q1"):
                    call = path.format(name)
                    assert not resolver.is_allowed(verb, call), (baseline.uri, verb, call)

    #: ``var%2Fmail%2Ferror``, as webadmin-proxy 1.2.1 reads it: the whole path decoded.
    REPOSITORY = "/mailRepositories/var/mail/error"

    GLOBAL_PROFILES = (
        "classpath://linagora-mail-admin-profile.json",
        "classpath://linagora-mail-support-profile.json",
    )

    @staticmethod
    def refusing(uri: str, *refused: str) -> Resolver:
        baseline = find_profile(uri)
        answers = {**grant_all(MAIL_GLOBAL), **{node: False for node in refused}}
        return Resolver(expand(generate(INVENTORY, MAIL_GLOBAL, answers, baseline).rules, baseline))

    def test_a_refused_repository_action_is_refused_on_a_real_repository_path(self):
        resolver = self.refusing(self.GLOBAL_PROFILES[0], "mail-repositories.detail.clear-all")
        assert not resolver.is_allowed("DELETE", f"{self.REPOSITORY}/mails")
        assert resolver.is_allowed("DELETE", f"{self.REPOSITORY}/mails/key")
        assert resolver.is_allowed("GET", f"{self.REPOSITORY}/mails")

    _ALL = "mail-repositories.detail"
    _ONE = "mail-repositories.detail.mail"

    #: The refused repository actions, with a call they make on a real repository. A
    #: reprocess is gated on the bare path of the move, so refusing a move alone denies
    #: nothing: it is refused along with the reprocess.
    REPOSITORY_ACTIONS = (
        ((f"{_ALL}.clear-all",), "DELETE", "/mails"),
        ((f"{_ALL}.reprocess-all",), "PATCH", "/mails?action=reprocess"),
        ((f"{_ALL}.reprocess-all", f"{_ALL}.move-all"), "PATCH", "/mails"),
        ((f"{_ONE}.reprocess",), "PATCH", "/mails/key?action=reprocess"),
        ((f"{_ONE}.reprocess", f"{_ONE}.move"), "PATCH", "/mails/key"),
        ((f"{_ONE}.delete",), "DELETE", "/mails/key"),
    )

    def test_every_refused_repository_action_is_refused_on_a_real_repository_path(self):
        for uri in self.GLOBAL_PROFILES:
            for refused, verb, path in self.REPOSITORY_ACTIONS:
                resolver = self.refusing(uri, *refused)
                assert not resolver.is_allowed(verb, f"{self.REPOSITORY}{path}"), f"{uri} {refused}"
                assert resolver.is_allowed("GET", f"{self.REPOSITORY}/mails/key"), f"{uri} {refused}"

    def test_a_refused_download_withholds_the_mail_content_on_a_real_repository_path(self):
        mail = f"{self.REPOSITORY}/mails/key"
        for uri in self.GLOBAL_PROFILES:
            resolver = self.refusing(uri, "mail-repositories.detail.mail.download")
            assert not resolver.is_allowed("GET", f"{mail}?additionalFields=textBody"), uri
            assert resolver.is_allowed("GET", f"{mail}?additionalFields=messageSize"), uri

    def test_a_refused_repository_page_leaves_no_real_repository_path_readable(self):
        for uri in self.GLOBAL_PROFILES:
            resolver = self.refusing(uri, "mail-repositories")
            for path in ("", "/mails", "/mails/key", "/mails/key?additionalFields=headers"):
                assert not resolver.is_allowed("GET", f"{self.REPOSITORY}{path}"), f"{uri} {path}"

    def test_a_refused_call_is_refused_when_the_caller_puts_a_slash_in_its_value(self):
        baseline = find_profile(self.GLOBAL_PROFILES[0])
        resolver = Resolver(expand(generate(INVENTORY, MAIL_GLOBAL, {}, baseline).rules, baseline))
        for verb, url in (
            ("POST", "/mappings/regex/a@a.org/targets/x/y"),
            ("DELETE", "/mappings/regex/a@a.org/targets/x/y"),
            ("PUT", "/address/forwards/bob@a.org/targets/me/@b.org"),
            ("PUT", "/address/aliases/bob@a.org/sources/x/y@b.org"),
            ("POST", "/mappings/address/x/y@b.org/targets/me@b.org"),
            ("PUT", "/domains/a.org/team-mailboxes/sales/mailboxes/Work/2025"),
        ):
            assert Resolver(baseline.rules).is_allowed(verb, url), f"{verb} {url}"
            assert not resolver.is_allowed(verb, url), f"{verb} {url}"

    TEAM_FOLDER = "/domains/a.org/team-mailboxes/sales/mailboxes"

    #: The refused team folder actions, and a call of each on ``Work%2F2025``, as
    #: webadmin-proxy 1.2.1 reads it: the whole path decoded
    REFUSED_TEAM_FOLDER_CALLS = {
        "domains.team-mailboxes.folders.delete": ("DELETE", f"{TEAM_FOLDER}/Work/2025"),
        "domains.team-mailboxes.folders.subaddressing-toggle": (
            "PUT",
            f"{TEAM_FOLDER}/Work/2025/subaddressing",
        ),
        "domains.team-mailboxes.folders.extra-acl.add": (
            "PUT",
            f"{TEAM_FOLDER}/Work/2025/extraAcl/eve@a.org",
        ),
        "domains.team-mailboxes.folders.extra-acl.remove": (
            "DELETE",
            f"{TEAM_FOLDER}/Work/2025/extraAcl/eve@a.org",
        ),
    }

    def test_a_refused_team_folder_action_is_refused_on_a_folder_name_holding_a_slash(self):
        for scope, uri in (
            (MAIL_DOMAIN, "classpath://functional-admin-mail-baseline.json"),
            *((MAIL_GLOBAL, uri) for uri in self.GLOBAL_PROFILES),
        ):
            baseline = find_profile(uri)
            for node, (verb, url) in self.REFUSED_TEAM_FOLDER_CALLS.items():
                answers = {**grant_all(scope), node: False}
                resolver = Resolver(expand(generate(INVENTORY, scope, answers, baseline).rules, baseline))
                assert not resolver.is_allowed(verb, url), f"{uri} {node}"
                assert not resolver.is_allowed(verb, url.replace("Work/2025", "INBOX")), f"{uri} {node}"

    def test_a_mailbox_triage_is_never_granted_without_a_baseline(self):
        for scope in (MAIL_DOMAIN, MAIL_GLOBAL):
            resolver = Resolver(generate(INVENTORY, scope, grant_all(scope)).rules)
            for url in self.MAILBOX_TRIAGE:
                assert not resolver.is_allowed("POST", url), url

    def test_the_vendored_support_profile_refuses_the_mailbox_triage(self):
        resolver = Resolver(find_profile("classpath://linagora-mail-support-profile.json").rules)
        for url in self.MAILBOX_TRIAGE:
            assert not resolver.is_allowed("POST", url), url

    MAILBOXES_RESTORE = "/users/bob@a.org/mailboxes?task=restore&force=true"

    def test_the_vendored_support_profile_refuses_the_mailboxes_restore(self):
        resolver = Resolver(find_profile("classpath://linagora-mail-support-profile.json").rules)
        assert not resolver.is_allowed("POST", self.MAILBOXES_RESTORE)
        # The gate of the console's Reindex, Subscribe all and Recompute buttons
        assert resolver.is_allowed("POST", "/users/{username}/mailboxes")

    def test_refusing_to_delete_every_mailbox_refuses_their_restore(self):
        """A forced restore deletes every mailbox before it reads the archive."""
        for scope in (MAIL_DOMAIN, MAIL_GLOBAL):
            answers = {**grant_all(scope), "users.mailboxes.delete-all": False}
            released = released_support_baseline()
            for baseline in (None, *baselines_for(scope), *([released] if scope is MAIL_GLOBAL else [])):
                rules = generate(INVENTORY, scope, answers, baseline).rules
                resolver = Resolver(expand(rules, baseline) if baseline else rules)
                assert not resolver.is_allowed("POST", self.MAILBOXES_RESTORE), f"{scope} {baseline}"
                assert resolver.is_allowed("POST", "/users/bob@a.org/mailboxes?task=reIndex")
                assert resolver.is_allowed("POST", "/users/bob@a.org/mailboxes")

    def test_a_full_tenant_profile_still_refuses_what_the_frontend_never_calls(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline)
        resolver = Resolver(expand(generated.rules, baseline))
        for verb, url in self.NEVER_GRANTED_TO_A_TENANT:
            assert not resolver.is_allowed(verb, url), f"{verb} {url}"
        for verb, url in (*self.QUOTA_WRITES, *self.TEAM_MAILBOX_QUOTA_WRITES):
            assert resolver.is_allowed(verb, url), f"{verb} {url}"

    def test_the_domain_data_wipe_denied_by_the_mail_baseline_is_granted_when_answered_yes(self):
        """The baseline denies it: a yes has to come out as an allow before the include."""
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        assert not Resolver(baseline.rules).is_allowed("POST", "/domains/a.org?action=deleteData")
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline)
        assert Resolver(expand(generated.rules, baseline)).is_allowed(
            "POST", "/domains/a.org?action=deleteData"
        )

    def test_a_domain_profile_is_never_offered_the_platform_wide_tasks(self):
        """The baseline's leading POST /messages deny would make such a grant dead."""
        offered = {node.id for node in INVENTORY.for_scope(Application.MAIL, Mode.DOMAIN).nodes}
        assert not {"common-tasks.message-task", "common-tasks.quota-task"} & offered

    def test_a_platform_task_granted_over_the_mail_baseline_comes_before_its_include(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        answers = {"common-tasks": True, "common-tasks.message-task": True, "common-tasks.quota-task": True}
        generated = generate(INVENTORY, MAIL_GLOBAL, answers, baseline)
        resolver = Resolver(expand(generated.rules, baseline))
        assert resolver.is_allowed("POST", "/messages?task=SolveInconsistencies")
        assert resolver.is_allowed("POST", "/quota/users?task=RecomputeCurrentQuotas")

    def test_the_proxy_baseline_lets_a_tenant_provision_templates_from_another_domain(self):
        """Why the generated profile has to refuse it itself (#634 is vendored only)."""
        resolver = Resolver(upstream_mail_baseline().rules)
        for url in self.PROVISION_FROM_OTHER_DOMAIN:
            assert resolver.is_allowed("POST", url), url

    def test_a_domain_profile_refusing_templates_refuses_them_over_the_proxy_baseline(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, self.read_only(MAIL_DOMAIN), baseline)
        resolver = Resolver(expand(generated.rules, upstream_mail_baseline()))
        for url in (*self.PROVISION_FROM_OTHER_DOMAIN, *self.PROVISION_FROM_OWN_DOMAIN):
            assert not resolver.is_allowed("POST", url), url

    def test_a_domain_admin_still_sees_the_provision_templates_buttons(self):
        resolver = Resolver(generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN)).rules)
        assert resolver.is_allowed(
            "POST", "/users/{username}/templates?action=provision&from={sourceUser}"
        )
        assert resolver.is_allowed(
            "POST", "/domains/{domain}/templates?action=provision&from={sourceUser}"
        )

    def test_a_platform_operator_may_provision_templates_from_any_user(self):
        scope = Scope(Application.MAIL, Mode.GLOBAL)
        resolver = Resolver(generate(INVENTORY, scope, grant_all(scope)).rules)
        for url in self.PROVISION_FROM_OTHER_DOMAIN:
            assert resolver.is_allowed("POST", url), url

    def test_a_domain_admin_cannot_alias_an_address_of_another_domain(self):
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN))
        resolver = Resolver(generated.rules)
        for verb in ("PUT", "DELETE"):
            assert resolver.is_allowed(verb, "/address/aliases/a@a.org/sources/sales@a.org")
            assert not resolver.is_allowed(verb, "/address/aliases/a@a.org/sources/sales@b.org")

    def test_a_domain_admin_cannot_rename_a_user_into_another_domain(self):
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN))
        rules = [rule for rule in generated.rules if rule.endpoint.startswith("/users/") and "/rename/" in rule.endpoint]
        assert [rule.endpoint for rule in rules] == [
            "/users/%@{domain}/rename/%@{domain}?action=rename",
            "/users/%@{domain}/rename/%@{domain}",
        ]
        resolver = Resolver(rules)
        assert resolver.is_allowed("POST", "/users/a@a.org/rename/b@a.org?action=rename")
        assert not resolver.is_allowed("POST", "/users/a@a.org/rename/b@b.org?action=rename")



    def test_a_domain_admin_renames_the_team_mailboxes_of_their_domain_only(self):
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN))
        resolver = Resolver(generated.rules)
        assert resolver.is_allowed("POST", "/domains/{domain}/team-mailboxes/{name}/rename/{newName}")
        assert ("POST", "/domains/{domain}/team-mailboxes/{name}/rename/{newName}") in endpoints_of(generated)

    def test_a_refused_team_mailbox_rename_is_refused_over_the_mail_baseline(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        answers = grant_all(MAIL_DOMAIN)
        answers["domains.team-mailboxes.rename"] = False
        generated = generate(INVENTORY, MAIL_DOMAIN, answers, baseline)

        expanded = []
        for rule in generated.rules:
            expanded.extend(baseline.rules if isinstance(rule, IncludeDirective) else [rule])
        resolver = Resolver(expanded)
        assert resolver.is_allowed("POST", "/domains/{domain}/team-mailboxes/{name}/rename/{newName}") is False
        assert resolver.is_allowed("POST", "/domains/{domain}/team-mailboxes/sales/rename/marketing") is False

    def test_keeping_the_old_team_mailbox_address_stays_within_the_domain(self):
        """The alias kept on a rename is the call of "Add an alias", scoped as it is."""
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN))
        resolver = Resolver(generated.rules)
        assert resolver.is_allowed("PUT", "/address/aliases/sales@a.org/sources/marketing@a.org")
        assert not resolver.is_allowed("PUT", "/address/aliases/sales@a.org/sources/marketing@b.org")

    def test_a_refused_alias_creation_is_not_granted_back_by_the_team_mailbox_section(self):
        """The rename dialog's "keep the old address" follows "Add an alias" (#1027)."""
        for scope in (MAIL_GLOBAL, MAIL_DOMAIN):
            answers = grant_all(scope)
            answers["users.aliases.add"] = False
            for baseline in (None, *baselines_for(scope)):
                with self.subTest(scope=scope.mode.value, baseline=baseline and baseline.uri):
                    generated = generate(INVENTORY, scope, answers, baseline)
                    rules = expand(generated.rules, baseline) if baseline else generated.rules
                    assert not Resolver(rules).is_allowed(
                        "PUT", "/address/aliases/sales@a.org/sources/marketing@a.org"
                    )

    def test_a_refusal_another_answer_overrides_is_reported(self):
        inventory = Inventory(
            pages=(
                page("a", "A", "A", endpoints=[must("GET", "/shared")]),
                page("b", "B", "B", endpoints=[must("GET", "/shared")]),
            )
        )
        generated = generate(inventory, CALENDAR_GLOBAL, {"a": False, "b": True})
        assert [warning.en for warning in generated.warnings] == [
            "GET /shared is granted by b, which was answered yes: refusing a does not refuse it."
        ]
        assert Resolver(generated.rules).is_allowed("GET", "/shared")

    def test_a_mail_download_refused_beside_its_granted_detail_is_not_reported(self):
        answers = grant_all(MAIL_GLOBAL)
        answers["mail-repositories.detail.mail.download"] = False
        generated = generate(INVENTORY, MAIL_GLOBAL, answers)
        assert not any("refusing" in warning.en for warning in generated.warnings)

    def test_a_refusal_overridden_under_another_variable_name_is_reported(self):
        """The Mappings page removes aliases and forwards by the very calls of the user page."""
        for refused, granting in (
            ("users.aliases.remove", "mappings.remove-alias"),
            ("users.forwards.remove", "mappings.remove-forward"),
        ):
            answers = {**grant_all(MAIL_GLOBAL), refused: False}
            warnings = [warning.en for warning in generate(INVENTORY, MAIL_GLOBAL, answers).warnings]
            assert any(granting in warning and refused in warning for warning in warnings), warnings

    def test_a_grant_of_a_wider_query_overrides_a_refusal(self):
        for granted, refused, reported in (
            ("/x/{a}", "/x/{b}?action=run", True),
            ("/x/{a}?force&{params}", "/x/{b}?force", True),
            ("/x/{a}?action=run", "/x/{b}", False),
            ("/x/{a}?action=run", "/x/{b}?action=stop", False),
            # One address book is granted, not every one
            ("/x/dab", "/x/{b}", False),
        ):
            inventory = Inventory(
                pages=(
                    page("a", "A", "A", endpoints=[must("POST", refused)]),
                    page("b", "B", "B", endpoints=[must("POST", granted)]),
                )
            )
            generated = generate(inventory, CALENDAR_GLOBAL, {"a": False, "b": True})
            assert bool(generated.warnings) is reported, f"{granted} {refused}"

    def test_a_refusal_no_answer_overrides_is_not_reported(self):
        inventory = Inventory(
            pages=(
                page("a", "A", "A", endpoints=[must("GET", "/shared")]),
                page("b", "B", "B", endpoints=[must("GET", "/shared")]),
            )
        )
        generated = generate(inventory, CALENDAR_GLOBAL, {"a": False, "b": False})
        assert not any("refusing" in warning.en for warning in generated.warnings)

    def test_a_fully_granting_domain_profile_is_pinned_to_the_domain(self):
        """Every DOMAIN rule names the caller's domain, so the proxy can pin it.

        A rule without ``{domain}`` is granted on every tenant: the restriction
        only constrains captured variables. The only exceptions are the patterns
        the operator is explicitly warned about.
        """
        for application in Application:
            scope = Scope(application, Mode.DOMAIN)
            with self.subTest(application=application.value):
                generated = generate(INVENTORY, scope, grant_all(scope))
                unscoped = {
                    (verb, pattern)
                    for verb, pattern in endpoints_of(generated)
                    if "{domain}" not in pattern
                }
                assert not unscoped, sorted(unscoped)

    def test_a_domain_profile_grants_no_cross_tenant_listing(self):
        """Regression: global routes reached DOMAIN profiles through the frontend gates."""
        for application in Application:
            scope = Scope(application, Mode.DOMAIN)
            with self.subTest(application=application.value):
                granted = endpoints_of(generate(INVENTORY, scope, grant_all(scope)))
                for key in [
                    ("GET", "/registeredUsers"),
                    ("POST", "/registeredUsers"),
                    ("PATCH", "/registeredUsers"),
                    ("DELETE", "/registeredUsers"),
                    ("GET", "/tasks"),
                    ("GET", "/tasks?{query_params}"),
                    ("GET", "/mailingLists"),
                ]:
                    assert key not in granted, key

    def test_a_domain_admin_still_gets_its_registered_users_and_tasks(self):
        scope = Scope(Application.CALENDAR, Mode.DOMAIN)
        granted = endpoints_of(generate(INVENTORY, scope, grant_all(scope)))
        assert ("GET", "/domains/{domain}/registeredUsers") in granted
        assert ("DELETE", "/domains/{domain}/registeredUsers") in granted
        assert ("POST", "/domains/{domain}?action=deleteData") in granted
        assert ("GET", "/domains/{domain}/tasks/{id}") in granted

    def test_an_unscoped_domain_rule_is_refused(self):
        inventory = Inventory(
            pages=(page("p", "P", "P", endpoints=[must("GET", "/registeredUsers")]),)
        )
        scope = Scope(Application.CALENDAR, Mode.DOMAIN)
        with self.assertRaises(UnscopedDomainRule) as raised:
            generate(inventory, scope, {"p": False})
        assert "GET /registeredUsers" in str(raised.exception)

    def test_reusing_a_baseline_emits_an_include_rather_than_a_copy(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline)
        includes = [rule for rule in generated.rules if isinstance(rule, IncludeDirective)]
        assert [include.to_json() for include in includes] == [
            {"include": "classpath://functional-admin-mail-baseline.json"}
        ]



    def test_the_include_comes_last_so_earlier_rules_win(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        answers = grant_all(MAIL_DOMAIN)
        answers["domains.aliases.delete"] = False
        generated = generate(INVENTORY, MAIL_DOMAIN, answers, baseline)
        assert isinstance(generated.rules[-1], IncludeDirective)



    def test_a_refusal_the_baseline_would_grant_becomes_a_deny_rule(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        answers = grant_all(MAIL_DOMAIN)
        answers["users.aliases.remove"] = False
        generated = generate(INVENTORY, MAIL_DOMAIN, answers, baseline)

        denies = [rule for rule in generated.rules if isinstance(rule, Rule) and rule.denied]
        assert any(
            rule.endpoint == "/address/aliases/%@{domain}/sources/%@{otherDomain}"
            and rule.verb == ("DELETE",)
            for rule in denies
        ), denies



    def test_a_refused_rename_is_hidden_from_the_frontend_too(self):
        """Both users are in {domain}: the deny must not need them to be equal."""
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        answers = grant_all(MAIL_DOMAIN)
        answers["users.rename"] = False
        generated = generate(INVENTORY, MAIL_DOMAIN, answers, baseline)

        denies = [rule.endpoint for rule in generated.rules if isinstance(rule, Rule) and rule.denied]
        assert "/users/%@{domain}/rename/%@{otherDomain}" in denies
        expanded = []
        for rule in generated.rules:
            expanded.extend(baseline.rules if isinstance(rule, IncludeDirective) else [rule])
        resolver = Resolver(expanded)
        assert resolver.is_allowed("POST", "/users/{username}/rename/{newUser}") is False
        assert resolver.is_allowed("POST", "/users/a@a.org/rename/b@a.org?action=rename") is False

    def test_the_deny_rules_actually_close_the_hole(self):
        """The whole point: resolve the emitted list and the refusal must hold."""
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        answers = grant_all(MAIL_DOMAIN)
        answers["users.aliases.remove"] = False
        generated = generate(INVENTORY, MAIL_DOMAIN, answers, baseline)

        expanded = []
        for rule in generated.rules:
            expanded.extend(baseline.rules if isinstance(rule, IncludeDirective) else [rule])
        resolver = Resolver(expanded)
        assert resolver.is_allowed("DELETE", "/address/aliases/{username}/sources/{alias}") is False
        assert resolver.is_allowed("PUT", "/address/aliases/{username}/sources/{alias}") is True



    def test_a_domain_admin_profile_never_grants_domain_alias_writes(self):
        """{domain} only binds the destination of a domain alias, whatever the answers."""
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        answers = grant_all(MAIL_DOMAIN)
        answers["domains.aliases.add"] = True
        answers["domains.aliases.delete"] = True
        generated = generate(INVENTORY, MAIL_DOMAIN, answers, baseline)

        expanded = []
        for rule in generated.rules:
            expanded.extend(baseline.rules if isinstance(rule, IncludeDirective) else [rule])
        resolver = Resolver(expanded)
        assert resolver.is_allowed("GET", "/domains/{domain}/aliases") is True
        assert resolver.is_allowed("PUT", "/domains/{domain}/aliases/{source}") is False
        assert resolver.is_allowed("DELETE", "/domains/{domain}/aliases/{source}") is False



    def test_a_deny_that_would_shadow_a_granted_endpoint_is_skipped_and_reported(self):
        """Variable names carry no meaning, so two spellings can be the same rule.

        Refusing the mappings page's "remove alias mapping" must not take the users
        page's "remove alias" down with it.
        """
        scope = MAIL_GLOBAL
        baseline = find_profile("classpath://linagora-mail-admin-profile.json")
        answers = grant_all(scope)
        answers["mappings.remove-alias"] = False
        generated = generate(INVENTORY, scope, answers, baseline)

        denied_endpoints = {
            rule.endpoint for rule in generated.rules if isinstance(rule, Rule) and rule.denied
        }
        assert "/address/aliases/{userAddress}/sources/{aliasSource}" not in denied_endpoints
        assert any("shadow" in warning.en or "block" in warning.en for warning in generated.warnings)



    def test_an_endpoint_the_baseline_misses_is_emitted_explicitly(self):
        """The mail baseline has no rule for /mappings/user/{username}."""
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline)
        assert ("GET", "/mappings/user/%@{domain}") in endpoints_of(generated)

    REVERSE_MAPPING_URLS = tuple(
        f"/mappings/sources/alice@a.org?type={mapping_type}"
        for mapping_type in ("address", "alias", "forward", "group")
    )

    def test_a_domain_profile_never_grants_the_reverse_mapping_lookup(self):
        """It lists and removes the sources of every domain pointing at the user."""
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        domain_rules = (
            generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN)).rules,
            expand(generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline).rules, baseline),
            baseline.rules,
        )
        for rules in domain_rules:
            assert not any(
                rule.endpoint.startswith("/mappings/sources")
                for rule in rules
                if isinstance(rule, Rule) and not rule.denied
            )
            resolver = Resolver(
                [replace(rule, endpoint=rule.endpoint.replace("{domain}", "a.org")) for rule in rules]
            )
            for verb in ("GET", "DELETE"):
                for url in self.REVERSE_MAPPING_URLS:
                    assert not resolver.is_allowed(verb, url), (verb, url)

    def test_a_domain_profile_refuses_the_reverse_mapping_lookup_the_proxy_baseline_grants(self):
        """The deny has to live in the generated profile, not the vendored baseline.

        Generated against the vendored copy, as the CLI does, but expanded against
        the proxy's own one, as webadmin-proxy does.
        """
        upstream = upstream_mail_baseline()
        assert Resolver(
            [replace(rule, endpoint=rule.endpoint.replace("{domain}", "a.org")) for rule in upstream.rules]
        ).is_allowed("GET", self.REVERSE_MAPPING_URLS[0])

        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_DOMAIN, grant_all(MAIL_DOMAIN), baseline)
        resolver = Resolver(
            [
                replace(rule, endpoint=rule.endpoint.replace("{domain}", "a.org"))
                for rule in expand(generated.rules, upstream)
            ]
        )
        for verb in ("GET", "DELETE"):
            for url in self.REVERSE_MAPPING_URLS:
                assert not resolver.is_allowed(verb, url), (verb, url)
        assert resolver.is_allowed("GET", "/users/alice@a.org/mailboxes")

    def test_a_global_profile_carries_no_domain_only_deny(self):
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        generated = generate(INVENTORY, MAIL_GLOBAL, grant_all(MAIL_GLOBAL), baseline)
        assert not any(rule.denied for rule in generated.rules if isinstance(rule, Rule))

    def test_a_refused_mapping_sources_delete_is_refused_over_the_proxy_mail_baseline(self):
        """The vendored mail baseline drops the grant the proxy's own copy still holds."""
        vendored = find_profile("classpath://linagora-mail-support-profile.json")
        proxy = support_over_upstream_mail_baseline()
        answers = {**grant_all(MAIL_GLOBAL), "users.mappings.delete-sources": False}
        resolver = Resolver(expand(generate(INVENTORY, MAIL_GLOBAL, answers, vendored).rules, proxy))
        for url in self.REVERSE_MAPPING_URLS:
            assert Resolver(proxy.rules).is_allowed("DELETE", url), url
            assert not resolver.is_allowed("DELETE", url), url
            assert resolver.is_allowed("GET", url), url

    def test_a_domain_grant_of_the_reverse_mapping_lookup_is_refused(self):
        """Dropping the always-deny instead would reopen #770 with a mere warning."""
        inventory = Inventory(
            pages=(page("p", "P", "P", endpoints=[must("GET", "/mappings/sources/{username}")]),)
        )
        baseline = find_profile("classpath://functional-admin-mail-baseline.json")
        for profile in (None, baseline):
            with self.assertRaises(UnscopedDomainRule) as raised:
                generate(inventory, MAIL_DOMAIN, {"p": True}, profile)
            assert "GET /mappings/sources/%@{domain}" in str(raised.exception)

    def test_a_platform_operator_keeps_the_reverse_mapping_lookup(self):
        resolver = Resolver(generate(INVENTORY, MAIL_GLOBAL, grant_all(MAIL_GLOBAL)).rules)
        for verb in ("GET", "DELETE"):
            assert resolver.is_allowed(verb, "/mappings/sources/{username}"), verb
            for url in self.REVERSE_MAPPING_URLS:
                assert resolver.is_allowed(verb, url), (verb, url)

    def test_domain_scope_rewrites_only_user_address_segments(self):
        cases = [
            ("/users/{username}/mailboxes", "/users/%@{domain}/mailboxes"),
            ("/quota/users/{username}/size", "/quota/users/%@{domain}/size"),
            (
                "/deletedMessages/users/{mailbox@domain}/messages?force=true",
                "/deletedMessages/users/%@{domain}/messages?force=true",
            ),
            # A {mailbox} in a query string is a parameter value, not an address.
            (
                "/messages?mailbox={mailbox}&olderThan={date}&useSavedDate",
                "/messages?mailbox={mailbox}&olderThan={date}&useSavedDate",
            ),
            ("/domains/{domain}/aliases", "/domains/{domain}/aliases"),
            # ...but the value of a user parameter is.
            (
                "/messages?user={username}&mailbox={mailbox}&olderThan={date}&useSavedDate",
                "/messages?user=%@{domain}&mailbox={mailbox}&olderThan={date}&useSavedDate",
            ),
            ("/messages?user={username}&mailbox=Trash", "/messages?user=%@{domain}&mailbox=Trash"),
        ]
        for pattern, expected in cases:
            with self.subTest(pattern=pattern):
                assert domain_scope(pattern) == expected


# ---------------------------------------------------------------------------
# A route granted in one representation only (webadmin-proxy #80)
# ---------------------------------------------------------------------------

MAIL_DETAIL = "/mailRepositories/{encodedPath}/mails/{mailKey}"
MAIL_SIZE = f"{MAIL_DETAIL}?additionalFields=messageSize"
DOWNLOAD = "mail-repositories.detail.mail.download"


def without_download() -> dict[str, bool]:
    answers = grant_all(MAIL_GLOBAL)
    answers[DOWNLOAD] = False
    return answers


class RepresentationTest(unittest.TestCase):
    def test_a_refused_download_grants_the_mail_detail_as_json_only(self):
        rules = generate(INVENTORY, MAIL_GLOBAL, without_download()).rules
        gets = [rule for rule in rules if rule.endpoint == MAIL_DETAIL and "GET" in (rule.verb or ())]
        assert gets == [Rule(endpoint=MAIL_DETAIL, verb=("GET",), accept="application/json")], gets
        # The writes on the mail keep a rule of their own, serving every representation
        writes = [rule for rule in rules if rule.endpoint == MAIL_DETAIL and rule not in gets]
        assert [rule.accept for rule in writes] == [None], writes

    def test_a_refused_download_refuses_it_to_the_frontend_and_keeps_the_detail(self):
        resolver = Resolver(generate(INVENTORY, MAIL_GLOBAL, without_download()).rules)
        assert resolver.is_allowed("GET", MAIL_DETAIL, "message/rfc822") is False
        assert resolver.is_allowed("GET", MAIL_DETAIL, "application/json") is True
        assert resolver.is_allowed("GET", MAIL_SIZE, "application/json") is True

    def test_a_refused_download_denies_the_mail_content_of_additional_fields(self):
        rules = generate(INVENTORY, MAIL_GLOBAL, without_download()).rules
        resolver = Resolver(rules)
        for fields in ("textBody,htmlBody", "headers", "attributes", "messageSize,headers"):
            with self.subTest(fields=fields):
                assert resolver.is_allowed("GET", f"{MAIL_DETAIL}?additionalFields={fields}") is False
        # The size stays granted: its rule precedes the deny
        index = {rule.endpoint: position for position, rule in enumerate(rules)}
        assert index[MAIL_SIZE] < index[f"{MAIL_DETAIL}?additionalFields"] < index[MAIL_DETAIL]

    def test_a_granted_download_grants_the_route_whole(self):
        rules = generate(INVENTORY, MAIL_GLOBAL, grant_all(MAIL_GLOBAL)).rules
        assert not any(rule.accept for rule in rules), [rule for rule in rules if rule.accept]
        assert not any(rule.denied for rule in rules)
        assert Resolver(rules).is_allowed("GET", MAIL_DETAIL, "message/rfc822") is True

    def test_a_refused_detail_withholds_nothing_more(self):
        answers = grant_all(MAIL_GLOBAL)
        answers["mail-repositories.detail.mail"] = False
        rules = generate(INVENTORY, MAIL_GLOBAL, answers).rules
        assert not any(MAIL_DETAIL in rule.endpoint for rule in rules if rule.denied)
        assert Resolver(rules).is_allowed("GET", f"{MAIL_DETAIL}?additionalFields=textBody") is False

    def test_a_refused_unsent_mail_download_grants_its_detail_as_json_only(self):
        scope = Scope(Application.CALENDAR, Mode.GLOBAL)
        answers = grant_all(scope)
        answers["unsent-mails.detail.download"] = False
        resolver = Resolver(generate(INVENTORY, scope, answers).rules)
        assert resolver.is_allowed("GET", "/unsentMails/{id}", "message/rfc822") is False
        assert resolver.is_allowed("GET", "/unsentMails/{id}", "application/json") is True

    def test_over_a_baseline_granting_every_representation_the_json_grant_comes_first(self):
        baseline = find_profile("classpath://linagora-mail-support-profile.json")
        rules = generate(INVENTORY, MAIL_GLOBAL, without_download(), baseline).rules
        resolver = Resolver(expand(rules, baseline))
        assert resolver.is_allowed("GET", MAIL_DETAIL, "message/rfc822") is False
        assert resolver.is_allowed("GET", MAIL_DETAIL, "application/json") is True
        assert resolver.is_allowed("GET", MAIL_SIZE, "application/json") is True
        assert resolver.is_allowed("GET", f"{MAIL_DETAIL}?additionalFields=textBody") is False
        assert isinstance(rules[-1], IncludeDirective)
