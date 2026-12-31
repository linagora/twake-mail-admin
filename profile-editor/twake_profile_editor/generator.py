"""Turn a set of interview answers into an ``allowed.urls`` block.

Three things happen here that a naive "concatenate the endpoints of every
answered-yes node" would get wrong:

1. **Downward closure** — an action inside a refused page is dropped, whatever
   the answer file says (see :func:`~twake_profile_editor.model.close_downwards`),
   and so is a node whose ``requires`` is refused
   (:func:`~twake_profile_editor.model.close_answers`).
2. **Domain scoping** — in DOMAIN mode the user-address segment of a pattern
   becomes ``%@{domain}`` so the proxy can pin it to the caller's own domain,
   and ``url.patterns.restrictions`` is emitted alongside.
3. **Baseline reuse** — when a classpath profile is reused, the output is a
   short deny list plus an ``include``, never a flattened copy: the profile then
   keeps tracking the proxy.

A route can also be granted in some representations only. The mail detail is
granted as JSON while the download, the same ``GET`` asking for
``message/rfc822``, is refused: the rule then carries ``"accept"``, which the
proxy sends to the backend in place of the caller's. What the refused node
reads by other calls (:attr:`~twake_profile_editor.model.Node.withholds`) is
denied ahead of the grant that would let it through.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Mapping, Sequence

from .i18n import t
from .model import (
    Application,
    Correction,
    Endpoint,
    Inventory,
    Label,
    Mode,
    Node,
    close_answers,
)
from .profiles import IncludeDirective, Profile, profiles_for
from .resolver import Resolver, Rule

#: Path variables that denote the address of a user of the administered domain.
#: In DOMAIN mode these become ``%@{domain}``, which the proxy pins to the caller's
#: domain through ``url.patterns.restrictions``. The rename target is one of them:
#: left free, a domain administrator would move a user's delegations and forwards
#: onto an account of another tenant. So is an alias source: left free, the mail of
#: another tenant's address would be delivered to a user of the domain.
USER_ADDRESS_VARS = (
    "{username}",
    "{mailbox@domain}",
    "{newUsername}",
    "{newUser}",
    "{alias}",
    "{sourceUser}",
)

DOMAIN_PLACEHOLDER = "%@{domain}"

#: Query parameters whose value is a user address, scoped like a path segment.
#: ``from`` is the source of a template provisioning: unscoped, it names a user of
#: any tenant, whose folder gets copied into the caller's domain.
USER_QUERY_PARAMS = ("user", "from")

#: Path variables whose value may hold a ``/``, sent as ``%2F``: the name of a mailbox
#: or of a team mailbox folder, a regex, an address the caller chooses freely, and the
#: path of a mail repository, which always does (``var%2Fmail%2Ferror``).
#:
#: webadmin-proxy up to 1.2.1 decodes the whole path before matching it, so such a
#: value spans several segments and no rule naming the variable matches it: a deny is
#: skipped, and the wider grant of the included baseline lets the call through. Over a
#: baseline, they are written ``*`` in the denies (:func:`_across_segments`).
MULTI_SEGMENT_VARS = (
    "{mailboxName}",
    "{folderName}",
    "{encodedPath}",
    "{mappingSource}",
    "{regex}",
    "{destination}",
    "{source}",
    "{alias}",
    "{aliasSource}",
    "{targetAddress}",
    "{memberAddress}",
    "{delegated}",
    "{authorizedUser}",
)


class UnscopedDomainRule(ValueError):
    """A DOMAIN-mode rule the proxy could not pin to the caller's domain.

    ``url.patterns.restrictions`` only constrains captured variables: a rule with
    no ``{domain}`` (nor ``%@{domain}``) is granted on every tenant. Global routes
    such as ``/registeredUsers``, ``/tasks`` or ``/mailingLists/{address}`` must
    never reach a domain administrator's profile, and there is no exemption: the
    inventory has to model a domain-scoped variant, or make the endpoint GLOBAL only.
    A baseline is held to it too: the platform operator profiles are not reusable in
    DOMAIN mode.
    """


@dataclass(frozen=True)
class Scope:
    application: Application
    mode: Mode

    @property
    def is_domain(self) -> bool:
        return self.mode is Mode.DOMAIN


@dataclass
class Generated:
    """The emitted profile plus everything the operator should know about it."""

    rules: list[Rule | IncludeDirective] = field(default_factory=list)
    restrictions: dict = field(default_factory=dict)
    warnings: list[Label] = field(default_factory=list)
    corrections: list[Correction] = field(default_factory=list)
    granted: list[tuple[str, str]] = field(default_factory=list)

    def to_json(self) -> list[dict]:
        """The rule array, exactly as an ``include`` directive expects it.

        Deliberately a bare array rather than a ``{"allowed.urls": [...]}``
        wrapper, so the generated file can be referenced straight from a client
        entry: ``{"include": "file://domain-support.json"}``.

        :attr:`restrictions` is therefore *not* part of it — an include target
        holds rules and nothing else. In DOMAIN mode it has to be copied into the
        client entry by hand, and the CLI prints it for that purpose.
        """
        return [rule.to_json() for rule in self.rules]


#: ``(verb, pattern)`` -> the only representation it is granted in.
Accepts = Mapping[tuple[str, str], str]


def generate(
    inventory: Inventory,
    scope: Scope,
    answers: Mapping[str, bool],
    baseline: Profile | None = None,
) -> Generated:
    scoped = inventory.for_scope(scope.application, scope.mode)
    resolved, corrections = close_answers(scoped, answers)

    granted_keys: list[tuple[str, str]] = []
    all_keys: list[tuple[str, str]] = []
    granted_requests: list[tuple[str, str, str | None]] = []
    refused_requests: list[tuple[str, str, str | None]] = []
    warnings: list[Label] = []

    for node in scoped.nodes:
        for endpoint in node.endpoints:
            for verb, pattern in _scoped_keys(endpoint, scope):
                _append_unique(all_keys, (verb, pattern))
                if resolved.get(node.id, False):
                    _append_unique(granted_keys, (verb, pattern))
                    _append_unique(granted_requests, (verb, pattern, endpoint.accept))
                else:
                    _append_unique(refused_requests, (verb, pattern, endpoint.accept))

    accepts = _forced_accepts(granted_requests, refused_requests)
    withheld = _withheld(scoped, resolved, granted_keys, accepts, scope, baseline)
    warnings.extend(_overridden_refusals(scoped, resolved, scope))

    result = Generated(
        corrections=corrections,
        warnings=warnings,
        granted=granted_keys,
        restrictions=_restrictions(granted_keys, scope),
    )

    if scope.is_domain:
        _refuse_always_denied_grants(granted_keys)
        if baseline is not None:
            _refuse_unscoped_baseline(baseline)
        if not granted_keys:
            # An include would bring grants no restriction pins to the domain
            result.rules = _deny_all(result)
            return result

    if baseline is None:
        result.rules = _withholding(granted_keys, withheld, accepts) or _deny_all(result)
        return result

    result.rules = _rules_against_baseline(
        granted_keys, all_keys, baseline, result, accepts, withheld, domain=scope.is_domain
    )
    return result


def _overridden_refusals(
    scoped: Inventory, resolved: Mapping[str, bool], scope: Scope
) -> list[Label]:
    """One warning per call a refused node makes that a granted node grants anyway.

    Several nodes may declare the same ``(verb, pattern)``: the grant wins, as the
    granted control would not work otherwise. Such a refusal has no effect on that
    call, and the author is told so, naming both nodes, rather than left to believe
    the refused control is out of reach.

    A call refused in one representation only (the mail download) is not overridden
    by a grant of another one (the mail detail as JSON): :func:`_forced_accepts`
    keeps it refused.

    Calls are compared as the proxy does, whatever the name of their variables: the
    Mappings page spells ``{userAddress}`` what the Users page calls ``{username}``.
    """
    granting = _first_node_per_call(
        [node for node in scoped.nodes if resolved.get(node.id, False)], scope
    )
    refusing = _first_node_per_call(
        [node for node in scoped.nodes if not resolved.get(node.id, False)], scope
    )
    return [
        _label(
            "warn.refusal-overridden",
            verb=verb,
            pattern=pattern,
            refused=refused,
            granted=overriding,
        )
        for (verb, pattern, accept), refused in refusing.items()
        if (overriding := _overriding(granting, verb, pattern, accept))
    ]


def _first_node_per_call(
    nodes: Sequence[Node], scope: Scope
) -> dict[tuple[str, str, str | None], str]:
    """Each ``(verb, pattern, accept)`` the nodes call, to the first node calling it."""
    calls = (
        ((verb, pattern, endpoint.accept), node.id)
        for node in nodes
        for endpoint in node.endpoints
        for verb, pattern in _scoped_keys(endpoint, scope)
    )
    owners: dict[tuple[str, str, str | None], str] = {}
    for call, node_id in calls:
        owners.setdefault(call, node_id)
    return owners


def _overriding(
    granting: Mapping[tuple[str, str, str | None], str],
    verb: str,
    pattern: str,
    accept: str | None,
) -> str | None:
    """The granted node serving the refused representation of ``verb pattern``, if any."""
    return next(
        (
            node_id
            for (granted_verb, granted_pattern, granted_accept), node_id in granting.items()
            if granted_verb == verb
            and _same_route(granted_pattern, pattern)
            and (accept is None or granted_accept in (None, accept))
        ),
        None,
    )


def _same_route(granted: str, refused: str) -> bool:
    """Whether a grant of the first pattern serves every call of the second one.

    Variable names carry no meaning, and the parameters a rule does not list are
    ignored. A literal is not a variable: granting ``addressbooks/dab`` does not
    override refusing ``addressbooks/{addressBookId}``.
    """
    granted_path, _, granted_query = _anonymous(granted).partition("?")
    refused_path, _, refused_query = _anonymous(refused).partition("?")
    # "{params}" stands for the parameters the console may add
    required = {param for param in granted_query.split("&") if param} - {"{}"}
    return granted_path == refused_path and required <= set(refused_query.split("&"))


def _anonymous(pattern: str) -> str:
    return re.sub(r"\{[^{}]+\}", "{}", pattern)


# ---------------------------------------------------------------------------
# Representations and withheld calls
# ---------------------------------------------------------------------------


def _forced_accepts(
    granted: Sequence[tuple[str, str, str | None]],
    refused: Sequence[tuple[str, str, str | None]],
) -> dict[tuple[str, str], str]:
    """The ``(verb, pattern)`` granted for a single representation, and which.

    Only when another representation of the same path is refused: the backend
    picks it on the path and the ``Accept`` header, whatever the query, so
    ``?additionalFields=messageSize`` would serve the raw mail of a refused
    download. A grant asking for no representation, or for several, keeps the
    route whole. Nothing refused, nothing is forced: the profile then also runs
    on a proxy that does not know ``accept`` yet.
    """
    asked: dict[tuple[str, str], set[str | None]] = {}
    for verb, pattern, accept in granted:
        asked.setdefault((verb, pattern), set()).add(accept)
    withheld = {(verb, _path(pattern), accept) for verb, pattern, accept in refused if accept}
    return {
        key: accept
        for key, accepts in asked.items()
        if len(accepts) == 1
        and (accept := next(iter(accepts))) is not None
        and any(
            verb == key[0] and path == _path(key[1]) and other != accept
            for verb, path, other in withheld
        )
    }


def _path(pattern: str) -> str:
    return pattern.partition("?")[0]


def _withheld(
    scoped: Inventory,
    resolved: Mapping[str, bool],
    granted: Sequence[tuple[str, str]],
    accepts: Accepts,
    scope: Scope,
    baseline: Profile | None,
) -> list[tuple[str, str]]:
    """The calls of refused nodes' ``withholds`` that the grants, or the baseline
    included after them, could let through."""
    grants = Resolver(_merge_rules(granted, denied=False, accepts=accepts))
    included = _grantable(baseline) if baseline else None
    withheld: list[tuple[str, str]] = []
    for node in scoped.nodes:
        if resolved.get(node.id, False):
            continue
        for verb, pattern in node.withholds:
            key = (verb, domain_scope(pattern) if scope.is_domain else pattern)
            if grants.is_allowed(*key) or (included and included.is_allowed(*key)):
                _append_unique(withheld, key)
    return withheld


def _withholding(
    granted: Sequence[tuple[str, str]],
    denied: Sequence[tuple[str, str]],
    accepts: Accepts,
) -> list[Rule]:
    """The grants, with the denied calls ahead of the grants covering them.

    A grant a deny would also block (``?additionalFields=messageSize`` under a deny
    of ``?additionalFields``) goes ahead of that deny: it is narrower and still
    granted. The other denies come first, as they may in turn narrow that grant. It is
    written as the deny is: spelled with a variable the deny spells ``*``, a value
    holding a ``/`` would skip it and reach the deny.
    """
    first = [key for key in granted if _shadowed_by_any(key, _denies(denied))]
    rest = [key for key in granted if key not in first]
    late = [key for key in denied if _granted_shadowed_by(key, first)]
    firm = [key for key in denied if key not in late]
    if any("*" in _path(pattern) for _, pattern in late):
        accepts = {
            **accepts,
            **{(verb, _across_segments(pattern)): accepts[verb, pattern]
               for verb, pattern in first if (verb, pattern) in accepts},
        }
        first = [(verb, _across_segments(pattern)) for verb, pattern in first]
    return [
        *_merge_rules(firm, denied=True),
        *_merge_rules(first, denied=False, accepts=accepts),
        *_merge_rules(late, denied=True),
        *_merge_rules(rest, denied=False, accepts=accepts),
    ]


def _denies(keys: Sequence[tuple[str, str]]) -> list[Rule]:
    return [Rule(endpoint=pattern, verb=(verb,), denied=True) for verb, pattern in keys]


# ---------------------------------------------------------------------------
# Baseline reuse
# ---------------------------------------------------------------------------

#: Denies a DOMAIN profile carries itself, whatever baseline it includes.
#:
#: An ``include`` is resolved by the proxy against its *own* classpath resource,
#: not against the copy vendored here, so a rule that only the vendored copy holds
#: never applies. Every security difference listed in ``UPSTREAM.md`` therefore has
#: to be emitted by the generated profile itself.
#:
#: Emitted first. webadmin-proxy's ``functional-admin-mail-baseline.json`` still
#: grants ``/mappings/sources/%@{domain}``: a reverse lookup listing and removing
#: the sources of *every* domain pointing at the user (#770). A domain grant
#: matching one of these is an inventory bug (:func:`_refuse_always_denied_grants`).
DOMAIN_ALWAYS_DENIED = (Rule(endpoint="/mappings/sources/{target}", denied=True),)

#: Emitted after the generated grants, right before the ``include``.
#:
#: The proxy's baseline grants ``/users/%@{domain}/*`` and ``/domains/{domain}/*``,
#: hence template provisioning ``from=`` a user of *any* tenant (#634). The scoped
#: grant, ``from=%@{domain}``, is emitted ahead of these when answered yes
#: (:func:`_rules_against_baseline`); anything else reaching them is refused.
#:
#: The same wildcards grant writing the signature templates and the contacts of the
#: domain, which DOMAIN mode has no page for: no question is asked about them, so a
#: support profile could not refuse them (webadmin-proxy#85). Applying the signature
#: templates is asked about, hence no ``POST`` on them here.
DOMAIN_FALLBACK_DENIED = (
    Rule(endpoint="/users/{user}/templates", verb=("POST",), denied=True),
    Rule(endpoint="/domains/{targetDomain}/templates", verb=("POST",), denied=True),
    Rule(
        endpoint="/domains/{targetDomain}/signature-templates",
        verb=("PUT", "PATCH", "DELETE"),
        denied=True,
    ),
    Rule(
        endpoint="/domains/{targetDomain}/contacts",
        verb=("POST", "PUT", "PATCH", "DELETE"),
        denied=True,
    ),
    Rule(
        endpoint="/domains/{targetDomain}/contacts/*",
        verb=("POST", "PUT", "PATCH", "DELETE"),
        denied=True,
    ),
    # The account, domain and quota writes the console never makes in DOMAIN mode, so
    # that no question refuses them. The baselines deny them only since webadmin-proxy
    # 8ed3256 (mail) and 9e4d816 (calendar), after its 1.2.1 release: PUT /users/{user}?force
    # resets a password.
    Rule(endpoint="/domains/{targetDomain}?action=deleteData", verb=("POST",), denied=True),
    Rule(endpoint="/domains/{targetDomain}", verb=("PUT", "DELETE"), denied=True),
    Rule(endpoint="/users/{targetUser}", verb=("PUT", "DELETE"), denied=True),
    Rule(endpoint="/quota/users/{targetUser}", verb=("PUT",), denied=True),
    Rule(endpoint="/quota/domains/{targetDomain}", verb=("PUT",), denied=True),
)

#: Emitted with :data:`DOMAIN_FALLBACK_DENIED` over a mail baseline.
#:
#: Giving a team mailbox to a user of another tenant: the granted calls are pinned to
#: ``%@{domain}`` and emitted ahead of these, but ``/domains/{domain}/*`` also takes any
#: other address, and the answer of the backend tells whether it is an account. Removing
#: such a user stays allowed (2026-12-08 decision). An address or a folder name may hold a
#: ``/``, which only ``*`` spans (:data:`MULTI_SEGMENT_VARS`).
DOMAIN_MAIL_FALLBACK_DENIED = (
    Rule(
        endpoint="/domains/{targetDomain}/team-mailboxes/{mailbox}/members/*",
        verb=("PUT",),
        denied=True,
    ),
    Rule(
        endpoint="/domains/{targetDomain}/team-mailboxes/{mailbox}/extraSenders/*",
        verb=("PUT",),
        denied=True,
    ),
    Rule(
        endpoint="/domains/{targetDomain}/team-mailboxes/{mailbox}/mailboxes/*/extraAcl/*",
        verb=("PUT",),
        denied=True,
    ),
)

#: Emitted with :data:`DOMAIN_FALLBACK_DENIED` over a calendar baseline.
#:
#: The proxy's ``functional-admin-calendar-baseline.json`` grants every verb on
#: ``/resources?domain={domain}``, while the legacy calendar side service only
#: scopes ``GET`` by that parameter: a ``POST`` takes the domain from its body, or
#: none at all for ``task=repositionWriteRights`` (#1028). A rule without query
#: matches any query, so only the list of the caller's domain is left.
#:
#: A domain administrator only names administrators of the domain: older side services
#: accept a user of another one. Removing such an administrator stays allowed.
#:
#: Writing a domain alias tells whether the source domain, possibly of another tenant, is
#: hosted. The calendar does not use these aliases, and the console has no page for them.
#:
#: DOMAIN mode has no page for the team calendars and the team address books, nor for
#: emptying the domain members address book: no question refuses writing them.
DOMAIN_CALENDAR_FALLBACK_DENIED = (
    Rule(endpoint="/resources", verb=("POST", "PUT", "PATCH", "DELETE"), denied=True),
    Rule(endpoint="/domains/{targetDomain}/admins/*", verb=("PUT",), denied=True),
    Rule(endpoint="/domains/{targetDomain}/aliases/*", verb=("PUT", "DELETE"), denied=True),
    *(
        Rule(endpoint=endpoint, verb=("POST", "PUT", "PATCH", "DELETE"), denied=True)
        for collection in ("team-calendars", "team-addressbooks")
        for endpoint in (f"/domains/{{targetDomain}}/{collection}", f"/domains/{{targetDomain}}/{collection}/*")
    ),
    Rule(endpoint="/addressbook/domain-members/{targetDomain}", verb=("DELETE",), denied=True),
)

#: Actions the calendar side service reads trimmed and whatever their case, while the
#: proxy compares them exactly: ``?action=Export`` skips a deny of ``?action=export``.
#: Over a baseline, refusing one denies every action of its route, after the grants of
#: the other ones (:func:`_any_spelling`).
LENIENT_ACTIONS = ("export", "import", "copyFrom")


#: Grants webadmin-proxy's own ``functional-admin-mail-baseline.json`` holds and the
#: vendored copy replaced by a deny (``UPSTREAM.md``, #770): an ``include`` of a mail
#: baseline still grants them on the proxy, whatever the vendored copy says.
UPSTREAM_ONLY_MAIL_GRANTS = (Rule(endpoint="/mappings/sources/%@{domain}"),)


def _grantable(baseline: Profile) -> Resolver:
    """What the proxy's own copy of ``baseline`` could allow: its grants, not its denies.

    The proxy expands the ``include`` to the copy it ships, and an older release may
    lack a deny the vendored copy holds. A refused call is therefore never left to a
    deny of the baseline: the generated profile denies it itself. The grants only the
    proxy's copy holds (:data:`UPSTREAM_ONLY_MAIL_GRANTS`) count as well.
    """
    grants = [rule for rule in baseline.rules if not rule.denied]
    return Resolver([*grants, *_upstream_only_grants(baseline)])


def _upstream_only_grants(baseline: Profile) -> tuple[Rule, ...]:
    return UPSTREAM_ONLY_MAIL_GRANTS if Application.MAIL in baseline.applications else ()


def _refuse_unscoped_baseline(baseline: Profile) -> None:
    """Fail on a baseline granting calls ``url.patterns.restrictions`` cannot pin."""
    unscoped = unscoped_grants(baseline)
    if unscoped:
        raise UnscopedDomainRule(
            f"{baseline.uri} is a platform operator profile: it grants "
            f"{unscoped[0].endpoint} and {len(unscoped) - 1} other rule(s) on every domain. "
            "Reuse a tenant baseline (functional-admin-*) in DOMAIN mode, or none."
        )


def unscoped_grants(baseline: Profile) -> list[Rule]:
    return [rule for rule in baseline.rules if not rule.denied and not is_domain_scoped(rule.endpoint)]


def baselines_for(scope: Scope) -> tuple[Profile, ...]:
    """The profiles a scope may reuse: a domain administrator's holds no unscoped grant."""
    return tuple(
        profile
        for profile in profiles_for(scope.application)
        if not scope.is_domain or not unscoped_grants(profile)
    )


def _refuse_always_denied_grants(granted: Sequence[tuple[str, str]]) -> None:
    """Fail rather than drop a :data:`DOMAIN_ALWAYS_DENIED` rule a grant overlaps."""
    for rule in DOMAIN_ALWAYS_DENIED:
        shadowed = _granted_shadowed_by_rule(rule, granted)
        if shadowed:
            raise UnscopedDomainRule(
                f"{shadowed[0]} {shadowed[1]} is granted but {rule.endpoint} is "
                "never granted to a domain administrator; make it GLOBAL only."
            )


def _rules_against_baseline(
    granted: Sequence[tuple[str, str]],
    candidates: Sequence[tuple[str, str]],
    baseline: Profile,
    result: Generated,
    accepts: Accepts,
    withheld: Sequence[tuple[str, str]],
    *,
    domain: bool = False,
) -> list[Rule | IncludeDirective]:
    resolver = Resolver(baseline.rules)
    grantable = _grantable(baseline)
    granted_set = set(granted)

    to_deny: list[tuple[str, str]] = []
    for key in candidates:
        if key in granted_set or not grantable.is_allowed(*key):
            continue
        shadowed = _granted_shadowed_by(key, granted)
        if shadowed:
            result.warnings.append(
                _label(
                    "warn.baseline-shadow",
                    verb=key[0],
                    pattern=key[1],
                    profile=baseline.uri,
                    shadow_verb=shadowed[0],
                    shadow_pattern=shadowed[1],
                )
            )
            continue
        to_deny.append(key)

    denied: list[tuple[str, str]] = []
    for verb, pattern in to_deny:
        _append_unique(denied, (verb, _across_segments(_any_spelling(_deny_pattern(pattern)))))
    for verb, pattern in withheld:
        _append_unique(denied, (verb, _across_segments(pattern)))

    fallback = _domain_fallback_denied(baseline) if domain else ()
    extra = [
        key
        for key in granted
        if not resolver.is_allowed(*key)
        or _shadowed_by_any(key, fallback)
        # The baseline grants every representation, and what the denies cover
        or key in accepts
        or _shadowed_by_any(key, _denies(denied))
    ]
    # A fallback deny also takes the values holding a "/": so must the grant ahead of it
    extra = [
        (verb, _across_segments(pattern)) if _shadowed_by_any((verb, pattern), fallback) else (verb, pattern)
        for verb, pattern in extra
    ]

    # Denies first so they win the first-match race, but for the grants one of them
    # would block, then the endpoints the baseline does not cover or the fallback
    # denies would block, then those denies, then the baseline itself.
    return [
        *(DOMAIN_ALWAYS_DENIED if domain else ()),
        *_withholding(extra, denied, accepts),
        *fallback,
        IncludeDirective(baseline.uri),
    ]


def _domain_fallback_denied(baseline: Profile) -> tuple[Rule, ...]:
    """:data:`DOMAIN_FALLBACK_DENIED`, plus the ones of the application of the baseline."""
    return (
        *DOMAIN_FALLBACK_DENIED,
        *(DOMAIN_MAIL_FALLBACK_DENIED if Application.MAIL in baseline.applications else ()),
        *(DOMAIN_CALENDAR_FALLBACK_DENIED if Application.CALENDAR in baseline.applications else ()),
    )


def _shadowed_by_any(key: tuple[str, str], rules: Sequence[Rule]) -> bool:
    return any(_granted_shadowed_by_rule(rule, [key]) for rule in rules)


def _any_spelling(pattern: str) -> str:
    """A deny of one of :data:`LENIENT_ACTIONS`, widened to any ``action`` of the route."""
    path, _, query = pattern.partition("?")
    lenient = any(param == f"action={action}" for param in query.split("&") for action in LENIENT_ACTIONS)
    return f"{path}?action" if lenient else pattern


def _across_segments(pattern: str) -> str:
    """``pattern`` with ``*`` for the path variables whose value may hold a ``/``."""
    path, sep, query = pattern.partition("?")
    for variable in MULTI_SEGMENT_VARS:
        path = path.replace(variable, "*")
    return path + sep + query


def _deny_pattern(pattern: str) -> str:
    """Free every ``{domain}`` but the first one of a deny rule.

    A repeated variable must take a single value, and a deny is only known to apply
    when that holds for every call: denying ``/users/%@{domain}/rename/%@{domain}``,
    the frontend cannot tell that ``/users/{username}/rename/{newUser}`` is refused,
    and keeps a button the proxy always answers 403. Freeing the second domain denies
    a little more -- a call the baseline refuses anyway -- and is provable.
    """
    first = pattern.find("{domain}")
    if first < 0:
        return pattern
    head, tail = pattern[: first + len("{domain}")], pattern[first + len("{domain}") :]
    return head + tail.replace("{domain}", "{otherDomain}")


def _granted_shadowed_by(
    deny_key: tuple[str, str], granted: Sequence[tuple[str, str]]
) -> tuple[str, str] | None:
    """Return a granted endpoint that a deny rule for ``deny_key`` would also block.

    Distinct patterns can be indistinguishable to the resolver -- variable names
    carry no meaning -- so ``/address/aliases/{userAddress}/sources/{aliasSource}``
    and ``/address/aliases/{username}/sources/{alias}`` are the same rule. Denying
    one would silently take the other down with it.
    """
    verb, pattern = deny_key
    return _granted_shadowed_by_rule(Rule(endpoint=pattern, verb=(verb,)), granted)


def _granted_shadowed_by_rule(
    rule: Rule, granted: Sequence[tuple[str, str]]
) -> tuple[str, str] | None:
    probe = Resolver([Rule(endpoint=rule.endpoint, verb=rule.verb)])
    return next((key for key in granted if probe.is_allowed(*key)), None)


# ---------------------------------------------------------------------------
# Emission
# ---------------------------------------------------------------------------

#: webadmin-proxy reads an empty ``allowed.urls`` -- an include expanding to no
#: rule included -- as "every call is allowed". Granting nothing has to say so.
DENY_ALL = Rule(endpoint="/*", denied=True)


def _deny_all(result: Generated) -> list[Rule]:
    result.warnings.append(_label("warn.deny-all"))
    return [DENY_ALL]


def _merge_rules(
    keys: Sequence[tuple[str, str]], *, denied: bool, accepts: Accepts | None = None
) -> list[Rule]:
    """One rule per endpoint and representation, listing every verb granted on it."""
    accepts = accepts or {}
    by_pattern: dict[tuple[str, str | None], list[str]] = {}
    for verb, pattern in keys:
        verbs = by_pattern.setdefault((pattern, accepts.get((verb, pattern))), [])
        if verb not in verbs:
            verbs.append(verb)
    return [
        Rule(endpoint=pattern, verb=tuple(verbs), denied=denied, accept=accept)
        for (pattern, accept), verbs in by_pattern.items()
    ]


def _scoped_keys(endpoint: Endpoint, scope: Scope) -> list[tuple[str, str]]:
    """The call itself plus every gate the frontend checks for it."""
    if not scope.is_domain:
        return list(endpoint.keys)
    keys = [(verb, domain_scope(pattern)) for verb, pattern in endpoint.keys]
    unscoped = [key for key in keys if not is_domain_scoped(key[1])]
    if unscoped:
        raise UnscopedDomainRule(
            f"{scope.application.value} DOMAIN: "
            + ", ".join(f"{verb} {pattern}" for verb, pattern in unscoped)
            + " would be granted on every domain. Give the endpoint a "
            "domain-scoped DOMAIN variant in the inventory, or make it GLOBAL only."
        )
    return keys


def is_domain_scoped(pattern: str) -> bool:
    """True when the proxy can pin the pattern to the caller's own domain."""
    return "{domain}" in pattern


def _label(key: str, **fmt: object) -> Label:
    """Render one message in every language, so the caller picks later."""
    return Label(en=t(key, "en", **fmt), fr=t(key, "fr", **fmt))


def domain_scope(pattern: str) -> str:
    """Rewrite the user address of a pattern for DOMAIN mode.

    Whole path segments are rewritten, and the value of a ``user`` query
    parameter (``DELETE /messages?user={username}``). Any other query value is
    left alone -- a ``{mailbox}`` there is a folder name, not an address.
    """
    path, sep, query = pattern.partition("?")
    segments = [
        DOMAIN_PLACEHOLDER if segment in USER_ADDRESS_VARS else segment
        for segment in path.split("/")
    ]
    params = [_domain_scope_param(chunk) for chunk in query.split("&")] if sep else []
    return "/".join(segments) + (sep + "&".join(params) if sep else "")


def _domain_scope_param(chunk: str) -> str:
    name, sep, value = chunk.partition("=")
    if sep and name in USER_QUERY_PARAMS and value in USER_ADDRESS_VARS:
        return f"{name}={DOMAIN_PLACEHOLDER}"
    return chunk


def _restrictions(keys: Sequence[tuple[str, str]], scope: Scope) -> dict:
    """Pin ``{domain}`` to the caller's own domain in DOMAIN mode."""
    if not scope.is_domain:
        return {}
    if not any("{domain}" in pattern for _, pattern in keys):
        return {}
    return {"domain": {"backing.claim": "email", "operator": "HAS_DOMAIN"}}


def _append_unique(target: list[tuple[str, str]], key: tuple[str, str]) -> None:
    if key not in target:
        target.append(key)
