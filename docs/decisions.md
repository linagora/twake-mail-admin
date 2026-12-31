# Decisions

Decisions taken on twake-mail-admin, oldest first. Append only: a decision that changes gets a new entry that replaces the old one and cites it. Entry format: the `twake-decisions` skill of [linagora/twake-guidelines](https://github.com/linagora/twake-guidelines/blob/main/skills/twake-decisions/SKILL.md).

Categories: UX, UI, Product, Architecture, Infra, Tech.

## 2026-11-23, [UX] The reprocessing queue field suggests the existing mail queues

- Decision: in every mail repository reprocess dialog (all mails, one mail, default and Extended views), the Queue field is a free-text field suggesting the queues of `GET /mailQueues` (spool by default), with an inline warning when the typed queue is not among them; when the queues cannot be listed it stays plain free text without warning. A 400 from WebAdmin keeps the dialog open with the typed values and the server message, and announces no task.
- Decided by: chibenwa, [issue #717](https://github.com/linagora/twake-mail-admin/issues/717); free text with suggestions rather than a strict select chosen by agent (PR for #717), to be confirmed by chibenwa.
- Why: WebAdmin now refuses an unknown queue with a 400, while a suggestion list still lets a queue missing from the list (e.g. listing not allowed for the profile) be typed.
- Scope: desktop and mobile, mail repository list and mail repository pages (default and Extended).

## 2026-11-23, [UX] Rate limits: invalid values are refused on the field

- Decision: on the user and domain Rate Limiting editors, a limit is empty (no limit set, sent as `null`), `-1` (unlimited) or a whole number ≥ 0 (sent as a JSON integer); any other value, including text the number input cannot parse, is flagged on the field and disables Save, and is never rounded or sent.
- Decided by: chibenwa, [issue #711](https://github.com/linagora/twake-mail-admin/issues/711), following tmail-backend [c89f212](https://github.com/linagora/tmail-backend/commit/c89f212ce9c3b083248bad4b93e1a3aa002fb4be) which answers 400 to such values.
- Why: what is saved must be exactly what the operator typed, and the backend now rejects other values.
- Scope: desktop and mobile, user detail, domain detail and domain admin Rate Limiting page.

## 2026-11-23, [UX] A team mailbox vault restore brings back all its messages, with no criteria

- Decision: on a team mailbox page, "Restore all deleted messages" opens its own confirmation, which names the team mailbox, says every deleted message goes back into its restore folder and that they cannot be picked, and previews a curl command with no body. The request has no body. The criteria of the Deleted Message Vault section only search the vault: they offer no Restore of the criteria nor of a single message.
- Decided by: Benoit Tellier, [issue #706](https://github.com/linagora/twake-mail-admin/issues/706)
- Why: tmail-backend restores the whole vault of a team mailbox and answers 400 to any body, so a restore by criteria would either fail or restore more than asked.
- Scope: desktop and mobile, team mailbox detail page, Tasks list and task page (task type `team-mailbox-deleted-messages-restore`).

## 2026-11-24, [Infra] A fork pull request runs no code before a linagora member vouches for its head commit

- Decision: the Jenkinsfile starts with an `Authorize fork` stage: a pull request from a fork runs nothing of its own (install, tests, build, e2e, image) unless the fork owner is a linagora member, or a member approved its head commit, submitted a review "Build this please" on it, or commented "Build this please <sha>" with its full id. `Validate CI files` and the trusted report script are kept. No credential is bound at pipeline level; `github` and `dockerHub` are bound only around the steps that use them (`withGithubCredential`, `withDockerHubLogin` with a throwaway Docker config). The block holding these helpers is the same in the Jenkinsfiles of twake-contacts-frontend, twake-calendar-frontend, twake-calendar-side-service, webadmin-proxy, tmail-flutter, esn-sabre, tmail-backend and twake-mail-admin, and is changed in all of them.
- Decided by: Benoit Tellier, after the twake-qa security review of twake-calendar-side-service (SEV-1, 2026-11-23); the pipeline of twake-contacts-frontend is the model, the commit-bound "Build this please <sha>" comment comes from this repository (#697, #699).
- Why: an unapproved fork used to run its code here and only lose the credentials for the rest of its build, but the agent is persistent and shared: a process it leaves behind can read the credentials of a later build, such as the next main delivery. Comments and reviews are now read on every page (100 per page at most).
- Scope: `Jenkinsfile`. An unapproved fork gets no CI feedback anymore, the authorization failure excepted.

## 2026-11-24, [UX] "Add delegated user" refuses a user already delegated

- Decision: in the "Add delegated user" modal of a user, an address already in the user's delegated users (case insensitive, surrounding spaces ignored) shows "<delegated user> is already a delegated user of <user>" in red in place of the user existence hint, and disables Add, as self delegation does. Nothing is sent.
- Decided by: chibenwa, [issue #743](https://github.com/linagora/twake-mail-admin/issues/743)
- Why: WebAdmin answers 200 to an existing delegation, so the console used to report "Delegated user added" while nothing changed.
- Scope: desktop and mobile, user detail page, Delegated Users section.

## 2026-11-25, [Infra] The console's nginx hides its version and sends a Referrer-Policy

- Decision: `nginx.conf` sets `server_tokens off;` and adds `Referrer-Policy: strict-origin-when-cross-origin` (with `always`) at the server level, re-declared in every `location` that has its own `add_header` (`/env.js`, `/index.html`, `/assets/`), next to the CSP and `X-Content-Type-Options`.
- Decided by: chibenwa, [issue #767](https://github.com/linagora/twake-mail-admin/issues/767); `strict-origin-when-cross-origin` rather than `no-referrer` chosen by agent (PR for #767), to be confirmed by chibenwa.
- Why: the exact nginx version helps fingerprint the image, and console paths hold user addresses that must not reach another origin; the bare origin is still sent so that a backend checking it keeps working.
- Scope: every response of the console image (documents, assets, env.js, error pages).

## 2026-11-25, [Product] Only platform operators see and remove the sources pointing at a user

- Decision: on a user's Mappings section, "Sources pointing to this user" and its "Remove all <type> sources" buttons need `GET` / `DELETE /mappings/sources/{username}`; without the GET the sources are neither fetched nor shown, while the user's own mappings (`GET /mappings/user/{username}`) stay. The profile generator offers both calls in GLOBAL mode only, and the vendored `functional-admin-mail-baseline.json` no longer grants `/mappings/sources/%@{domain}` but denies `/mappings/sources/{target}` (a documented difference from webadmin-proxy, see `profile-editor/UPSTREAM.md`).
- Decided by: chibenwa, [issue #770](https://github.com/linagora/twake-mail-admin/issues/770) (twake-qa security review SEV-1 of 2026-11-25); dropping the view for domain admins rather than a domain-filtered backend route chosen by agent (PR for #770), to be confirmed by chibenwa.
- Why: the route is a reverse lookup across every domain, so a domain profile pinning `{username}` to its own domain could still list and remove other tenants' aliases, forwards and groups pointing at its users.
- Scope: desktop and mobile, user detail page, Mappings section; generated DOMAIN profiles and the vendored mail baseline. The same change is still due in webadmin-proxy's own baselines.

## 2026-11-25, [UX] A Users domain filter naming an unmanaged domain stays applied

- Decision: when the Users list is opened with `?domain=` naming a domain that is not managed (unknown, or deleted since the link was made), the filter is kept and the Domain select shows it as an extra selected option "<domain> (domain not managed)"; picking "All domains" drops it. The URL is not rewritten.
- Decided by: agent, fixing [issue #772](https://github.com/linagora/twake-mail-admin/issues/772), which offered keeping or dropping the filter; to be confirmed by chibenwa.
- Why: the users of a deleted domain stay on the server and the list already badges them "domain not managed", so a link to them is meaningful; only the select disagreed with the list.
- Scope: desktop and mobile, Users list.

## 2026-11-25, [UX] The page of an unmanaged domain says so and shows no section

- Decision: the domain page first asks `HEAD /domains/{domain}`. On a 404 it shows only its header (kind "Unknown domain") and a notice "No domain named <domain> exists on this server." with a link back to Domains: no summary, section nor action. Any other failure of the check renders the page as before.
- Decided by: agent, fixing [issue #773](https://github.com/linagora/twake-mail-admin/issues/773), modelled on the user page's "Address without account" state.
- Why: a stale link used to open a full domain page with scattered errors and actions (Save, Run) that make no sense for a domain the server does not have.
- Scope: desktop and mobile, mail domain page (`/domains/domain/<domain>`).

## 2026-11-25, [UX] Provision templates only from an account of the target's domain, and only a Templates folder

- Decision: in the domain and user "Provision templates" dialogs, the source user must belong to the target domain (the user's domain on the user page), whatever the console mode, and the folder name must be empty (sent as none, the server uses `Templates`), `Templates` or `Templates.<sub-folder>` (case sensitive, trimmed before sending). A typed source of another domain (once its `@` is typed) or another folder is flagged in red on its field and disables Start task; the source user suggestions are limited to the target domain. A 400 naming either field keeps the dialog open with its values, a sentence naming the refused field and the server message. This replaces the DOMAIN-mode-only source domain check.
- Decided by: chibenwa, [issue #798](https://github.com/linagora/twake-mail-admin/issues/798), following tmail-backend [61dd831](https://github.com/linagora/tmail-backend/commit/61dd83111af55831623fad32cf4e741989f06800) (GHSA-xh5x-j93m-v7p8); flagging the source only once its `@` is typed chosen by agent (PR for #798), to be confirmed by chibenwa.
- Why: the backend now answers 400 to both, as the task used to copy (and prune) any folder of any user of any tenant.
- Scope: desktop and mobile, domain page and user page, Tasks section.

## 2026-11-25, [UX] Domain Admins accepts only users of the domain

- Decision: in the "Add admin" modal of a calendar domain, an address whose domain part (after the last `@`, case insensitive) is not the page's domain shows "Only users of <domain> can administer it" in red in place of the user existence hint, and disables Add; nothing is sent. The suggestions under the field list only users of that domain. A 400 from the side service still keeps the modal open with the typed address and the server message, without "Admin added". In the list, an existing admin of another domain carries a badge "Other domain: cannot be added again" and keeps its Remove button.
- Decided by: chibenwa, [issue #799](https://github.com/linagora/twake-mail-admin/issues/799), following twake-calendar-side-service [3c5855a](https://github.com/linagora/twake-calendar-side-service/commit/3c5855a433c53b0bce37e1214da639e12ef7d930) which answers 400 to such a `PUT /domains/{domain}/admins/{username}` while `DELETE` still works.
- Why: the console used to offer and send an admin the server now refuses, and gave no hint that admins granted before the check can no longer be granted again.
- Scope: desktop and mobile, calendar domain page and domain admin "Calendar Admins" page, Domain Admins section.

## 2026-11-26, [Security] Refusing team mailbox quota edits also refuses the route setting both limits

- Decision: the profile editor's "Update the quota" action of the team mailbox Quota sub-tab (`domains.team-mailboxes.quota.save`) also covers `PUT /domains/{domain}/team-mailboxes/{mailbox}/quota/limit`. The console never calls this route. It sets both limits at once, so a generated profile that refuses the action now denies it before including the mail baseline. validation.md lists it as a "never called" row so the inventory stays aligned with it.
- Decided by: chibenwa, following webadmin-proxy [PR #74](https://github.com/linagora/webadmin-proxy/pull/74) (issue #73), which closed the same gap in `linagora-mail-functional-support.json`.
- Why: the mail baseline allows `/domains/{domain}/*`, and the editor only denied `…/quota/limit/count` and `…/size`. A support profile answering "no" to quota edits could still lift every team mailbox limit of its tenant.
- Scope: profile editor (generated profiles reusing the mail baseline), validation.md. No UI change.
## 2026-11-26, [Architecture] A generated DOMAIN profile carries the vendored-only security rules itself

- Decision: with a baseline, every generated DOMAIN profile starts with `{"denied": true, "endpoint": "/mappings/sources/{target}"}` (`DOMAIN_ALWAYS_DENIED` in `profile-editor/twake_profile_editor/generator.py`), before its other denies, and ends, right before its `include`, with the `POST /users/{user}/templates` and `POST /domains/{targetDomain}/templates` denies of #634 (`DOMAIN_FALLBACK_DENIED`). A granted template provisioning is emitted as an allow ahead of those denies, even though the vendored baseline allows it. None of these is filtered through the vendored baseline. A DOMAIN grant that `DOMAIN_ALWAYS_DENIED` would block makes generation fail (`UnscopedDomainRule`), with or without a baseline: it is an inventory bug, never a reason to drop the deny. GLOBAL profiles carry none of them. This completes the 2026-11-25 decision "Only platform operators see and remove the sources pointing at a user" and #634: the vendored baseline's rules stay, but are no longer what protects a deployment.
- Decided by: chibenwa, [issue #803](https://github.com/linagora/twake-mail-admin/issues/803) (twake-qa security review SEV-1 of 2026-11-26); the narrow fixed list rather than a deny derived from every GLOBAL-only endpoint chosen by agent (PR for #803), to be confirmed by chibenwa. The template rules and the failure on an overlapping grant follow Arsnael's review of [PR #804](https://github.com/linagora/twake-mail-admin/pull/804).
- Why: webadmin-proxy resolves `classpath://functional-admin-mail-baseline.json` against its own resource, which still grants `/mappings/sources/%@{domain}` and lacks the template rules, so `/users/%@{domain}/*` and `/domains/{domain}/*` allow provisioning `from=` a user of another tenant. A rule held only by the vendored copy never applies, and the generator's `--check` reads that copy; the generator tests now also expand the include against the upstream rule set.
- Scope: profile editor, generated DOMAIN profiles reusing a baseline. Profiles generated since #770 must be regenerated. The change is still due in webadmin-proxy's own baselines.

## 2026-12-01, [UX] A new calendar gets the colour its dialog shows; a calendar without colour is drawn with it

- Decision: the "Create calendar" dialog starts with `#007fd8` (`DEFAULT_CALENDAR_COLOR`) in its Color code, so the colour the picker shows is the colour sent as `apple:color`. Clearing the code still creates the calendar without colour. In the calendar list, a calendar without `apple:color` (created elsewhere, or cleared) is drawn with that same default colour instead of grey, matching the picker of its Edit dialog and Twake Calendar, which also draws such a calendar with a default colour.
- Decided by: chibenwa, [issue #819](https://github.com/linagora/twake-mail-admin/issues/819); doing both the prefilled colour and the default in the list chosen by agent (PR for #819), to be confirmed by chibenwa.
- Why: the dialog showed a blue colour but created a calendar without colour, drawn grey in the list.
- Scope: desktop and mobile, user detail Calendars section, Create calendar dialog and calendar rows.

## 2026-12-01, [UX] Calendar event archival says it only archives the main calendar

- Decision: the descriptions and the "no criterion set" warnings of the calendar event archival (user page Tasks "Archive calendar events", Common Tasks "Calendar event archival") say that only the events of each user's main calendar are moved to the "Archival" calendar, and that the other calendars are left untouched, in every locale. The console does not try to archive the other calendars itself.
- Decided by: chibenwa, [issue #820](https://github.com/linagora/twake-mail-admin/issues/820); fixing the wording rather than asking the side service to archive every calendar chosen by agent (PR for #820), to be confirmed by chibenwa.
- Why: twake-calendar-side-service's `CalendarEventArchivalService.archiveUser` archives the default calendar only, by design (twake-calendar-side-service#446), while the console promised "every event" of the user.
- Scope: desktop and mobile, user detail Tasks and Common Tasks, archival with or without criteria.

## 2026-12-01, [UI] Every "at <time>" line of the console formats the time the same way

- Decision: the Health Check "Checked at" line and the Tasks "Updated at" line write the time with `formatTime` (`src/i18n/format-time.ts`): the default `toLocaleTimeString` of the UI language, with no option, as the other dates of the console. In English the hour has no leading zero ("3:38:20 AM"); in French it keeps two digits ("03:38:20").
- Decided by: chibenwa, [issue #810](https://github.com/linagora/twake-mail-admin/issues/810); aligning Health Check on the Tasks format through a shared formatter chosen by agent (PR for #810), to be confirmed by chibenwa.
- Why: Health Check forced `hour: "2-digit"` and showed "03:38:20 AM" while Tasks showed "3:38:20 AM" for the same second.
- Scope: desktop and mobile, Health Check and Tasks pages.

## 2026-12-01, [UX] Only an account can be registered as a calendar user

- Decision: the calendar user page of an address that is not a registered user checks the account (`HEAD /users/{username}`). A 404, or a name no account can have, shows the "no account" state of the mail user page ("Address without account", "No account named … exists on this server", links to search the users), without the "not registered" hint nor "Register this user". Any other failure of the check offers registration as before; a registered user whose account is gone keeps its calendar page. In the "Edit registered user" dialog, a changed e-mail is checked like in the "Register a user" dialog: "User not found" under the field and Confirm disabled until it is an account; the unchanged e-mail is not checked, and a malformed one is still reported by Confirm. The e-mail of another registered user (case and surrounding spaces ignored) reads "Already registered" and keeps Confirm disabled, as in the Register dialog ([issue #840](https://github.com/linagora/twake-mail-admin/issues/840): the side service answers 409 to it).
- Decided by: chibenwa, [issue #811](https://github.com/linagora/twake-mail-admin/issues/811); keeping a registered user without account viewable, and offering registration when the check fails, chosen by agent (PR for #811), to be confirmed by chibenwa.
- Why: the side service accepts `POST /registeredUsers` and `PATCH /registeredUsers` for an address without account; the console is where an operator is kept from creating a calendar user nobody can log in as.
- Scope: desktop and mobile, APPLICATION "CALENDAR", user detail page and Registered users page, GLOBAL and DOMAIN modes.

## 2026-12-01, [Tech] The domain page checks the domain with GET, not HEAD

- Decision: the domain page checks whether its domain is managed with `GET /domains/{domain}` (204 managed, 404 unmanaged) instead of `HEAD /domains/{domain}`. The behaviour decided on 2026-11-25 ("The page of an unmanaged domain says so and shows no section") is otherwise unchanged; this entry replaces only its request.
- Decided by: chibenwa, [issue #814](https://github.com/linagora/twake-mail-admin/issues/814).
- Why: WebAdmin declares only a GET route for a domain (`DomainsRoutes.defineDomainExists`) and answers 200 to a HEAD on it whatever the domain, so the unknown domain notice never showed.
- Scope: desktop and mobile, mail domain page (`/domains/domain/<domain>`).

## 2026-12-01, [UX] An empty mail repository says in its row why its actions are disabled

- Decision: in the Mail Repositories list, a repository with no mail shows, below its name and description, the visible line "Empty: nothing to reprocess, move or clear" whenever the profile offers at least one of these actions. Its Reprocess, Move and Clear buttons stay disabled, keep their "This repository is empty" `title`, and point to that line with `aria-describedby`. A repository holding mails shows no such line.
- Decided by: chibenwa, [issue #817](https://github.com/linagora/twake-mail-admin/issues/817); the visible inline hint rather than `aria-disabled` plus a tap/focus tooltip chosen by agent (PR for #817), to be confirmed by chibenwa.
- Why: a `title` shows only on mouse hover, and a disabled button gets neither tap nor focus, so on touch screens and by keyboard the reason the actions were disabled (introduced by #420) could not be reached.
- Scope: desktop and mobile, Mail Repositories list only. Other disabled buttons explained only by a `title` are not covered.

## 2026-12-01, [UX] The page of an unknown calendar domain says so and shows no section

- Decision: the calendar domain page (`/domains/domain/<domain>`, APPLICATION CALENDAR) follows the 2026-11-25 decision "The page of an unmanaged domain says so and shows no section", extending its scope: on a 404 it shows only its header (kind "Unknown domain") and the same notice with a link back to Domains, without summary, section nor action. It checks with `GET /domains/{domain}` rather than `HEAD`; any other failure of the check renders the page as before. The resource sub-page is unchanged.
- Decided by: agent, fixing [issue #818](https://github.com/linagora/twake-mail-admin/issues/818), to be confirmed by chibenwa.
- Why: a stale link opened a full calendar domain page with four 404s and actions for a domain the server does not have. The Twake Calendar side service answers 200 to `HEAD /domains/{domain}` for any domain and 404 only to `GET`.
- Scope: desktop and mobile, calendar domain page.

## 2026-12-01, [UX] The user search mode says what it does to the Domain members address book, and can be reapplied

- Decision: in the calendar domain Settings section, >>>>>>> mainunder the User search mode select, a line says what the picked mode does to the "Domain members" address book (Enabled: every member reads it, created if missing; Limited: members lose read access, administrators and contacts kept, created if missing; Disabled: same, a missing book is not created; system default: the fallback mode applies with its rule). A "Reapply access rule" button, gated on `PATCH /domains/{domain}/settings` and shown only while the form holds no unsaved change, sends `{"userSearchMode": <stored value>}` (`null` when unset), with a note that domains set to Limited or Disabled before the side service applied the rule must be reapplied once. A 500 from Save or Reapply shows "The access rule … could not be applied", says the settings were not saved and that retrying is safe, and offers a Retry toast action sending the same request again; any other error keeps the former message without Retry. The Domain members hint, the domain and global sync task texts and both Clear Domain members dialogs say that member read access follows the mode, that every mode is synchronized, Disabled included, and that clearing a missing book creates nothing, in every locale.
- Decided by: chibenwa, [issue #834](https://github.com/linagora/twake-mail-admin/issues/834), following twake-calendar-side-service [1ecbe28](https://github.com/linagora/twake-calendar-side-service/commit/1ecbe28f2333445942d74b819cf99d971558ab64); hiding Reapply while the form is dirty, and Retry offered on 500 only, chosen by agent (PR for #834), to be confirmed by chibenwa.
- Why: `userSearchMode` now sets the Sabre ACL of the domain's `domain-members` address book, existing books are not migrated, and a 500 can now mean the ACL could not be applied.
- Scope: desktop and mobile, APPLICATION CALENDAR, calendar domain page and domain admin Calendar Settings page, domain Tasks, Domain contacts, Common Tasks. The profile editor gains the action `reapply` of the Settings section.

## 2026-12-02, [UX] The resend of one unsent mail is named apart from the resend of all, and the unsent mail tasks label their details

- Decision: a `resend-unsent-mails` task whose `additionalInformation.unsentMailId` is set reads "Resend unsent mail" (Tasks list, task dialog and page, cancel confirmation, and the toast of the per-row Resend of the Unsent Mails page), with the mail id as its target, linked to `/unsent-mails/mail/<id>`; without it, it still reads "Resend all unsent mails". The details of the resend and deletion of unsent mails are labelled: Sent mails, Deleted mails, Failed mails, Unsent mail (linked), Sender, Recipient, Limit; the `failedCount` label is scoped to these two task types.
- Decided by: agent, fixing [issue #841](https://github.com/linagora/twake-mail-admin/issues/841), to be confirmed by chibenwa.
- Why: the Twake Calendar side service uses one task type for the bulk and the single-mail resend; the single one read "Resend all unsent mails" while its toast said "Resend mail", and its details showed the raw keys.
- Scope: desktop and mobile, APPLICATION CALENDAR, Tasks list, task dialog and page, Unsent Mails page, in every locale.

## 2026-12-02, [UX] Domain import counts each domain once, whatever its case

- Decision: the Domains import file is deduplicated case-insensitively before anything is sent: of `QA.ORG`, `qa.org` and `Qa.Org` only the first spelling is kept and sent, and the import total counts it once. Within one import, a domain just created counts as "Already exist" if met again; one whose creation failed is still tried again.
- Decided by: agent, fixing [issue #839](https://github.com/linagora/twake-mail-admin/issues/839), to be confirmed by chibenwa.
- Why: domain names are case-insensitive and WebAdmin answers 204 to a `PUT` of an existing domain, so each spelling was sent and counted as "Created".
- Scope: desktop and mobile, Domains page Import.

## 2026-12-02, [UX] A booking link on a listed but unbookable calendar is named and flagged, not "Calendar deleted"

- Decision: on the user page, Booking Links section, a link's calendar is found among the user's calendars by their self href or, for a delegated calendar, by the href of its source (`calendarserver:delegatedsource`), both without `.json`. A link whose calendar is found shows its name; when that calendar is not bookable (resource, read-only share: the rule of issue #27) an orange line "Not offered for booking links (resource or read-only calendar)" follows. "Calendar deleted" is kept for a link whose calendar matches none of them. The edit dialog shows such a calendar by its name in the disabled current option, still asking for a bookable one before Save. The create and edit dropdowns are unchanged (bookable calendars only, by their self href).
- Decided by: agent, fixing [issue #838](https://github.com/linagora/twake-mail-admin/issues/838), to be confirmed by chibenwa. Whether the side service should refuse booking links on resource calendars is left to the maintainers.
- Why: the side service accepts a link on the source URL of a resource calendar from its administrator (e.g. through WebAdmin), and the console used to report that existing calendar as deleted.
- Scope: desktop and mobile, APPLICATION CALENDAR, user page, Booking Links section and its edit dialog.

## 2026-12-02, [UX] Resending an unsent mail that is gone says so and starts no task

- Decision: when `POST /unsentMails/{id}?action=resend` answers 404, the console shows "This unsent mail no longer exists (already resent or deleted)" and no task toast. On the Unsent Mails page the row is dropped and the list refreshed; on the unsent mail page it goes back to the list. Any other failure keeps the "Error resending mail" toast with the server message. Deleting one mail stays a success on 204, even when it was already gone. Deleting a selection keeps using the `POST /unsentMails?action=delete` task; the console never calls `DELETE /unsentMails`.
- Decided by: chibenwa, [issue #857](https://github.com/linagora/twake-mail-admin/issues/857), following twake-calendar-side-service [a043976](https://github.com/linagora/twake-calendar-side-service/commit/a04397662d64bf86c01e32a636073bd0c12c42d2).
- Why: the side service now answers 404 and submits no task for an unknown mail, and `DELETE /unsentMails` refuses the selection filters with a 400.
- Scope: desktop and mobile, APPLICATION CALENDAR, Unsent Mails page and unsent mail page, in every locale.

## 2026-12-02, [UX] Calendar Delete user data suggests the side service steps and refreshes the user page once it ended

- Decision: in the calendar Delete user data dialog, "Resume from step" stays free text and suggests, in their order of execution, `DavCalendarDeletionTaskStep`, `DavContactDeletionTaskStep`, `DavDomainMemberDeletionTaskStep`, `CalendarSearchDeletionTaskStep`, `BookingLinkDeletionTaskStep` and `OpenPaaSUserDeletionTaskStep`, each with what it deletes in the UI language; any other typed step is sent as-is. Once a deletion started from the user page is known to have ended (whatever its status), the Calendars, Address Books and Booking Links sections are read again and the registration is re-checked, so a user the deletion unregistered reads "not registered" with no reload. The confirmation text is unchanged: it already says the booking links are deleted. The task page still shows the per-step statuses only in the raw JSON, as for every other deletion step.
- Decided by: agent, fixing [issue #856](https://github.com/linagora/twake-mail-admin/issues/856), to be confirmed by chibenwa.
- Why: the side service now deletes the user's booking links in its own step, usable as `fromStep`; an older side service lacks it, hence suggestions rather than a closed list.
- Scope: desktop and mobile, APPLICATION CALENDAR, user page, User Tasks Delete user data dialog and the sections it empties.
  
## 2026-12-02, [UX] Each remove button of the team calendar Members dialog names its member

- Decision: in the team calendar Members dialog, the − button of an existing member is announced "Remove <email>", and "Undo removal of <email>" once its removal is staged; the − button of a staged addition is announced "Remove <email>". The name is an `aria-label` built like the row's "Role of <email>" select, in every locale; the hover `title` stays the short "Remove" / "Undo removal".
- Decided by: chibenwa, [issue #842](https://github.com/linagora/twake-mail-admin/issues/842); keeping the short hover `title` chosen by agent (PR for #842), to be confirmed by chibenwa.
- Why: every row's button was named just "Remove", so a screen reader user could not tell which member a button removes; the list pages already name their buttons after the user.
- Scope: desktop and mobile, calendar domain page, Team Calendars section.

## 2026-12-02, [UX] Task rates and "older than" values the server would refuse are refused on the field

- Decision: in every task dialog built from task parameters (Common Tasks, user, domain and calendar tasks, mail repository reprocessing, dead letter redelivery), a free-text rate (`…PerSecond`) must be a whole number from 1 to 2147483647, and the free-text "Older than" of the Trash and Spam cleanups a positive amount optionally followed by a unit James reads (`5d`, `12h`, `2w`, `3 days`…). Any other value shows "Enter a whole number greater than 0" or "Enter a duration greater than 0…" in red under the field (`role="alert"`, `aria-invalid`) and disables Start task; nothing is sent. An empty optional field is still left out of the request. A parameter can set its own check with `TaskParam.validation`.
- Decided by: chibenwa, [issue #844](https://github.com/linagora/twake-mail-admin/issues/844); refusing 0 in "Older than" and checking it against James' units chosen by agent (PR for #844), to be confirmed by chibenwa.
- Why: deployed James backends accept `messagesPerSecond=0` or `-1` and create one failing task per user; other values were only refused by WebAdmin after the operator confirmed, sometimes with an unrelated message.
- Scope: desktop and mobile, every dialog using the task parameter form.

## 2026-12-02, [UX] A user page name without domain that is no account reads "Invalid address"

- Decision: the user page (mail and calendar) of a name without `@` ("bob", "../../domains", "%") still asks `HEAD /users/{name}`; on a 404 it shows the "Invalid address" state ("<name> is not a valid address.", no section, no further request) instead of "Address without account". A 200 keeps the account page, so a server without virtual hosting still shows its accounts. Names with an `@` keep the 2026-10-25 behaviour (#461). The user fields (`useCheckUserExists`) are unchanged.
- Decided by: chibenwa, [issue #848](https://github.com/linagora/twake-mail-admin/issues/848); keeping the HEAD and deciding on its 404, rather than refusing every name without domain, chosen by agent (PR for #848), to be confirmed by chibenwa.
- Why: with virtual hosting no account nor mapping source can lack a domain, and the address routes refused such names with a 400 shown in red in the Forwards section; the console does not know whether the server uses virtual hosting.
- Scope: desktop and mobile, mail and calendar user pages.

## 2026-12-02, [UX] The address book Sharing dialog shows a server refusal in the dialog

- Decision: in the user page Address Books section, when `POST /users/{username}/addressbooks/{addressBookId}/invitee` fails (e.g. the new 400 for a sharee of the owner's domain who is no user, or the owner itself), the Sharing dialog stays open with its staged changes and shows "Error updating sharing" with the server message in a red area above Cancel / Apply (`role="alert"`), instead of a toast; it is cleared on the next Apply. The `dav:share-access` codes stay read = 2, read-write = 3, revoke = 4, administration = 5, already used by the console; adding a sharee still requires an existing user other than the owner, and removing a sharee who no longer exists is not checked.
- Decided by: chibenwa, [issue #860](https://github.com/linagora/twake-mail-admin/issues/860); an in-dialog error area rather than a toast chosen by agent (PR for #860), to be confirmed by chibenwa.
- Why: the side service fixed its documented codes (4 and 5 were swapped) and now refuses with a 400 a sharee who is no user, instead of answering 204 and sharing nothing.
- Scope: desktop and mobile, user page Address Books Sharing dialog (owned books and shared copies).

## 2026-12-03, [Infra] The delivered console image is built with --pull --no-cache

- Decision: the `Deploy docker image` stage of the Jenkinsfile builds with `docker build --pull --no-cache`, and `DOCKER.md` documents the same command. The serve stage keeps `FROM nginx:alpine` followed by `apk upgrade --no-cache`.
- Decided by: chibenwa, [issue #863](https://github.com/linagora/twake-mail-admin/issues/863); `--no-cache` on the whole build rather than a cache-busting build argument on the `apk upgrade` layer only, chosen by agent (PR for #863), to be confirmed by chibenwa.
- Why: the Jenkins agent is persistent, so a plain `docker build` reused a stale `nginx:alpine` and the cached `apk upgrade` layer, and the published image kept busybox and OpenSSL flaws fixed upstream long before (Alpine 3.24.4 image: 7 HIGH). A fresh build of the same Dockerfile gets busybox 1.37.0-r32 and libcrypto3/libssl3 3.5.10-r0. Rebuilding `npm ci` on every delivery is the cost.
- Scope: published images (`linagora/twake-mail-admin`, `linagora/twake-mail-admin-pr`). The local e2e and QA builds keep their cache.

## 2026-12-04, [UX] Team mailbox members can be added as read-only readers

- Decision: the team mailbox Add member dialog offers the roles Member (default), Manager and Reader, with a one-line description of the picked role under the selector (Reader: can read the team mailbox but not change it). Picking another role for an existing member still turns Add into Change role. The member list shows the translated role; a role the console does not know is shown as sent by the server, never as member. No extra permission: the role travels in the query string of the already gated `PUT /domains/{domain}/team-mailboxes/{mailbox}/members/{username}`.
- Decided by: chibenwa, [issue #868](https://github.com/linagora/twake-mail-admin/issues/868), following tmail-backend [89aea32](https://github.com/linagora/tmail-backend/commit/89aea328301fd511aee696637109da2eba0d6a72) which adds the `reader` role; the Member and Manager descriptions chosen by agent (PR for #868), to be confirmed by chibenwa.
- Why: tmail-backend now accepts `?role=reader`, and members holding it must be shown correctly.
- Scope: desktop and mobile, team mailbox detail page Members section.
  
## 2026-12-04, [UX] A domain DKIM key is checked for 1024 to 4096 bits before sending, and a refusal stays in its dialog

- Decision: the mail domain page gets a DKIM section (`GET/PUT/DELETE /domains/{domain}/dkim`): the DNS record to publish (name, type, value, each copyable, public key in a collapsed detail), or "No DKIM configuration" when the domain has none, a Configure / Rotate dialog and a Delete confirmation. The dialog generates the key on the server by default; "Provide my own private key" shows a PEM field whose help says "RSA key of 1024 to 4096 bits (2048 recommended)" with the `openssl` command. A PKCS#1 or PKCS#8 RSA key the console can read (DER parsed in the browser, no WebCrypto) under 1024 or over 4096 bits is flagged in red on the field and disables Confirm; nothing is sent. A key it cannot read is sent as typed. A refusal of the server (400 included) is shown in the dialog with its "Server message:", which stays open with the typed selector and key; the current configuration is neither reloaded nor changed. Rotating prefills the next selector (trailing number plus one) and warns that the current record stops matching. A server without the routes shows "DKIM configuration is not available on this server". The private key is never kept once the dialog closes and is masked in the curl preview.
- Decided by: chibenwa, [issue #869](https://github.com/linagora/twake-mail-admin/issues/869) following tmail-backend [31380cc](https://github.com/linagora/tmail-backend/commit/31380cc3b0a6b512537f9f3bf2ab05e6a0f4514e), implemented with the section of [issue #867](https://github.com/linagora/twake-mail-admin/issues/867) (tmail-backend [9e7e8b9](https://github.com/linagora/tmail-backend/commit/9e7e8b98dc029cce818c0792139d5aadde07c136)). The refusal shown in the dialog rather than in a toast (as the console's form dialogs do), and parsing the DER rather than WebCrypto so PKCS#1 keys are checked too, chosen by agent (PR for #869), to be confirmed by chibenwa.
- Why: tmail-backend now refuses keys outside 1024 to 4096 bits with a 400, as RSA signing of a much larger key on the shared spooler threads slows mail processing for every tenant.
- Scope: desktop and mobile, APPLICATION MAIL, mail domain page (GLOBAL mode). The profile editor gains the DKIM section (`store`, `delete`). The section, its dialogs and texts are those of the #867 entry below, which also brings the domain deletion dialog note, the domain admin page and the E2E tests; this entry keeps the key size check and the refusal kept in the dialog.

## 2026-12-04, [UX] A mail domain shows, configures, rotates and deletes its DKIM key; the private key is never shown back

- Decision: the mail domain page gains a collapsible "DKIM" section (and DOMAIN mode a "DKIM" page under Domain settings), gated on `GET /domains/{domain}/dkim`. Without configuration it reads "No DKIM configuration: outgoing emails of this domain are not DKIM-signed." with "Configure DKIM" (`PUT`); with one it shows the selector, DNS record name, type and value (wrapping monospace, each with a copy button), the public key in an expandable detail, and, when the value exceeds 255 characters, the record as a zone file line split into 255-character quoted strings. The section says the private key is never shown. The configure dialog prefills the selector `s1` (rotation: the current selector with its trailing number incremented, `s1` → `s2`, or `2` appended), checks it on the field against DNS labels and the 253-character record name, and offers "Generate a new 2048-bit key on the server" (default, no `privateKey` sent) or "Provide my own private key" (PEM textarea, with the `openssl` command; a readable key outside 1024 to 4096 bits is flagged on the field and not sent, as decided for #869 above). It warns that the key signs right away, previews the curl command with the private key masked as `***`, and mentions the 5-minute mailet cache retention. The dialog is unmounted when closed, so the typed key is dropped. A 400 keeps it open with the server message. "Rotate DKIM key" titles the dialog after the rotation and warns that the current record is invalidated; reusing the current selector is allowed but flagged. "Delete DKIM configuration" (`DELETE`) confirms in a destructive dialog naming the domain, then shows the empty state. A route-missing 404 shows "DKIM is not available on this server", remembered like the signature templates (#650). The domain deletion dialog, when `GET /domains/{domain}/dkim` is allowed, names the domain's DKIM configuration and says that Cassandra and PostgreSQL delete it with the domain while the memory backend needs it deleted first. It does not block the deletion.
- Decided by: chibenwa, [issue #867](https://github.com/linagora/twake-mail-admin/issues/867), following tmail-backend [9e7e8b9](https://github.com/linagora/tmail-backend/commit/9e7e8b98dc029cce818c0792139d5aadde07c136). Chosen by agent (PR for #867), to be confirmed by chibenwa: the `s1` default, the incremented-number suggestion, the zone file line, the dedicated DOMAIN-mode page, and an informative rather than blocking note in the domain deletion dialog.
- Why: `DomainDKIMSign` signs only the domains having a DKIM configuration, and WebAdmin never returns the private key. Operators need the DNS record to publish, and a rotation that does not break verification of the emails in transit.
- Scope: desktop and mobile, APPLICATION MAIL, mail domain page, DOMAIN-mode DKIM page, Domains list deletion dialog, every locale. The profile editor gains the section `domains.dkim` (actions `store`, `delete`) and the DOMAIN-mode page; the Delete domain action also covers `GET /domains/{domain}/dkim`.

## 2026-12-04, [UX] Team mailbox: a Mail reception section toggles mail reception and remote mail reception

- Decision: the team mailbox page gains a collapsible "Mail reception" section, between Members and Folders, holding two switches (`role="switch"`, `aria-checked`): "Receive mail" bound to `…/mail-reception`, and "Receive mail from external senders" bound to `…/remote-mail-reception`. Each switch is shown when its GET is allowed and disabled when its PUT is not; the section is hidden when neither GET is allowed, and on a server whose WebAdmin answers the 404 of a missing route. Turning mail reception off asks for a (non-destructive) confirmation saying that all incoming mail bounces and that members lose the right to post into INBOX (JMAP `maySubmit`); turning it on, and toggling remote reception, do not. While mail reception is off, the remote switch stays visible with a note that it has no effect. After a PUT the statuses are reloaded; a 204 shows a success toast, a 404 says "The team mailbox or its INBOX was not found", any other failure "Error updating mail reception", both with the server message. No badge is added to the header or the list (optional in the issue). No change to the folder Extra ACL view: WebAdmin's `extraAcl` never lists negative entries and its Clear keeps them, so `-anyone p` and `-$remote@domain p` cannot be shown nor deleted from the console.
- Decided by: chibenwa, [issue #870](https://github.com/linagora/twake-mail-admin/issues/870), following tmail-backend [793cef8](https://github.com/linagora/tmail-backend/commit/793cef8a41386f2a2523f2a589c2466c99f040c1); placement, hiding on a missing route, no badge and the non-destructive confirmation chosen by agent (PR for #870), to be confirmed by chibenwa.
- Why: tmail-backend can now refuse all mail, or mail from unauthenticated senders, for a team mailbox; both are on by default.
- Scope: desktop and mobile, APPLICATION MAIL, team mailbox page (GLOBAL and DOMAIN modes). validation.md and the profile editor gain the section `mail-reception` with four actions; in DOMAIN profiles the `{domain}` of the routes is pinned to the admin's domain.

## 2026-12-07, [Infra] The e2e browsers come from the Playwright image on Microsoft's registry

- Decision: on Linux, `e2e/pre-build.sh` copies the browser directories `playwright install chromium` needs (Chromium, its headless shell, FFmpeg) from `mcr.microsoft.com/playwright/java:v<playwright.version>-noble` into the Playwright cache, when they are missing from it. The version is read from `e2e/pom.xml`. `playwright install chromium` still runs afterwards: it checks the result, and downloads as before when the copy failed. A lock file in the cache serializes the executors of an agent, and the image is removed once copied.
- Decided by: Rene Cordier; reading the directories from `playwright install --dry-run` and limiting the copy to Linux chosen by agent, to be confirmed by Rene Cordier.
- Why: Playwright downloads Chrome for Testing from Google Cloud Storage, which answers 403 "not available in your location" to the IP of the CI agents, failing the End to end tests stage.
- Scope: `e2e/pre-build.sh`, CI and local Linux runs.

## 2026-12-08, [UX] Tapping any entry of the mobile navigation sheet closes it, the current page's included

- Decision: below the `md` breakpoint, the navigation sheet closes on every navigation, including a tap on the entry of the page already shown (a same-path navigation): the sheet close is keyed on the location key, not the pathname.
- Decided by: chibenwa, [issue #883](https://github.com/linagora/twake-mail-admin/issues/883); keying on the location key rather than an `onClick` on each entry chosen by agent, to be confirmed by chibenwa.
- Why: a tap on an entry means "show me this page"; leaving the sheet over the page forced the operator to close it by hand.
- Scope: mobile, every layout rendering `MobileSidebarBar` (global, domain admin, calendar domain admin).
## 2026-12-08, [UX] Each remove button of the calendar Delegation and address book Sharing dialogs names its invitee

- Decision: in a user's calendar "Delegation (invitees)" dialog and address book "Sharing" dialog, the − button of an existing invitee / sharee is announced "Remove <email>", and "Undo removal of <email>" once its removal is staged; the − button of a staged addition is announced "Remove <email>". As in the team calendar Members dialog, the name is an `aria-label` built like the row's "Right of <email>" select, in every locale (keys `removeInvitee` / `undoRemoveInvitee`); the hover `title` stays the short "Remove" / "Undo removal".
- Decided by: chibenwa, [issue #884](https://github.com/linagora/twake-mail-admin/issues/884).
- Why: every row's button was named just "Remove" (by its `title` only, never shown on a touch screen), so a screen reader user could not tell which invitee a button removes; the team calendar Members dialog already names them.
- Scope: desktop and mobile, user page, Calendars and Address books sections.

## 2026-12-08, [UX] Contacts can be imported into a domain without a `dab` address book, which the import creates

- Decision: in the calendar domain "Domain contacts" section (and the DOMAIN mode page), "Import" on the Shared domain address book (`dab`) stays offered whether or not the domain has one; its hint adds, in every locale, that a missing book is created by the first import, readable by the users of the domain. Once the import task is over the row reads its contact counter again, so a `dab` the import created shows its count without reloading. A file holding no `BEGIN:VCARD` is refused with "The file holds no contact to import" and sends no request. A 404 from the import is titled "Domain does not exist" (key `errorImportUnknownDomain`) with the server message as details; other failures keep "Error importing contacts".
- Decided by: chibenwa, [issue #891](https://github.com/linagora/twake-mail-admin/issues/891), following twake-calendar-side-service [4b69326](https://github.com/linagora/twake-calendar-side-service/commit/4b69326fac6dc12e2c87de2e90c22f60ec3c2e38).
- Why: neither Sabre nor the side service creates `dab` with the domain; the import now creates it, so its 404 can only mean an unknown domain, and an empty import still answers 400 and creates nothing.
- Scope: desktop and mobile, domain page and domain admin "Domain contacts" section.
  
## 2026-12-08, [UX] Delegated Users show and set whether a delegated user sends as the user or on behalf of them

- Decision: the Delegated Users section lists `GET /users/{user}/authorizedUsers?details=true`. Each row shows how the delegated user sends, "Send as" or "Send on behalf", as a select named "Sending mode of <delegated user>" when `PUT /users/{user}/authorizedUsers/{delegated}` is allowed (it sends `?sendAs=true|false` and refreshes the list), as a text badge otherwise. The "Add delegated user" modal gets a "Can send as <user>" checkbox, checked by default (the server default), explained by a help line; unchecked, the call carries `?sendAs=false`, checked it carries no `sendAs` so the add stays the same call as before. An address already delegated (#743) is still refused while the checkbox matches its current mode, and is offered as a mode change (orange hint, "Update" button, "Sending mode updated") when it differs. An unknown user cannot be restricted (red hint, Add disabled: the server answers 400), and a user of another domain gets an orange hint that the server may refuse cross-domain delegation; any other 400 is shown in the modal. Removing a delegated user sending on behalf says the removal also lifts that restriction.
- Older server: a list of bare addresses (the `details` parameter ignored) hides the badges, the selects and the checkbox. An empty list tells nothing and is taken as a server supporting the mode.
- Decided by: chibenwa, [issue #890](https://github.com/linagora/twake-mail-admin/issues/890), following apache/james-project [60fc169](https://github.com/apache/james-project/commit/60fc169b968306ed9611c6c0af0f916b2deb8bca); a select rather than a switch per row, the "Update" offer in the add modal and treating an empty list as supporting the mode chosen by agent (PR for #890), to be confirmed by chibenwa.
- Why: James now lets a delegator restrict a delegatee to sending on behalf; the admin must see and set it where delegations are managed.
- Scope: desktop and mobile, user page, Delegated Users section (MAIL).

## 2026-12-08, [UX] A team mailbox extra sender of another domain can always be removed

- Decision: in a team mailbox's Extra Senders section, the remove button stays enabled for every listed sender, including one of another domain, whatever the cross-domain sharing setting; no warning is shown on removal. A failed removal toasts "Error removing extra sender" with the server message, and the console names no cause of its own (a 400 now means an invalid address, a system user or a team mailbox member; a 404 a missing team mailbox). Adding is unchanged: the other-domain warning of the add modal and the 400 shown in it stay.
- Decided by: chibenwa, [issue #888](https://github.com/linagora/twake-mail-admin/issues/888), following tmail-backend [cf6d127](https://github.com/linagora/tmail-backend/commit/cf6d127f2cabdaaa38f7246c7b1b0379cb6487f2) where `DELETE /domains/{domain}/team-mailboxes/{mailbox}/extraSenders/{username}` answers 204 for a user of another domain even with cross-domain sharing disabled.
- Why: an admin must be able to clean up senders added while cross-domain sharing was on, after turning it off.
- Scope: desktop and mobile, mail domain page and domain admin pages, team mailbox Extra Senders section.

## 2026-12-09, [UX] Removing a source's last forward from the Mappings page removes its kept copy too

- Decision: on the Mappings page, removing a "Forward" row that is the last real forward of its source (the others being only the source to itself, "Forward (copy kept)") also removes that self forward, after the forward itself, so that the source is back to plain delivery as on the user page (#464). The confirmation then says "This is the last forward of {source}: the copy kept in its mailbox is removed too, and its mail is delivered normally again." The "Delete the N matching mappings" action lists those kept copies among the mappings to delete, counts them in the number to type, and removes each only once every forward it was kept for has been removed; a failed forward keeps its copy. A kept copy without any forward at all is left alone.
- Decided by: chibenwa, [issue #656](https://github.com/linagora/twake-mail-admin/issues/656); removing the copy rather than only warning about it, and the bulk rules, chosen by agent (PR for #656), to be confirmed by chibenwa.
- Why: a self forward left alone keeps a forward mapping the user page does not show ("Forwards: 0" while the server still has one), reachable only from the Mappings page.
- Scope: desktop and mobile, Mappings page.

## 2026-12-09, [UX] A restriction to sending on behalf the server ignored is reported, not announced as added

- Decision: replaces the "Older server" bullet of the 2026-12-08 Delegated Users entry (#890). An empty list still shows the "Can send as <user>" checkbox, but every request restricting a delegated user to sending on behalf (an add with `?sendAs=false`, an "Update" of the add modal, a row's select set to "Send on behalf") is checked by reading `GET /users/{user}/authorizedUsers?details=true` back. When the delegated user is not listed with `sendAs: false` (a server predating the restriction answers 200 and lists a bare address), no "Delegated user added" or "Sending mode updated" toast is shown: a destructive confirmation "Sending on behalf not applied" says "This server cannot restrict sending on behalf: <delegated user> can send as <user>. Remove this delegation?"; Remove deletes the delegation ("Delegated user removed"), Cancel keeps it unrestricted. The list is then refreshed and the add modal closes. A list of bare addresses still hides the badges, the selects and the checkbox.
- Decided by: chibenwa, [issue #908](https://github.com/linagora/twake-mail-admin/issues/908); keeping the checkbox on an empty list and checking afterwards, rather than hiding it, and offering removal through a confirmation, chosen by agent (PR for #908), to be confirmed by chibenwa.
- Why: an empty list cannot tell whether the server supports the restriction, and an older server silently grants "send as"; the operator must never be told a security restriction applied when it did not.
- Scope: desktop and mobile, user page, Delegated Users section (MAIL).

## 2026-12-09, [Product] A mail granted as JSON only offers no download, and the profile editor grants it that way when the download is refused

- Decision: a webadmin-proxy rule may carry `"accept"` (the backend then receives that media type as `Accept`); the console's resolver and its port in the profile editor read it. The Download buttons of mail repositories (basic "(MIME)" and Extended views) and of unsent mails (list and detail) ask for `GET … message/rfc822` and are hidden when the matching rule forces another representation. The Extended view asks for `?additionalFields=messageSize` only when it is granted, otherwise it lists the mails without their size. The profile editor answers *Download a mail* no, with *Mail details* yes, by emitting the detail with `"accept": "application/json"`; for mail repositories it also grants `?additionalFields=messageSize` as JSON and then denies every other `?additionalFields`. `accept` is emitted only when a download is refused, so other profiles still run on a proxy that does not know it.
- Decided by: chibenwa, following webadmin-proxy [PR #81](https://github.com/linagora/webadmin-proxy/pull/81) (issue #80); the size grant ahead of the deny is mirrored in webadmin-proxy's `domain-support.json`.
- Why: `domain-support` now answers a raw-mail request with JSON, so the console offered a download that saved JSON as `.eml`, and its `?additionalFields` deny also refused the size, leaving every Extended row empty. Generated profiles granted the download whatever the answer.
- Scope: desktop and mobile, mail repository pages (basic and Extended) and Unsent Mails pages; profile editor (generation and `--check`). The JSON of an unsent mail carries its body: refusing that download hides the button, it does not withhold the content.

## 2026-12-09, [UX] Booking links name a team calendar after its domain

- Decision: in a user's Booking Links section, the Calendar dropdown and the calendar of each link name a team calendar the user manages "<name> (team calendar of <domain of the user>)", with the Calendars section's "team calendar of" wording, as a delegated personal calendar reads "<name> (<owner>)". Resource calendars keep their bare name: they are never offered in the dropdown.
- Decided by: chibenwa, [issue #899](https://github.com/linagora/twake-mail-admin/issues/899); the label format chosen by agent (PR for #899), to be confirmed by chibenwa.
- Why: a team calendar has no owner e-mail, so it was named like one of the user's own calendars.
- Scope: desktop and mobile, user page Booking Links section.

## 2026-12-09, [UX] The user page Mappings section names the kept copy as the Mappings page does

- Decision: in the Mappings section of a user page, a "Forward" of the user to itself is shown as "Forward (copy kept)" in "Mappings from this user" (the other types are shown by their translated name, as on the Mappings page), and in "Sources pointing to this user" the user listed among its own Forward sources is followed by "(a copy is kept in this mailbox)". The "Remove all Forward sources" confirmation then adds the consequence of the Mappings page: "{user} will no longer receive its own mail: it will only be forwarded." The user is still listed and removed with its other Forward sources.
- Decided by: chibenwa, [issue #903](https://github.com/linagora/twake-mail-admin/issues/903); labelling the entry rather than leaving the user out of its own sources chosen by agent (PR for #903), to be confirmed by chibenwa.
- Why: the user page showed the kept copy as a forward of the user to itself, and removing it silently stopped keeping the copy.
- Scope: desktop and mobile, user page Mappings section.

## 2026-12-09, [UX] "Create contact" refuses an address that is already a contact of the domain

- Decision: in the Domain Contacts "Create contact" modal, an e-mail already in the listed contacts of the domain (case insensitive, surrounding spaces ignored; the list includes the contacts just created or removed from the console) shows "<email> is already a contact of <domain>: use its Edit action to change its names" in red under the field, marks the field invalid, and disables Create. Nothing is sent. Names of an existing contact are changed from its row's Edit action only.
- Decided by: chibenwa, [issue #900](https://github.com/linagora/twake-mail-admin/issues/900); refusing rather than offering an edit from the create modal chosen by agent (PR for #900), to be confirmed by chibenwa.
- Why: `POST /domains/{domain}/contacts` upserts and answers 201 to an existing contact, replacing its first name and erasing an omitted surname, so the console used to report "Contact created" while it overwrote the contact.
- Scope: desktop and mobile, mail domain page, Domain Contacts section (including the contact of a team mailbox). A contact not yet visible in the eventually consistent listing is not detected.

## 2026-12-09, [UX] The user page's quota chip states the limit that binds

- Decision: the "Quota:" chip of the user page summary takes both the size and the message-count limits into account. Its percentage and bar colour come from the max ratio, as the Quota section's "Max". It shows the message figures ("Quota: 4 / 4 messages (100%)") when the count limit is set and is the fuller one, or when only the count is limited; otherwise the size figures. It says "Unlimited" only when neither the size nor the count is limited. A zero limit counts as full as soon as something is used (#724).
- Decided by: chibenwa, [issue #902](https://github.com/linagora/twake-mail-admin/issues/902); the choice of showing the figures of the binding limit, rather than the size figures with a count mention, made by agent (PR for #902), to be confirmed by chibenwa.
- Why: a user who can no longer receive mail because of the message-count limit looked healthy ("(0.0%)", green) or "Unlimited" in the summary, while the Quota section said 100%.
- Scope: desktop and mobile, user page summary strip.

## 2026-12-09, [UX] The other-domain warning of Add delegated user and Add member only follows a well-formed user name

- Decision: in the "Add delegated user" dialog of a user and the "Add member" dialog of a team mailbox, the warning that the typed user belongs to another domain is only shown for a well-formed user name (no space, at most one "@"). An input such as `a@b@c` is only reported "Invalid username", as the team mailbox Extra Senders dialog already does.
- Decided by: chibenwa, [issue #906](https://github.com/linagora/twake-mail-admin/issues/906).
- Why: the warning is about a valid address of another domain; on an input that is not an address it contradicts the "Invalid username" status and resizes the dialog.
- Scope: desktop and mobile, user Delegated Users and team mailbox Members sections.
  
## 2026-12-09, [UX] A dialog whose action removes its opener gives the focus to the opener's neighbour

- Decision: when a controlled dialog (confirmation, form dialog...) closes and the control that opened it is no longer in the page, or is removed within 5 seconds of the close (e.g. once the list is reloaded without the deleted row) while the focus is on the page body, the focus goes to the next control after it within its closest container still shown (the next row's first action), else the previous one (the previous row, the section's "Create calendar" / "Add team calendar" button), else that container's first control. An opener still in the page gets the focus back as before (#210).
- Decided by: chibenwa, [issue #904](https://github.com/linagora/twake-mail-admin/issues/904); next then previous neighbour within the closest container, and the 5 second watch, chosen by agent (PR for #904), to be confirmed by chibenwa.
- Why: deleting a calendar, a team calendar or any row through its confirmation dropped the keyboard focus to the body, so the next Tab started again from the top of the page.
- Scope: desktop and mobile, every dialog using `useReturnFocus` (confirmations and form dialogs).

## 2026-12-11, [UX] The Unsent Mails page purges the mails past their retention

- Decision: the Unsent Mails page lists a "Purge old unsent mails" task (destructive: red badge, red "Delete" confirm button, consequence block) whose dialog offers one optional "Older than" field prefilled with `30d`, the server default, and previews `POST /unsentMails?action=purge[&olderThan=…]`. The field accepts a number with a unit (`ms`, `s`, `m` for minutes, `h`, `d`, `w`, `month`, `y`), a bare number counting days, strictly positive and at most 36500 days; an empty field is left out. A 400 keeps the dialog open with the server message. The request never carries the sender, recipient or limit of the page, and the console never sends `olderThan` on the other unsent mails routes. It is gated on `POST /unsentMails?action=purge` alone, apart from the selective resend and deletion. Once the task ends, the list is reloaded. The `purge-unsent-mails` task reads "Purge old unsent mails" (Calendar task), its details labelled Mails created before (formatted date), Deleted mails and Failed mails. It is not listed in Common Tasks.
- Decided by: chibenwa, [issue #919](https://github.com/linagora/twake-mail-admin/issues/919); placement on the Unsent Mails page only, the dedicated gate, and the Deleted mails / Failed mails labels shared with the deletion task chosen by agent (PR for #919), to be confirmed by chibenwa.
- Why: unsent mails hold meeting details and recipient addresses; the Twake Calendar side service now deletes them past a retention with a dedicated task, which an administrator should be able to start by hand.
- Scope: desktop and mobile, APPLICATION CALENDAR, Unsent Mails page, Tasks list, task dialog and page, profile editor, in every locale.

## 2026-12-11, [UX] Calendar Delete user data suggests the settings, secret links and unsent mails steps and says what they delete

- Decision: the calendar Delete user data dialog suggests, between `BookingLinkDeletionTaskStep` and `OpenPaaSUserDeletionTaskStep`, `UserConfigurationDeletionTaskStep`, `SecretLinkDeletionTaskStep` and `UnsentMailDeletionTaskStep`, each with what it deletes in the UI language; "Resume from step" stays free text, trimmed in the request and the Command preview alike. The confirmation adds that the user's settings (language, timezone, business hours...), the secret links of their private ICS feeds and the unsent mails they sent are deleted, that the user is removed from the recipients of the other unsent mails and that a mail left without any recipient is deleted. Nothing else is refreshed: the Unsent Mails page reads the mails anew each time it is opened and cannot be open beside the user page. The task page still shows the per-step statuses only in the raw JSON. Replaces the step list of the 2026-12-02 decision "Calendar Delete user data suggests the side service steps and refreshes the user page once it ended" and its "confirmation text is unchanged".
- Decided by: chibenwa, [issue #920](https://github.com/linagora/twake-mail-admin/issues/920), following twake-calendar-side-service [d86ad08](https://github.com/linagora/twake-calendar-side-service/commit/d86ad08a8b4a19e3be8371741ee4404a6a69a8b8); wording chosen by agent (PR for #920), to be confirmed by chibenwa.
- Why: the side service now deletes the user's settings, ICS secret links and unsent mails in three new steps usable as `fromStep`, which the console neither offered nor announced.
- Scope: desktop and mobile, APPLICATION CALENDAR, user page, User Tasks Delete user data dialog, in every locale.

## 2026-12-13, [UX] Common Tasks reports the usage of every mailbox to Twake Workplace

- Decision: the mail Common Tasks list a "Report mailbox usage to Twake Workplace" task under consistency repair, right after "Recompute mailbox quota", with the safe badge (it only sends usage reports), the tmail-backend doc link and the command `curl -XPOST /quota/usage?action=report`. Its plain confirmation says to run it once after enabling the mail usage module, then periodically to catch up lost reports, and that deleted team mailboxes are not caught up. A 201 shows the usual task-created toast. A 400 or a 404 keeps the dialog open with "Mail usage reporting is not available on this server…" instead of the server message (new `unavailableStatuses` of a task, 404 by default). It is gated on `POST /quota/usage?action=report` alone, apart from the quota recomputation, and the profile editor grants it in GLOBAL mode only, as it reports the mailboxes of every domain. The `mail-usage-report` task type reads as the task (type picker and sort by type included); its details label `reportedMailboxes` "Mailboxes reported", `failedMailboxes` "Failed mailboxes" and format `timestamp`. A failed task with 0 failed mailboxes adds that RabbitMQ may have been unreachable when the task started.
- Decided by: chibenwa, [issue #932](https://github.com/linagora/twake-mail-admin/issues/932), following tmail-backend [62a2d66](https://github.com/linagora/tmail-backend/commit/62a2d6608888a9a291610ca55fc9fe39bfc84908); placement under consistency repair (Common Tasks has no quota group), the reuse of the "Failed mailboxes" label and the wording chosen by agent (PR for #932), to be confirmed by chibenwa.
- Why: the mail usage module loses the reports sent while a node crashed or RabbitMQ was down; the operator needs to start the catch-up, and to report the existing mailboxes once the module is enabled.
- Scope: desktop and mobile, APPLICATION MAIL, Common Tasks, Tasks list, task dialog and page, profile editor, in every locale.

## 2026-12-13, [UX] Calendar Common Tasks prune the calendar and address book sync change logs

- Decision: the calendar Common Tasks list, under Cleanup, a "Prune calendar and address book sync change logs" task with no parameter, starting `POST /syncChanges?action=prune`. Its description and confirmation say that Sabre deletes, for every calendar and address book, the sync changes older than its retention, that clients whose sync token is older resynchronize in full, and that it is normally run periodically (e.g. by a CronJob). Its risk is "caution" (orange badge, no word to type), as the other cleanups of data past a retention. It is gated on `POST /syncChanges?action=prune` alone; it belongs to the GLOBAL Common Tasks page only, so no DOMAIN profile grants it. A 400 stays in the dialog with the server message. The `prune-sync-changes` task reads "Prune sync change logs" (Calendar task), its details labelled Recorded at (formatted date), Calendar changes deleted and Address book changes deleted; when it failed, the task page and dialog add under the failure date that Sabre failed to prune the changes.
- Decided by: chibenwa, [issue #933](https://github.com/linagora/twake-mail-admin/issues/933), following twake-calendar-side-service [aba1f0c](https://github.com/linagora/twake-calendar-side-service/commit/aba1f0c4dfd206a9357e302654a95bc40f5648c2); the per-type failure note under the failure date and the wording chosen by agent (PR for #933), to be confirmed by chibenwa.
- Why: deployments prune Sabre's sync change logs periodically through the side service; an administrator should still be able to start it by hand and read its outcome.
- Scope: desktop and mobile, APPLICATION CALENDAR, Common Tasks, Tasks list, task dialog and page, profile editor, in every locale.

## 2026-12-14, [UX] Mail Common Tasks report spam and ham to Rspamd

- Decision: the mail Common Tasks list, under Server, "Report spam to Rspamd" (`POST /rspamd?action=reportSpam`, task `FeedSpamToRspamdTask`: the Spam folder of every user) and "Report ham to Rspamd" (`POST /rspamd?action=reportHam`, task `FeedHamToRspamdTask`: every folder but Spam and Trash), routes of the Rspamd extension of James (`third-party/rspamd`). Both dialogs offer the options of the route: speed limit (`messagesPerSecond`, prefilled 10), recent messages only (`period`, a duration), sampling probability (`samplingProbability`), Rspamd verdict (`classifiedAsSpam`, Any / Yes / No) and, under Advanced options, the Rspamd timeout (`rspamdTimeout`); an empty option is left to the server default. Their risk is "caution" (orange badge, no word to type), with a consequence saying Rspamd learns for good and that misfiled messages teach the filter wrong. Each is gated on its own action and granted in GLOBAL mode only, as it reads the mailboxes of every domain. A 404 explains that the server lacks the Rspamd extension. The two task types are named after their button, their counters labelled (spam/ham messages found and reported); `runningOptions` stays in the raw JSON.
- Decided by: Benoit Tellier, request in session; placement under Server (Common Tasks has no anti-spam group, and a new heading was declined for Twake Space), the caution risk and the wording chosen by agent, to be confirmed by Benoit Tellier.
- Why: the routes were in James but not in the console: an operator enabling Rspamd had to train it with curl.
- Scope: desktop and mobile, APPLICATION MAIL, Common Tasks, Tasks list, task dialog and page, profile editor, in every locale.

## 2026-12-14, [UX] Calendar Delete user data suggests the sync change logs step and says the sync change logs are deleted

- Decision: the calendar Delete user data dialog suggests `DavSyncChangeLogDeletionTaskStep` between `DavDomainMemberDeletionTaskStep` and `CalendarSearchDeletionTaskStep`, with what it deletes in the UI language; "Resume from step" stays free text, so an older side service without this step keeps working. The confirmation adds that the sync change logs of the user's calendars and address books are deleted too. The task page still shows the per-step statuses only in the raw JSON, so the step needs no other label. Extends the step list of the 2026-12-11 decision "Calendar Delete user data suggests the settings, secret links and unsent mails steps and says what they delete".
- Decided by: chibenwa, [issue #941](https://github.com/linagora/twake-mail-admin/issues/941), following twake-calendar-side-service [acc06ba](https://github.com/linagora/twake-calendar-side-service/commit/acc06ba3cc8094871bf47b90c948500a4fc40fd7); wording chosen by agent (PR for #941), to be confirmed by chibenwa.
- Why: the side service now deletes, in a new step usable as `fromStep`, the sync change logs Sabre keeps for the user's calendars and address books, which the console neither offered nor announced.
- Scope: desktop and mobile, APPLICATION CALENDAR, user page, User Tasks Delete user data dialog, in every locale.

## 2026-12-15, [Tech] Only a missing route switches the calendar resources to the legacy API; an unknown resource says so

- Decision: the calendar resource calls (list, read, create, update, delete, reposition write rights) try the domain-scoped routes `/domains/{domain}/resources…` until one answers, and fall back to the legacy `/resources…` routes only on a route-missing 404 (WebAdmin's "`<METHOD> <path>` can not be found"). Any other failure (the 404 of an unknown resource or domain, a 400 of a refused payload) is shown as is and teaches nothing: the next call tries the domain-scoped routes again. The version learnt is kept for the page session as before. The resource page answers a 404 with the header kind "Unknown calendar resource" and a notice "No calendar resource with this id exists in `<domain>`." with a link back to its parent (the domain page, or Calendar Resources in DOMAIN mode), instead of the raw error.
- Decided by: chibenwa, [issue #944](https://github.com/linagora/twake-mail-admin/issues/944); detection by the route-missing message (the `isMissingRoute` rule already used for other optional routes) and the wording chosen by agent (PR for #944), to be confirmed by chibenwa.
- Why: any 4xx of the first resource call of the session pinned the legacy API, which the twake-calendar side service does not serve, so opening an unknown resource id broke the domain's Calendar Resources until a reload.
- Scope: desktop and mobile, APPLICATION CALENDAR, domain page Calendar Resources section, resource page, domain admin Calendar Resources page, in every locale.

## 2026-12-15, [UI] The parts of a numbered list row heading are separated by spaces

- Decision: in the numbered list rows (`1/` prefix: team calendars, calendar resources, calendar administrators, domain contacts and aliases, team mailbox members, folders, folder rights and extra senders, resource administrators, user aliases, forwards, identities, mailboxes, team mailboxes, delegation, allowed From, users with a specific quota, mail repository mails), the number, the name and each following part (display name, description, role, badge, members or administrators chip) are separated by a space text node, kept next to the existing Tailwind margins. A row's heading thus reads "1/ qa-team QA Team 2 members", not "1/qa-teamQA Team2 members".
- Decided by: chibenwa, [issue #946](https://github.com/linagora/twake-mail-admin/issues/946); extension to every numbered list row and the plain space (rather than a comma or a visually hidden separator) chosen by agent (PR for #946), to be confirmed by chibenwa.
- Why: margins only space the parts visually: the accessible name, the copied text and `textContent` glued the words together, so screen readers read them as one word.
- Scope: desktop and mobile, both APPLICATION flavours, every list page above.

## 2026-12-15, [UX] A 404 from the domain contacts import is titled from the server message, and the `dab` hint no longer promises its creation

- Decision: in the calendar domain "Domain contacts" section (and the DOMAIN mode page), a 404 from the import into the Shared domain address book (`dab`) is titled "Domain does not exist" (key `errorImportUnknownDomain`) only when the server message says so ("Domain … does not exist"); any other 404, such as "Address book does not exist", keeps "Error importing contacts", the server message as details in both cases. The `dab` hint, in every locale, no longer says a missing book is created by the first import. "Import" stays offered without a `dab`, and the counter is still read again once an import is over. Replaces, for the 404 title and the hint, the 2026-12-08 decision "Contacts can be imported into a domain without a `dab` address book, which the import creates".
- Decided by: chibenwa, [issue #945](https://github.com/linagora/twake-mail-admin/issues/945); dropping the creation sentence rather than conditioning it on the server version chosen by agent (PR for #945), to be confirmed by chibenwa.
- Why: a deployed side service without twake-calendar-side-service 4b69326 answers 404 "Address book does not exist" to the import of a domain with no `dab` and creates nothing; the console titled it "Domain does not exist" on the page of an existing domain and promised a creation that did not happen. The server message tells both cases apart whatever its version.
- Scope: desktop and mobile, domain page and domain admin "Domain contacts" section, in every locale.

## 2026-12-15, [UX] Team mailbox extra senders and folder Extra ACL entries name the address the server refuses as no existing user

- Decision: in a team mailbox's "Add extra sender" modal and a team mailbox folder's "Add ACL entry" modal, a hint under the address field (linked by `aria-describedby`) says it "Must be an existing user, not a member of the team mailbox". A 404 to the PUT whose server message reads "User … does not exist", or a 404 with no message for a user the console's existence check already found missing, shows "<address> is not an existing user: extra senders / extra ACL entries must be existing users." in red (`role="alert"`) in place of the user existence status, without the raw server message; the modal stays open with the typed address, Add is disabled until the address changes, no success toast and no row. Any other 404 (missing team mailbox or folder) still shows the server message. The soft check is unchanged: an unknown user keeps its orange "User not found" status and the "Add it anyway?" confirmation, so older backends that accept such users still can.
- Decided by: chibenwa, [issue #951](https://github.com/linagora/twake-mail-admin/issues/951), following tmail-backend [bed0373](https://github.com/linagora/tmail-backend/commit/bed0373152d22b1b4101474ae26b4ce2c4bb9465); keeping the confirmation rather than blocking Add on the soft check, and no E2E test for the 404 (the E2E backend, tmail-backend `distributed-1.0.22`, still accepts unknown users), chosen by agent (PR for #951), to be confirmed by chibenwa.
- Why: tmail-backend now answers 404 for a user with no account, the same code as a missing team mailbox or folder; only the server message tells them apart, and the operator needs to know which address to fix.
- Scope: desktop and mobile, mail domain page and domain admin pages, team mailbox Extra Senders section and folder Extra ACL section, in every locale.

## 2026-12-16, [UI] The other-domain warnings of the add dialogs keep their room while hidden

- Decision: in the "Add delegated user" dialog of a user, the "Add member" dialog and the "Add extra sender" dialog of a team mailbox, the warning that the typed user belongs to another domain, and in "Add delegated user" the warning that an unknown user cannot be restricted to sending on behalf (when send modes are offered), each have their own room under the one-line status, kept empty while the warning is hidden. The fields and buttons below never move as the typed user changes. The room is held by an invisible, `aria-hidden` copy of the text in an attribute (`ReservedHint`), so the hidden warning is neither read nor found as text. The dialogs are as tall as with the warning shown.
- Decided by: chibenwa, [issue #963](https://github.com/linagora/twake-mail-admin/issues/963); a room of its own for each warning rather than one shared line, and the extension to "Add extra sender", chosen by agent (PR for #963), to be confirmed by chibenwa.
- Why: the warning wraps on two or three lines below the reserved one-line status, so the "Add" button moved 36 to 52 px down and back while the operator was about to click it.
- Scope: desktop and mobile, user Delegated Users section, team mailbox Members and Extra Senders sections.

## 2026-12-16, [UX] A tier retention period that is not a whole number is refused as such

- Decision: in the user "Tier user data" dialog, a retention period whose amount is not a whole number (`1.5`, `-3`) is refused with "Enter a whole number of at least 1 for the retention period." (key `users.tasks.tieringWholeNumber`); "The retention period must be strictly positive: 0 would evict the cached data of the whole account." is kept for a zero amount only. Start task stays refused and nothing is sent, as before.
- Decided by: chibenwa, [issue #961](https://github.com/linagora/twake-mail-admin/issues/961); a wording that does not name the unit (the unit select also offers hours, weeks, months, years) chosen by agent (PR for #961), to be confirmed by chibenwa.
- Why: the "0 would evict…" explanation told the operator that 1.5 must be strictly positive although it is.
- Scope: desktop and mobile, user page Tasks section, in every locale.

## 2026-12-16, [UX] Calendar resources accept only a creator and administrators of the resource's domain

- Decision: in the "New Calendar Resource" modal (Creator and Administrators fields) and the resource page's "Add administrator" modal, an address whose domain part (after the last `@`, case insensitive) is not the resource's domain shows "Only users of <domain> can create or administer its resources" in red in place of the user existence hint; nothing is sent. Such a creator disables Create; such an administrator cannot be added to the list (Add disabled, Enter ignored) and, while typed, blocks Create like an unknown one. Add administrator stays disabled on the resource page. The suggestions under these fields list only users of the resource's domain. A refusal of the side service still keeps the modal open with the typed values and the server message. Existing administrators of another domain are listed as before, without badge. This extends the 2026-11-25 decision "Domain Admins accepts only users of the domain" to calendar resources, with the same domain comparison.
- Decided by: chibenwa, [issue #957](https://github.com/linagora/twake-mail-admin/issues/957), following twake-calendar-side-service #1545 (`ResourceRoutes.usernameInDomain` answers 400 "User must belong to domain: …"); a single message for both fields and no badge on existing administrators chosen by agent (PR for #957), to be confirmed by chibenwa. Team calendar members are left as they are.
- Why: the console let the operator fill a form the side service refuses, said "User exists" for users of another domain, and older side services (before 2.6.0) created the resource without administrator on that refusal, one more on each retry.
- Scope: desktop and mobile, APPLICATION CALENDAR, calendar domain page and domain admin pages, Calendar Resources section and resource page, in every locale.

## 2026-12-16, [UX] Reprocess all mails: the maximum number of mails and the retries to skip are checked on the field

- Decision: in the mail repository "Reprocess all mails" dialog, "Maximum number of mails" (`limit`) must be a whole number from 1 to 2147483647 and "Skip mails retried more than" (`maxRetries`) a whole number from 0 to 2147483647. Any other value (`0` for the limit, `1.5`, `-3`, `abc`) shows "Enter a whole number greater than 0" or "Enter a whole number, 0 or greater" in red under the field (`role="alert"`, `aria-invalid`) and disables Start task; nothing is sent. An empty field is still left out of the request (all mails, no retry limit). Extends the 2026-12-02 decision on task rates to these two parameters, through the new `nonNegativeInteger` check of `TaskParam.validation`.
- Decided by: chibenwa, [issue #962](https://github.com/linagora/twake-mail-admin/issues/962); accepting `maxRetries=0` rather than refusing it like the dead letter redelivery chosen by agent (PR for #962), to be confirmed by chibenwa.
- Why: WebAdmin reads `limit=0` as no limit, so an operator asking for at most 0 mails reprocessed, and by default removed, the whole repository; the other values were only refused by WebAdmin after confirmation. `maxRetries=0` is meaningful on the server: it skips every mail already retried.
- Scope: desktop and mobile, Mail Repositories list, "Reprocess all mails" dialog, in every locale.

## 2026-12-16, [UX] Booking link durations above the server's int limit are refused on the field

- Decision: in the Create and Edit booking link dialogs, the duration must be a whole number of minutes from 1 to 2147483647 (the largest Java int, as WebAdmin reads `durationMinutes`); any other value shows "Enter a whole number of minutes, from 1 to 2147483647." under the field and disables Create / Save, so nothing is sent. No smaller product maximum (a day, a week) is set.
- Decided by: chibenwa, [issue #960](https://github.com/linagora/twake-mail-admin/issues/960); bounding at the int limit rather than a product maximum chosen by agent (PR for #960), to be confirmed by chibenwa.
- Why: larger values were only refused by WebAdmin after Create, with a raw Jackson parser message; the side service sets no upper bound of its own, and choosing one is a product decision.
- Scope: desktop and mobile, user page Booking Links section, create and edit dialogs, in every locale.

## 2026-12-16, [UX] The unsent mail page announces its resend task like every other task

- Decision: "Resend this mail" on the unsent mail page (`/unsent-mails/mail/<id>`) announces the task with the shared task toast: "Resend task submitted", a link "Resend unsent mail — Task <8-char id>" to `/task/<id>`, then the "Task completed" / "Task failed" toast once it ends, as the per-row Resend of the Unsent Mails page does. It extends the entry "The resend of one unsent mail is named apart from the resend of all" (2026-12-02) to this page.
- Decided by: chibenwa, [issue #959](https://github.com/linagora/twake-mail-admin/issues/959).
- Why: the page showed the full task id as plain, untranslated text, without link, and never reported the outcome, so a failed resend went unnoticed.
- Scope: desktop and mobile, APPLICATION CALENDAR, unsent mail page, in every locale.

## 2026-12-16, [UX] In GLOBAL mode an unknown address shows a "Page not found" page

- Decision: in GLOBAL mode, an address no route of the console matches (`/does-not-exist`, `/domains/<domain>` without `domain/`, `/users/<user>` without `user/`, and in the calendar flavour the mail-only pages such as `/mail-repositories` or `/global-quota`) renders, next to the sidebar, a page headed "Page not found" (tab title "Page not found — <app>"), with an amber notice (`role="alert"`) "No page of this console is at <path>." and a "Back to Health Check" link to `/health-check`. No redirect: the operator sees the address they typed was wrong. DOMAIN mode keeps its redirect to its first page.
- Decided by: chibenwa, [issue #958](https://github.com/linagora/twake-mail-admin/issues/958) (offered a not-found state or a redirect); the not-found page rather than the redirect, and the link to Health Check (the home page) rather than to the closest section, chosen by agent (PR for #958), to be confirmed by chibenwa.
- Why: the empty content area, with no error and the bare app tab title, gave the operator no hint that the address was wrong.
- Scope: desktop and mobile, GLOBAL mode of both flavours, in every locale. The calendar test case NAV-02 now expects this page instead of an empty area.

## 2026-12-16, [UX] Deleting a domain counts its team mailboxes

- Decision: in the mail console, the Domains list "Delete domain" check also lists the team mailboxes of the domain (`GET /domains/{domain}/team-mailboxes`, gated by `useIsAllowed`). A domain holding team mailboxes gets the destructive dialog with the typed confirmation, like one holding users or domain aliases. Its consequence lists in one sentence all that the domain still holds ("qa-tm.test still has 1 team mailbox (support@qa-tm.test)."; users, team mailboxes and domain aliases joined as "a, b and c"; at most three team mailbox addresses, then "…"), followed by "The team mailbox stays on the server, but mail to it will no longer be delivered; it comes back as is if the domain is re-created." The console does not delete the team mailboxes. A server without the team mailbox routes (route-missing 404) counts none; any other failure says the console could not check what the domain holds. The plain confirmation of an empty mail domain reads "It holds no user, no team mailbox and no domain alias"; the calendar console keeps its former text (key `deleteConfirmCalendar`). The keys `stillUsers`, `stillAliases` and `stillBoth` are replaced by `still` and the list separators. Without the permission, team mailboxes are not counted, as for domain aliases.
- Decided by: chibenwa, [issue #956](https://github.com/linagora/twake-mail-admin/issues/956); leaving the team mailboxes on the server rather than deleting them with the domain, the list sentence, the "comes back if re-created" wording and the separate calendar text chosen by agent (PR for #956), to be confirmed by chibenwa.
- Why: WebAdmin deletes a domain holding team mailboxes and keeps them under a domain it no longer manages; the console called such a domain empty and deleted it without the typed confirmation.
- Scope: desktop and mobile, APPLICATION MAIL, Domains list deletion dialog (GLOBAL mode), every locale. validation.md gains the MAY row; the profile editor's Delete domain action also covers `GET /domains/{domain}/team-mailboxes`.

## 2026-12-16, [UX] The domain contacts "Clear contacts" and "Copy users" dialogs show a server refusal in the dialog

- Decision: in the calendar domain "Domain contacts" section (and the DOMAIN mode page), when the request of "Clear contacts" (`DELETE …/addressbooks/{id}/contacts`) or "Copy users from another domain" (`POST …?action=copyFrom`) fails, whatever its status, the dialog stays open with the typed values and shows "Error clearing contacts" / "Error copying users" with the server message in a red area above Cancel (`role="alert"`), as the address book Sharing dialog does; no toast. It is cleared on the next submit and when the dialog closes. The status-based texts (`error400`, `error404`, `error500`, `errorUnknown` of `clear` and `copy`) are dropped from every locale.
- Decided by: chibenwa, [issue #955](https://github.com/linagora/twake-mail-admin/issues/955); the server message in place of the status-based text (rather than alongside it), and the shared `DialogErrorAlert` also used by the Sharing dialog, chosen by agent (PR for #955), to be confirmed by chibenwa.
- Why: a 404 was reported by a toast reading "The domain or the address book does not exist.", which went away by itself and did not say which one was missing; only the server message ("Address book does not exist") tells them apart, and the dialog stayed open with no error.
- Scope: desktop and mobile, domain page and domain admin "Domain contacts" section, both rows (`dab` and domain members), in every locale.

## 2026-12-16, [UX] The Add team mailbox dialog refuses names tmail-backend would refuse, and counts up to 190 characters

- Decision: in the "Add team mailbox" dialog of a mail domain, the name (trimmed) is checked while typed: only `[#a-zA-Z0-9-_]` characters, no leading `#`, at most 190 characters, not `.` nor `..`. An invalid name is reported under the field in red (`role="alert"`, `aria-invalid`, linked by `aria-describedby`), one problem at a time, and disables Add (Enter included). A hint under the field gives the allowed characters and the 190 limit, explaining that the default folders (`<name>.Templates`, …) must fit into the 200 characters of mailbox names, next to an always visible `n / 190` counter, red when over. The input has no `maxLength`: a longer pasted name is kept and reported instead of silently cut. A server refusal (the new 400, or the 500 of older backends) is still shown in the dialog with the server message, the typed name kept. The `dotName` key moves under `nameProblem`.
- Decided by: chibenwa, [issue #979](https://github.com/linagora/twake-mail-admin/issues/979), following tmail-backend [76b0a4a](https://github.com/linagora/tmail-backend/commit/76b0a4a8d6a0b688bd1e748816e1ee4f8b4b4be2); the counter always shown rather than near the limit only, and the inline error rather than `maxLength`, chosen by agent (PR for #979), to be confirmed by chibenwa.
- Why: tmail-backend now refuses names longer than 190 characters with a 400 (those of 191 to 255 characters used to fail with a 500); the operator learns why before sending.
- Scope: desktop and mobile, APPLICATION MAIL, mail domain page and domain admin pages, Team mailboxes section, every locale. No permission change.

## 2026-12-16, [Infra] The calendar e2e stack follows twake-calendar-side-service 2.6.2.1: legacy resources are made in MongoDB, the dab exists once imported into

- Decision: with `linagora/twake-calendar-side-service:2.6.2.1` and `linagora/esn-sabre:2.6.4`, RES-07 creates valid resources through WebAdmin, then removes the name of one and sets the icon `not-an-icon` on the other in MongoDB (`mongosh` in the `mongo` service, `e2e/.../calendar/resources/StoredResources.java`), as resources stored before WebAdmin validated them. DCON-02 expects the import into the missing `dab` to complete (the side service creates it) and the export to hold the imported contact; DCON-04 seeds the `dab` with a WebAdmin import, then expects the clear task to complete; X-01 shows the import "Task created" toast behind the copy dialog. No change to the console.
- Decided by: Arsnael, [CI report on PR #978](https://github.com/linagora/twake-mail-admin/pull/978); seeding through MongoDB rather than dropping the nameless and unknown-icon cases, and seeding the `dab` through WebAdmin so the tests do not depend on their order, chosen by agent (PR #978), to be confirmed by chibenwa.
- Why: twake-calendar-side-service #1191 refuses a blank resource name or an unknown icon (400 "Field 'name' is required"), and #1717 creates the `dab` on import, so the 404 "Address book does not exist" the tests expected no longer happens.
- Scope: e2e tests of the calendar stack only.

## 2026-12-17, [Infra] The mail e2e stack follows tmail-backend 1.0.24.1: dead letters come from an OpenSearch ingest pipeline, Fix mailbox inconsistencies is a known bug

- Decision: with `linagora/tmail-backend:distributed-1.0.24.1`, EDL-01..03 seed their event dead letters by making OpenSearch refuse the quota ratio documents of the `edl-` domains: an ingest pipeline with a `fail` processor conditioned on the `domain` field is set as `index.default_pipeline` of `quota_ratio_write_alias` (curl from the `tmail-backend` container, `OpsBackend.failQuotaIndexingOf`); the users of such a domain receiving mails is then enough, no 0 size quota nor INBOX clearing. In CT-02, "Fix mailbox inconsistencies" moves to its own `known-bug` test, `CommonTasksTest.fixMailboxInconsistencies`, asserting the task starts and completes. No change to the console.
- Decided by: Arsnael, [CI report on PR #982](https://github.com/linagora/twake-mail-admin/pull/982); the ingest pipeline rather than another listener (the vault deletion listener does not fail deterministically), and a `known-bug` test rather than dropping the case, chosen by agent (PR #982), to be confirmed by chibenwa.
- Why: James [d0a693d](https://github.com/apache/james-project/commit/d0a693d6e1) gives a 0 limit a ratio of 0 or 1 instead of NaN, so the quota search listener no longer fails on it; and the fixed CORS `Access-Control-Allow-Headers` of WebAdmin in 1.0.24.1 omits `I-KNOW-WHAT-I-M-DOING`, so the browser does not send the SolveInconsistencies request ([linagora/james-project#5862](https://github.com/linagora/james-project/issues/5862), fixed in James, not in 1.0.24.1). Removing the tag once tmail-backend ships that fix.
- Scope: e2e tests of the mail stack only.

## 2026-12-17, [UX] Team address books are managed from the calendar domain page

- Decision: the calendar domain page gets a "Team Address Books" section, after Domain contacts, counted in the page summary. Each book shows its name, a "Team" badge, its visibility (Public / Private, read from the `{DAV:}authenticated` entry of its ACL), its description, its contact count and a members chip (the user principals of its ACL, named by e-mail through the registered users). Create and Edit are form dialogs with a required, non-blank name and an optional description: Create never sends an `id`, is disabled while its request runs and is never retried; Edit sends only the changed fields and is disabled while nothing changed. Delete confirms that the contacts and every delegated or subscribed copy are deleted too. Export downloads `<domain>-<name>.vcf`; Import refuses a file without a vCard before sending, its tooltip says a contact with an existing UID is overwritten, and it announces the `domain-addressbook-import` task. The visibility dialog preselects the current visibility, says that only authenticated users of the domain read a public book, and that unpublishing removes subscriptions and keeps members. The Members dialog is the address book Sharing dialog (Read 2, Read/write 3, Administration 5, removal 4), suggesting only users of the domain, refusing a user of another domain on the field, and keeping a server refusal in the dialog. A `domain-addressbook-import` whose `addressBookId` is neither `dab` nor `domain-members` reads "<domain> · team address book <name>" in the Tasks list, the task page and the toasts.
- Decided by: chibenwa, [issue #983](https://github.com/linagora/twake-mail-admin/issues/983), following twake-calendar-side-service [3742eb7](https://github.com/linagora/twake-calendar-side-service/commit/3742eb7b68054a300d6b1866f458c69861e62fd0); the visibility read from the ACL rather than an unselected toggle as for team calendars, the eye icon of the user address books, and the team book told apart by its `addressBookId` chosen by agent (PR for #983), to be confirmed by chibenwa.
- Why: the side service now manages team address books per domain; their listing carries the Sabre representation, ACL included, so the console can show their visibility and members without another request, and the import task has no field of its own telling a team book from the domain address book.
- Scope: desktop and mobile, APPLICATION CALENDAR, calendar domain page, Tasks list, task page and task toasts, every locale. New permissions: the `/domains/{domain}/team-addressbooks` routes in `validation.md` and the profile editor (section `team-address-books`); DOMAIN profiles get them pinned to their own domain.

## 2026-12-19, [Security] Generated profiles refuse the mailbox triage and the domain shared data writes their baseline grants

- Decision: the vendored `linagora-mail-support-profile.json` is webadmin-proxy `master`'s copy again (`POST`/`PATCH /users/{user}/mailboxes/*` and `DELETE /messages` denied). In the profile editor, refusing "Empty a mailbox" (`users.mailboxes.clear`) also denies `POST /users/{username}/mailboxes/{mailboxName}/messages` (`?action=triage`) when the reused baseline grants it, in GLOBAL and DOMAIN modes; granting it adds no triage rule, the baseline alone decides. Every generated DOMAIN profile reusing a baseline also denies, right before its `include` (`DOMAIN_FALLBACK_DENIED`), writing `/domains/{domain}/signature-templates` (`PUT`, `PATCH`, `DELETE`) and `/domains/{domain}/contacts(/*)` (`POST`, `PUT`, `PATCH`, `DELETE`). Reading them stays allowed, and "Apply the signature templates" still follows its answer. This extends the 2026-11-26 decision "A generated DOMAIN profile carries the vendored-only security rules itself".
- Decided by: Benoit Tellier, request in session to follow webadmin-proxy [PR #86](https://github.com/linagora/webadmin-proxy/pull/86) (issue #85) and [PR #87](https://github.com/linagora/webadmin-proxy/pull/87) (issue #84); tying the triage to "Empty a mailbox" and refusing the domain shared data writes to every DOMAIN profile, full administrators included, chosen by agent, to be confirmed by Benoit Tellier.
- Why: the triage moves a user's messages into any folder that user may write, so a support agent sharing a folder could read their mail. DOMAIN mode has no page for the signature templates nor the contacts, so the interview never asks about them and the baseline's `/domains/{domain}/*` granted their writes whatever the answers.
- Scope: profile editor, generated profiles reusing a mail baseline, which must be regenerated. No UI change.

## 2026-12-23, [Security] A generated profile never leaves a refused call to a deny of its baseline

- Decision: over a baseline, GLOBAL and DOMAIN alike, the profile editor denies the triage of a refused "Empty a mailbox" as soon as a grant of the baseline covers it, even when the vendored baseline also denies it. The same goes for every other refused call, such as `DELETE /messages?user=…` of "Clean up old messages of a mailbox". This extends the 2026-11-26 decision on the denies a DOMAIN profile carries itself, and replaces "when the reused baseline grants it" of the 2026-12-19 decision on the mailbox triage.
- Decided by: Benoit Tellier, request in session to fix the findings of the 2026-12-23 security review; ignoring every deny of the baseline, rather than listing the rules each webadmin-proxy release lacks, chosen by agent, to be confirmed by Benoit Tellier.
- Why: the proxy expands the `include` to its own copy, and webadmin-proxy 1.2.1, the latest release, lacks the triage and `DELETE /messages` denies of the vendored support profile. The generated profile relied on them and let both calls through.
- Scope: profile editor, generated profiles reusing a baseline, which must be regenerated. No UI change.

## 2026-12-23, [Security] The denies of a generated profile span the mailbox names holding a slash

- Decision: over a baseline, the denies a generated profile carries write `*` in place of `{mailboxName}`, e.g. `DELETE /users/%@{domain}/mailboxes/*`. A granted call such a deny would also cover goes ahead of it, spelled with `*` too: with "Delete a mailbox" refused, `DELETE …/mailboxes/*/messages` of "Empty a mailbox" is granted first. Grants no deny covers keep the variable, and so do profiles without a baseline, which let nothing else through. The inventory and the console keep the variable names.
- Decided by: Benoit Tellier, request in session to fix the findings of the 2026-12-23 security review; widening at emission rather than in the inventory chosen by agent, to be confirmed by Benoit Tellier.
- Why: a mailbox name may hold a `/`, sent as `%2F`. webadmin-proxy 1.2.1, the latest release, decodes the whole path before matching, so `{mailboxName}` does not match `Work/2025`: the refusal was skipped and the baseline's `/users/%@{domain}/*` let the call through. webadmin-proxy `master` matches segment by segment ([PR #61](https://github.com/linagora/webadmin-proxy/pull/61)), where both spellings are equivalent.
- Scope: profile editor, generated profiles reusing a mail baseline, which must be regenerated. No UI change.

## 2026-12-23, [Security] The denies of a generated profile span the mail repository paths, and every value that may hold a slash

- Decision: the rule of the previous entry on `{mailboxName}` also applies to `{encodedPath}` (mail repositories), `{folderName}` (team mailbox folders), `{mappingSource}` and `{regex}` (regex mappings) and the addresses the caller chooses (`{destination}`, `{source}`, `{alias}`, `{aliasSource}`, `{targetAddress}`, `{memberAddress}`, `{delegated}`, `{authorizedUser}`: forwards, aliases, mappings, groups, delegations): `MULTI_SEGMENT_VARS` in `profile-editor/twake_profile_editor/generator.py`. A new path variable whose value may hold a `/` is added there.
- Decided by: Benoit Tellier, request in session to fix the findings of the 2026-12-23 security review; adding the addresses, which the finding does not name, chosen by agent, to be confirmed by Benoit Tellier.
- Why: every repository path James lists holds slashes (`var%2Fmail%2Ferror`), so on webadmin-proxy 1.2.1 no refusal on a mail repository ever applied over a baseline granting `/mailRepositories/*`.
- Limits on webadmin-proxy 1.2.1, which cannot tell an encoded slash from a real one: with "Delete a mailbox" refused and "Empty a mailbox" granted, a mailbox whose name ends in `/messages` can still be deleted. Refusing "Download a mail" while granting "Mail details" also needs the `accept` field, which 1.2.1 does not know: the raw mail stays readable through the `Accept` header. It takes a webadmin-proxy built from `master` (or its next release), or refusing "Mail details".
- Scope: profile editor, generated profiles reusing a mail baseline, which must be regenerated. No UI change.

## 2026-12-23, [Security] Refusing "Delete every mailbox" refuses the mailboxes restore

- Decision: the vendored `linagora-mail-support-profile.json` follows webadmin-proxy's and denies `POST /users/{user}/mailboxes?task=restore`. In the profile editor, refusing "Delete every mailbox" (`users.mailboxes.delete-all`) also denies that call, with or without a baseline; granting it adds no restore rule. The other tasks of the route, and the Reindex, Subscribe all and Recompute buttons gated on the route without its query, are unchanged.
- Decided by: Benoit Tellier, request in session to fix the findings of the 2026-12-23 security review; a deny of `restore` alone rather than an allow-list of tasks, which would hide those buttons, and tying it to "Delete every mailbox", chosen by agent, to be confirmed by Benoit Tellier.
- Why: `?task=restore&force=true` deletes every mailbox of the user before reading the archive.
- Scope: profile editor and vendored profile; generated mail profiles must be regenerated. No UI change.

## 2026-12-23, [Security] The admin profile refuses the mailboxes restore too

- Decision: the vendored `linagora-mail-admin-profile.json` follows webadmin-proxy's and denies `POST /users/{user}/mailboxes?task=restore`, as the support profile does since the previous entry, which this one extends.
- Decided by: Benoit Tellier, in session, on [webadmin-proxy PR #89](https://github.com/linagora/webadmin-proxy/pull/89).
- Why: the profile grants no `DELETE` on a user's mailboxes, and a forced restore deletes them all.
- Scope: vendored profile. No UI change.

## 2026-12-23, [UX] A team mailbox is renamed from its row and its page, and can keep its old address as an alias

- Decision: every row of a mail domain's Team Mailboxes list (domain page and domain admin page) gets a "Rename" button named after its address ("Rename team mailbox sales@example.com"), and the team mailbox page a "Rename" action next to Expand all / Collapse all. Both open the same dialog: a "New name" field (local part, `@domain` shown as a fixed suffix) checked as in the "Add team mailbox" dialog (allowed characters, no leading `#`, 190 characters, counter), refusing the current name and, on the list, the name of another listed team mailbox; a live preview of the new address; and the consequences: the old address stops receiving mail (shown only while no alias will keep it), the vault's deleted messages stay under the old address, the rename is not atomic. A "Keep receiving mail sent to the old address" checkbox, ticked by default, adds the alias old → new (`PUT /address/aliases/{new}/sources/{old}`) after a successful rename; a failed alias gets its own toast, the rename still announced. On `204` a toast names both addresses; the list is fetched again and the Domain contacts section moves the contact from the old address to the new one; the team mailbox page replaces its URL with the new name's, so its sections, quota included, read the renamed team mailbox. `400`, `404`, `409` and `500` keep the dialog open with the typed name, a sentence on what the code means and the server message; `404` and `500` also fetch the list again. A `404` whose message names the route itself ("POST … can not be found") comes from a tmail-backend without the rename: it reads "This server does not support renaming team mailboxes" and does not fetch the list again. A `500` reads "the rename failed and may have been partially applied … check the state of both addresses", and the console does not move to the new name nor offer a quota recomputation.
- Decided by: chibenwa, [issue #999](https://github.com/linagora/twake-mail-admin/issues/999), following tmail-backend [03830db](https://github.com/linagora/tmail-backend/commit/03830db12976b7f3d2142bd725ad5b39e0b8c068). Keeping the dialog open on a `500` instead of moving to the new name and offering the quota recomputation, as the issue suggests, chosen by agent (PR for #999), to be confirmed by chibenwa. Hiding the "stops receiving mail" consequence while the alias is ticked, and the "not supported" reading of a missing route: Arsnael, [PR #1005 review](https://github.com/linagora/twake-mail-admin/pull/1005#pullrequestreview-6489734009).
- Why: deleting and creating the team mailbox again loses its messages and settings. The current tmail-backend documentation no longer says a `500` means the folders moved: the rename "may have been partially applied", and a failed quota recomputation no longer fails it, so the console cannot tell which name holds the team mailbox, and the console has no team mailbox quota recomputation action to link to.
- Scope: desktop and mobile, APPLICATION MAIL, mail domain page, domain admin Team mailboxes page, team mailbox page, every locale. New permission: `POST /domains/{domain}/team-mailboxes/{name}/rename/{newName}` gates the action (`domains.team-mailboxes.rename` in the profile editor); the alias checkbox is shown only when `PUT /address/aliases/{username}/sources/{alias}` is allowed (`domains.team-mailboxes.rename-keep-old-address`, the call of "Add an alias"). DOMAIN profiles need no new rule: the mail baseline's `/domains/{domain}/*` already scopes the rename to the administered domain, and the alias joins two addresses of that domain.

## 2026-12-23, [Tech] TypeScript 7 type-checks, side by side with the TypeScript 6.0 API for ESLint

- Decision: `tsc` (build, `tsc -b`) is TypeScript 7 through the alias `"@typescript/native": "npm:typescript@~7.1.2"`, and `typescript` is aliased to `@typescript/typescript6` (6.0 API) for typescript-eslint, as documented in the TypeScript 7.0 announcement. `baseUrl` is removed from `tsconfig.json` and `tsconfig.app.json` (the `paths` are already relative), and `tsconfig.app.json` sets `"types": ["node"]`. No `--force`, `--legacy-peer-deps` nor override of the typescript-eslint peer range.
- Decided by: Arsnael, request in session on [Dependabot PR #997](https://github.com/linagora/twake-mail-admin/pull/997).
- Why: no typescript-eslint release (8.77.0 and canary included) accepts TypeScript 7, which no longer exports the JS compiler API it uses; TypeScript 7 refuses `baseUrl` (TS5102) and defaults `types` to `[]`, which hid the Node types the tests use (TS2591). The two aliases go once typescript-eslint supports TypeScript 7.
- Scope: build and lint tooling only (`package.json`, `package-lock.json`, tsconfig files). No UI change.

## 2026-12-24, [Security] A refused user mailbox cleanup is denied on the user alone

- Decision: when "Clean up old messages of a mailbox" (`users.cleanup-mailbox`) is refused, the profile editor also denies `DELETE /messages?user={username}` (`?user=%@{domain}` in DOMAIN mode) as soon as the grants or the reused baseline let it through, whatever the other parameters (`mailbox`, `olderThan`, `byExpiresHeader`, `useSavedDate`). The console's own spelling and its Trash / Spam gates are still denied as before, and granting the action changes nothing. The GLOBAL "Clean up old messages" (`/messages?mailbox=…`, without `user`) is not affected. This extends the 2026-12-23 decision "A generated profile never leaves a refused call to a deny of its baseline".
- Decided by: chibenwa, [issue #1007](https://github.com/linagora/twake-mail-admin/issues/1007).
- Why: webadmin-proxy requires every query parameter a rule lists, while James requires none of `mailbox` (INBOX by default), `olderThan` (or `byExpiresHeader`) and `useSavedDate`. A deny spelled like the console's call let `DELETE /messages?user=bob@a.org&olderThan=1d` reach the baseline's grant of `/messages?user=%@{domain}` and expunge the user's messages.
- Scope: profile editor, generated profiles reusing a mail baseline, which must be regenerated. No UI change.

## 2026-12-25, [Security] A refused mapping sources call is denied over a mail baseline, in GLOBAL mode too

- Decision: over a mail baseline (`functional-admin-mail-baseline.json`, or `linagora-mail-support-profile.json` which includes it), a GLOBAL profile refusing "Delete mapping sources" (`users.mappings.delete-sources`) or the user's mappings section denies `/mappings/sources/{username}` itself. To decide which refused calls to deny, the profile editor adds to the baseline's grants the ones webadmin-proxy's copy holds and the vendored one does not (`UPSTREAM_ONLY_MAIL_GRANTS` in `generator.py`, today `/mappings/sources/%@{domain}`). This extends the 2026-12-23 decision "A generated profile never leaves a refused call to a deny of its baseline". DOMAIN profiles are not changed: they already deny the route first (`DOMAIN_ALWAYS_DENIED`).
- Decided by: chibenwa, [issue #1015](https://github.com/linagora/twake-mail-admin/issues/1015) and its duplicate [issue #1013](https://github.com/linagora/twake-mail-admin/issues/1013).
- Why: the vendored mail baseline replaces upstream's `/mappings/sources/%@{domain}` grant by a deny (#770). Ignoring that deny left the generator seeing no grant for the call, so it emitted no deny. But the proxy expands the `include` to its own copy, which grants the route, and `{domain}` is unrestricted in GLOBAL mode, so the refused call went through.
- Scope: profile editor, GLOBAL profiles reusing a mail baseline, which must be regenerated. No UI change.

## 2026-12-25, [UX] Team calendar members accept only users of the team calendar's domain

- Decision: in the team calendar Members dialog, an address whose domain part (after the last `@`, case insensitive) is not the team calendar's domain shows "Only users of <domain> can be members" in red in place of the user existence hint ("User exists" is no longer shown for it). It cannot be added (Add disabled, Enter ignored), and while typed it blocks Apply like an unknown address; it is never sent. An ill-formed address still reads "Invalid username". The suggestions under the field list only users of the domain, and its placeholder reads `user@<domain>`. Existing members are listed as before. This replaces "Team calendar members are left as they are" of the 2026-12-16 decision on calendar resources, and aligns the dialog with the team address book Members dialog of 2026-12-17.
- Decided by: chibenwa, [issue #1014](https://github.com/linagora/twake-mail-admin/issues/1014); the same wording as team address books chosen by agent (PR for #1014), to be confirmed by chibenwa.
- Why: the side service refuses such a member with 400 "Member must belong to domain", which made the whole staged batch fail with a generic "Error updating members" toast, while the dialog had said "User exists".
- Scope: desktop and mobile, APPLICATION CALENDAR, calendar domain page and domain admin pages, Team Calendars section, in every locale.

## 2026-12-26, [UX] The team mailbox "Add member" dialog names the address the server refuses as no existing user

- Decision: in a team mailbox's "Add member" dialog, a hint under the user field (linked by `aria-describedby`, with the other-domain warning when shown) says "Only an existing user can be added as a member." A 404 to `PUT /domains/{domain}/team-mailboxes/{name}/members/{user}` whose server message reads "User … does not exist", or a 404 with no message for a user the console's existence check already found missing, shows "<address> is not an existing user: members must be existing users." in red (`role="alert"`) in place of the user status, without the raw server message. The dialog stays open with the typed address and role, Add is disabled until the address changes (no second PUT), and there is no success toast and no new row. Any other 404 (missing domain or team mailbox) still shows the server message. The other-domain warning and 400 (#549), the existing-member case (#749) and the role selection (#868) are unchanged. As for extra senders (#951), the soft check is kept: an unknown user keeps its orange "User not found" status and the "Add it anyway?" confirmation, and the PUT is not blocked before it is sent.
- Decided by: chibenwa, [issue #1023](https://github.com/linagora/twake-mail-admin/issues/1023), following tmail-backend [6e93c48](https://github.com/linagora/tmail-backend/commit/6e93c48ee9407aa37cc6712ade593fdf8d833ab7); keeping the confirmation rather than disabling Add on the existence check, and no E2E test for the 404, chosen by agent (PR for #1023), to be confirmed by chibenwa.
- Why: tmail-backend now answers 404 for a user with no account, the same code as a missing team mailbox; only the server message tells them apart. Add is not disabled up front because the E2E backend (tmail-backend `distributed-1.0.24.1`) and other deployed versions still accept unknown users, and the console's existence check also reads "not found" when `HEAD /users/{user}` fails for another reason (e.g. refused by the proxy).
- Scope: desktop and mobile, mail domain page and domain admin pages, team mailbox Members section, in every locale.

## 2026-12-26, [UX] Mail Delete user data and Rename user suggest their steps and say what happens to the Sieve scripts

- Decision: in the mail Delete user data and Rename user dialogs, "Resume from step" stays free text and suggests the steps documented by James and TMail, each with what it deletes or migrates in the UI language, `SieveUserDeletionTaskStep` (after `VacationUserDeletionTaskStep`) and `SieveUsernameChangeTaskStep` (after `QuotaUsernameChangeTaskStep`) included; any other typed step, from an older or newer backend, is sent as-is. The deletion confirmation adds that the user's Sieve (mail filtering) scripts and Sieve quota are deleted. The Rename user dialog, whose target always exists, adds that the Sieve scripts, the active script and the Sieve quota move to the existing account, that a script whose name it already uses gets a numeric suffix (e.g. `script-1`), and that the old user's active script and Sieve quota, if any, replace its own. The Tasks list and the task page still show the per-step statuses only in the raw JSON, as for the calendar deletion steps, so the steps get no other label there.
- Decided by: chibenwa, [issue #1024](https://github.com/linagora/twake-mail-admin/issues/1024), following james-project [5869d15](https://github.com/apache/james-project/commit/5869d15350730db957802c456949882c0641e459). Suggesting the whole James and TMail step lists rather than the Sieve steps alone, and keeping per-step labels out of the task page, chosen by agent (PR for #1024), to be confirmed by chibenwa.
- Why: James now deletes and migrates the Sieve scripts and Sieve quota in two new steps usable as `fromStep`, which the console neither offered nor announced; until then a deletion left the scripts behind and a rename did not carry them over.
- Scope: desktop and mobile, APPLICATION MAIL, user page, User Tasks Delete user data and Rename user dialogs, in every locale.

## 2026-12-26, [Security] Refusing "Add an alias" also refuses keeping a renamed team mailbox's old address

- Decision: in the profile editor, a node may name, in `requires`, the questions whose calls it grants. The generator then refuses it, with a correction naming the missing question, whenever one of them is refused, its page or tab included. "Keep receiving the mail of a renamed team mailbox's old address" (`domains.team-mailboxes.rename-keep-old-address`) requires "Add an alias" (`users.aliases.add`), and its label now says so. Before, answering yes to it granted `PUT /address/aliases/{username}/sources/{alias}` on every user and undid a refused "Add an alias" without warning, so the Add alias button came back on every user page and, over the GLOBAL support baseline, the alias was granted across domains. The rename dialog still shows its checkbox only when that call is allowed.
- Decided by: chibenwa, [issue #1029](https://github.com/linagora/twake-mail-admin/issues/1029).
- Why: both questions grant the very same call, and the generator lets a grant win over a refusal of the same spelling with no warning. Making the dependency explicit keeps the author's refusal and tells them why the other answer was overruled.
- Scope: profile editor only (inventory, model, generator). No UI change. The wider check the issue suggests, a warning for every identical call listed by a refused and a granted question of different branches, is not part of this change.

## 2026-12-26, [Security] A calendar DOMAIN profile only lists the legacy calendar resources

- Decision: the vendored `functional-admin-calendar-baseline.json` binds `/resources?domain={domain}` to `GET`, and every generated DOMAIN profile reusing a calendar baseline denies `POST`, `PUT`, `PATCH` and `DELETE /resources`, whatever the query, right after the `DOMAIN_FALLBACK_DENIED` rules and before its `include` (`DOMAIN_CALENDAR_FALLBACK_DENIED` in `profile-editor/twake_profile_editor/generator.py`). Listing the legacy resources of the caller's domain stays allowed; creating a resource or starting `repositionWriteRights` through the legacy routes is refused to a domain administrator. Mail DOMAIN profiles and GLOBAL profiles are unchanged. The upstream `/resources/{domain}` and `/resources/{domain}/*` rules are left as they are. This extends the 2026-11-26 decision "A generated DOMAIN profile carries the vendored-only security rules itself".
- Decided by: chibenwa, [issue #1028](https://github.com/linagora/twake-mail-admin/issues/1028); denying over calendar baselines only, and leaving `/resources/{domain}(/*)` to upstream, chosen by agent (PR for #1028), to be confirmed by chibenwa.
- Why: webadmin-proxy's calendar baseline grants every verb on `/resources?domain={domain}` and ignores the parameters a rule does not list, while a legacy calendar side service takes the domain of a `POST` from its body (or none, for `task=repositionWriteRights`): a domain administrator could create resources in another tenant or start a platform-wide task. The current side service no longer serves these routes (2026-12-15), so only older deployments are exposed.
- Scope: profile editor, generated DOMAIN profiles reusing the calendar baseline; they must be regenerated. The `GET` binding is still due in webadmin-proxy's own baseline.

## 2026-12-26, [Infra] The console image re-applies the Alpine updates whenever Alpine publishes one, even on a cached build

- Decision: the serve stage of the `Dockerfile` keys its `apk upgrade` layer on the Alpine package index. A `scratch` stage `ADD`s `https://dl-cdn.alpinelinux.org/alpine/latest-stable/main/x86_64/APKINDEX.tar.gz`, and the `apk upgrade` `RUN` bind-mounts it (`RUN --mount=type=bind,from=alpine-index`), so the index never ships in the image. A build that keeps its cache re-runs `apk upgrade` as soon as Alpine publishes a package update, and reuses the layer otherwise. This complements the 2026-12-03 decision (#863): the Jenkins delivery keeps `docker build --pull --no-cache`, and `--pull` is still needed to refresh `nginx:alpine` itself.
- Decided by: chibenwa, [issue #1030](https://github.com/linagora/twake-mail-admin/issues/1030); the index as cache key (`latest-stable`, `main`, `x86_64`, which nginx:alpine follows) rather than a version check or a build argument, chosen by agent (PR for #1030), to be confirmed by chibenwa.
- Why: a scan of an image built from the Dockerfile (Alpine 3.24.4) still found busybox, busybox-binsh and ssl_client below 1.37.0-r35 (CVE-2026-124747, CVE-2026-38754 HIGH), as a build that reuses its cache keeps the `apk upgrade` layer of the day it was first built. Alpine 3.24 now serves 1.37.0-r35: a build of this Dockerfile installs busybox, busybox-binsh and ssl_client 1.37.0-r35 and leaves no pending `apk` upgrade.
- Scope: every build of the console image (published, e2e, QA, local, scanners). Needs BuildKit (the Docker default). No UI change.

## 2026-12-26, [Security] A refusal another answer overrides is reported

- Decision: when a call of a refused node of the profile editor is granted by another node answered yes (the grant wins, the granted control would not work otherwise), the generator now prints a warning naming the call and both nodes (`warn.refusal-overridden`) rather than leaving the refusal silently void. A call refused in one representation only, such as the mail download beside the mail detail, is not reported. "Keep receiving the mail of a renamed team mailbox's old address" stays as the entry above sets it (it requires "Add an alias"): refusing "Add an alias", or the whole Aliases tab, refuses the alias write in GLOBAL and DOMAIN mode, with or without a reused baseline. This is the wider check the entry above left out.
- Decided by: chibenwa, [issue #1027](https://github.com/linagora/twake-mail-admin/issues/1027); a warning rather than refusing the shared call, chosen by agent (PR for #1027), to be confirmed by chibenwa. Removing the question, first proposed in this PR, was dropped for the `requires` approach of #1029 merged meanwhile.
- Why: several questions grant the same `(verb, pattern)` from different branches of the tree, and the author refusing one of them was not told that another answer granted it back.
- Scope: profile editor only (generator, i18n). No UI change.

## 2026-12-27, [Security] A generated DOMAIN profile refuses the account, domain and quota writes itself

- Decision: `DOMAIN_FALLBACK_DENIED` in `profile-editor/twake_profile_editor/generator.py` also denies `POST /domains/{domain}?action=deleteData`, `PUT` and `DELETE /domains/{domain}`, `PUT` and `DELETE /users/{user}`, `PUT /quota/users/{user}` and `PUT /quota/domains/{domain}`, over every baseline, and over the calendar one the writes on the team calendars and team address books and `DELETE /addressbook/domain-members/{domain}`, which DOMAIN mode has no page for; an answer granting one of them still comes first. In both modes, refusing "Update the quota" denies the `PUT` setting both limits at once, refusing "Delete all data of a user" denies `PUT` and `DELETE /users/{user}` (account creation, password reset, removal), refusing "Remove a delegated user" denies removing them all, and refusing "Restore deleted messages" denies removing one from the vault. A DOMAIN profile granting nothing over a baseline is a single deny of every call, without `include`. This extends the 2026-11-26 decision "A generated DOMAIN profile carries the vendored-only security rules itself".
- Decided by: agent, from the security review of 2026-12-27, to be confirmed by chibenwa.
- Why: webadmin-proxy 1.2.1 ships baselines without these denies, and no DOMAIN question covers these calls, so a read-only domain administrator kept them. An `include` alone, with no grant, came without the restriction pinning it to the domain.
- Scope: profile editor, generated DOMAIN profiles reusing a baseline (and GLOBAL ones refusing one of these questions); they must be regenerated.

## 2026-12-27, [Security] A DOMAIN profile only reuses a tenant baseline

- Decision: in DOMAIN mode the profile editor offers, and accepts from a `.questions` file, only the profiles whose every grant is bound to `{domain}`: `functional-admin-mail-baseline.json` and `functional-admin-calendar-baseline.json`. Generation over a platform operator profile (Linagora admin or support) fails with a message naming the tenant baselines. GLOBAL mode still offers them all.
- Decided by: agent, from the security review of 2026-12-27, to be confirmed by chibenwa.
- Why: the restriction on the domain only constrains the rules holding `{domain}`; the other grants of an operator profile reached the domain administrator on every tenant.
- Scope: profile editor, interview and `--generate-from`. An existing `.questions` naming an operator profile in DOMAIN mode has to choose another baseline.

## 2026-12-27, [Security] A domain administrator only gives a team mailbox, or the administration of the domain, to users of the domain

- Decision: a generated DOMAIN profile over the mail baseline allows adding a team mailbox member, an extra sender or a folder right for the users of the domain only, even when cross-domain sharing is enabled on the server; over the calendar baseline, adding a domain administrator likewise. Removing one of another domain stays allowed (2026-12-08 and 2026-11-25 decisions). GLOBAL profiles are unchanged.
- Decided by: Benoit Tellier, in session, for the team mailboxes; the domain administrators by agent, following the 2026-11-25 decision "Domain Admins accepts only users of the domain", to be confirmed by Benoit Tellier.
- Why: the answer of tmail-backend to these writes tells which addresses of other tenants are accounts, and an older calendar side service accepts an administrator of another domain. A profile generated without baseline already had this limit.
- Scope: profile editor, generated DOMAIN profiles reusing a baseline; they must be regenerated. The order of the checks in tmail-backend remains to be fixed there.

## 2026-12-27, [Security] Refusing an export, an import or a copy refuses every action of its route over a baseline

- Decision: over a reused baseline, refusing `?action=export`, `?action=import` or `?action=copyFrom` denies any `action` on that route, after the grants of the actions answered yes. Without baseline nothing changes: only the granted spellings are allowed.
- Decided by: agent, from the security review of 2026-12-27, to be confirmed by chibenwa.
- Why: the calendar side service trims `action` and ignores its case, while webadmin-proxy compares it exactly: `?action=Export` skipped the deny.
- Scope: profile editor, generated profiles reusing a baseline; they must be regenerated.

## 2026-12-27, [Security] Binding a team mailbox to a Twake Space is left to the platform operator in the shipped profiles

- Decision: the vendored mail baseline follows webadmin-proxy's and denies `PUT /domains/{domain}/team-mailboxes/{name}/space`; `linagora-mail-admin-profile.json` keeps it. Users of the other shipped mail profiles no longer see "Bind to a space"; a generated profile answering yes to that question still grants it.
- Decided by: Benoit Tellier, in session.
- Why: with a `deletedAt`, the call removes every member of the team mailbox and lets the next purge delete it, whatever the profile refuses.
- Scope: shipped mail profiles, in webadmin-proxy and in the profile editor. No UI change.

## 2026-12-27, [Security] The profile editor reads rules as the proxy does, and compares refusals by route

- Decision: `--check` reads `verbs` as the alias of `verb` (with a deprecation warning), and refuses the rules webadmin-proxy refuses at startup: both fields together, an empty or non-list `verb`, a `denied` that is not a boolean. The warning "a refusal another answer overrides" compares calls whatever the name of their variables, and counts a grant without query as covering any query. A profile name must be a plain file name, from the answer file, `--name` and the prompt.
- Decided by: agent, from the security review of 2026-12-27, to be confirmed by chibenwa.
- Why: the report did not tell what the proxy really does; "Remove an alias" and "Remove a forward" of the user page were silently granted back by the Mappings page; a recorded name holding `../` wrote outside `--out-dir`.
- Scope: profile editor only.

## 2026-12-27, [Tech] The console never sends a request whose path holds a "." or ".." segment

- Decision: the API client refuses, before sending it, any request whose path holds a dot segment, plain or percent-encoded; the page shows the error as any other failure.
- Decided by: agent, from the security review of 2026-12-27, to be confirmed by chibenwa.
- Why: the browser resolves such a segment away, so deleting an address book named ".." became `DELETE /users/{user}`. One guard in the client covers every route, present and future, rather than one check per call.
- Scope: desktop and mobile, every request of the console.

## 2026-12-27, [UX] The "Months" of a duration field is sent as `month`

- Decision: the duration fields (tiering, calendar archival) send `<n>month` for "Months"; the other units are unchanged. The command preview shows the same value.
- Decided by: agent, from the security review of 2026-12-27, to be confirmed by chibenwa.
- Why: the servers read `m` as minutes: "older than 6 months" acted on data older than 6 minutes.
- Scope: desktop and mobile, every task dialog with a duration field, in every locale.

## 2026-12-27, [UI] The sidebar is a navigation landmark

- Decision: the entries of the three sidebars (platform, mail domain, calendar domain) are in a `nav` named "Navigation"; the logo, language and sign-out stay outside of it. No visual change.
- Decided by: agent, from the QA report of 2026-12-27, to be confirmed by chibenwa.
- Why: screen reader users could not jump to the menu.
- Scope: desktop and mobile, every locale.

## 2026-12-27, [Infra] `env.js` holds no secret, geolocation key included

- Decision: the `GEOIP_URL` example no longer shows a paid ip-api key; `env.js.example`, `README.md` and `DOCKER.md` say that `env.js` is public and point to a relay adding the key on the server side, or a self-hosted service. The console does not refuse a URL holding a key.
- Decided by: agent, from the security review of 2026-12-27, to be confirmed by chibenwa.
- Why: nginx serves `env.js` to anyone, without authentication.
- Scope: documentation. A key already deployed this way should be revoked.

## 2026-12-28, [UX] Reindex the contact autocomplete of everyone, of a domain or of a user

- Decision: three "Reindex contact autocomplete" tasks start the Sabre contact reindexing of the side service, with no parameter: on the calendar Common Tasks, under Search, "(all users and domains)" (`POST /contacts/autocomplete?task=reindex`, doc link to "Contact autocomplete"); on the calendar domain page Tasks, "for this domain" (`POST /domains/{domain}/contacts/autocomplete?task=reindex`), saying it covers the domain's users and team address books; on the calendar user page Tasks, "for this user" (`POST /users/{username}/contacts/autocomplete?task=reindex`). Each says it indexes owned address books and skips shared, delegated and subscribed ones (and team mailboxes for the global one). Their risk is "safe", as the calendar event reindexing: they only rebuild an index. Each previews its command in a plain confirmation, shows the usual task-created toast, and keeps a refusal (e.g. a 404 for an unknown user or domain) in the dialog with the server message. Each is gated on its own route; the profile editor grants the domain and user routes to DOMAIN profiles for their own domain only, and the global route to GLOBAL profiles only. The `reindex-contact-autocomplete` task reads "Reindex contact autocomplete" (Calendar task), its target the `username` or `domain` of the details when present, its counters labelled Contacts processed, Failed contacts, Failed address books, Failed users and Failed domains. The task manager reports a `PARTIAL` run as `failed`: when a failure counter is above 0, the task page and dialog add under the failure date that the run was partial and the other items were reindexed.
- Decided by: chibenwa, [issue #1042](https://github.com/linagora/twake-mail-admin/issues/1042), following twake-calendar-side-service [33e3b3e](https://github.com/linagora/twake-calendar-side-service/commit/33e3b3ed18b5f2a0d970e7dd70f0c557f7eb5210); the "safe" risk, the partial note in place of a new status style (James has no `partial` status) and the wording chosen by agent (PR for #1042), to be confirmed by chibenwa.
- Why: contact suggestions miss or show stale contacts after an index loss or a migration; the operator, or a domain administrator for their own domain, needs to rebuild them at the right scope and read what failed.
- Scope: desktop and mobile, APPLICATION CALENDAR, Common Tasks, domain and user Tasks sections, Tasks list, task dialog and page, profile editor, in every locale.

## 2026-12-28, [Security] Binding a team mailbox to a deleted space goes through the operator route, in GLOBAL mode only

- Decision: the "Bind to a space" dialog sends a binding with `deletedAt` to `PUT /spaces/bindings/{domain}/{name}` (the command preview shows that route), and a binding to a live space to `PUT /domains/{domain}/team-mailboxes/{name}/space` as before. "The space was deleted" is disabled in DOMAIN mode, and when the profile does not grant the operator route; a text under it, visible on touch screens, reads "Only the platform operator can bind a team mailbox to a deleted space, because the purge then deletes its mails." A 400 keeps the dialog open with the server message. The help texts say what each binding is for. The profile editor asks "Bind a team mailbox to a deleted space" in GLOBAL mode only, and the vendored mail baseline denies the route. "Bind to a space" itself stays gated as decided on 2026-12-27 ("Binding a team mailbox to a Twake Space is left to the platform operator in the shipped profiles").
- Decided by: chibenwa, [issue #1039](https://github.com/linagora/twake-mail-admin/issues/1039), following tmail-backend [aaa8d34](https://github.com/linagora/tmail-backend/commit/aaa8d34cad149116b5c599e98def4d42d5d46113); a disabled checkbox with a visible text rather than a hidden option, and the deny added to the vendored mail baseline, chosen by agent (PR for #1039), to be confirmed by chibenwa.
- Why: the route of the domain now refuses `deletedAt` with a 400; binding to a deleted space removes the members and lets the purge delete the mails, which a domain administrator must not trigger.
- Scope: desktop and mobile, team mailbox page, every locale; profile editor, generated profiles (GLOBAL ones may now grant the operator route; DOMAIN ones over the mail baseline must be regenerated to carry the deny).

## 2026-12-28, [UX] A calendar or address book import refused by the server's limits says what to do

- Decision: every ICS and vCard import (user calendars and address books, team calendars, resources, Domain contacts `dab`, team address books) keeps its error toast and its title, and puts a hint before the server message. For a 413 it says the file is larger than the server accepts and should be split. For a 400 whose message reads "beyond the maximum of" it says the server limits how many events or contacts one import holds. For a 408 it says the upload took more than 2 minutes and to retry, maybe with a smaller file. For a 429 it says too many imports are waiting or running and to retry once one is over. On the platform console, when `GET /tasks` is allowed, the 429 hint also links to the Tasks list filtered on the type of the import (`/tasks?type=<task type>`). Any other 400 (invalid or empty document) keeps its handling. None of these answers announces a task. The import buttons gain no note about the limits, because the server does not expose them.
- Decided by: chibenwa, [issue #1040](https://github.com/linagora/twake-mail-admin/issues/1040), following twake-calendar-side-service [de24c18](https://github.com/linagora/twake-calendar-side-service/commit/de24c182ddf96e119e9641968576d957eb895ed2). The hint in the toast rather than in a dialog, no link in the domain consoles, and no note on the buttons were chosen by agent (PR for #1040), to be confirmed by chibenwa.
- Why: an import picks a file and sends it directly, so no dialog stays open to keep the file selected. Picking the same file again retries it. The domain Tasks pages do not list tasks by type, or do not list them at all.
- Scope: desktop and mobile, every locale, the six import actions of the calendar sections.

 ## 2026-12-28, [UX] Calendar resource and team calendar names are refused on the field when blank or holding a control character

- Decision: the name of the "New Calendar Resource" modal and of the resource page's edit form, and the name, display name and rename field of the team calendars, are refused when they hold a control character (Unicode category Cc: line break, tab, NUL, bell...), and the required ones when blank (spaces only). A red line under the field says why ("The name must not be blank" / "The name must not contain control characters such as line breaks or tabs"), tied to it by `aria-describedby` with `aria-invalid`; Create or Save stays disabled and nothing is sent. An empty field shows no message and only disables the submission, as before. The optional team calendar display name may stay blank (the name is used). The typed value is checked as typed, before trimming, and never cleaned. A refusal of the side service is shown as before: in the creation modals, with the typed values kept; for the inline edits of a resource and of a team calendar's display name, by a toast, the form kept open with the typed values.
- Decided by: chibenwa, [issue #1041](https://github.com/linagora/twake-mail-admin/issues/1041), following twake-calendar-side-service [e624f25](https://github.com/linagora/twake-calendar-side-service/commit/e624f2571a1d94168d9c45770851b56d36f6241b); flagging rather than stripping, checking the untrimmed value and keeping the toast of the inline edits chosen by agent (PR for #1041), to be confirmed by chibenwa.
- Why: the side service now answers 400 to these names, which the DAV server cannot write in its XML, and the console let the operator send them.
- Scope: desktop and mobile, APPLICATION CALENDAR, calendar domain page and domain admin pages, Calendar Resources and Team Calendars sections and resource page, in every locale.

## 2026-12-31, [Security] A calendar DOMAIN profile never writes domain aliases

- Decision: the vendored `functional-admin-calendar-baseline.json` denies `PUT` and `DELETE /domains/{targetDomain}/aliases/{source}`, as the mail baseline does, and every generated DOMAIN profile reusing a calendar baseline denies them itself (`DOMAIN_CALENDAR_FALLBACK_DENIED` in `profile-editor/twake_profile_editor/generator.py`). Reading the aliases stays allowed. Mail DOMAIN profiles and GLOBAL profiles are unchanged. This extends the 2026-11-26 decision "A generated DOMAIN profile carries the vendored-only security rules itself".
- Decided by: Benoit Tellier (maintainer), on a Twake model check finding of webadmin-proxy (2026-12-31), as in [webadmin-proxy#98](https://github.com/linagora/webadmin-proxy/pull/98); denying in the generated profiles too, for the proxies released without the rule, chosen by agent, to be confirmed by chibenwa.
- Why: the backend answers 204 when the source domain is hosted and 404 otherwise, so a domain administrator could tell which other domains are on the platform. The calendar does not use domain aliases.
- Scope: profile editor, generated DOMAIN profiles reusing the calendar baseline; they must be regenerated.

## 2026-12-31, [UX] Calendar Delete user data suggests the contact autocomplete step and says the contact autocomplete data is deleted

- Decision: the calendar Delete user data dialog suggests `ContactAutocompleteDeletionTaskStep` between `DavCalendarDeletionTaskStep` and `DavContactDeletionTaskStep`, with what it deletes in the UI language ("Deletes the user's contact autocomplete data"); both first steps share priority 1, so the code states no order between them and no text implies one. "Resume from step" stays free text, so an older side service without this step keeps working. The confirmation adds that the user's contact autocomplete data is deleted too. The task page still shows the per-step statuses only in the raw JSON, so the step's readable label is the one of its suggestion. Extends the step list of the 2026-12-14 decision "Calendar Delete user data suggests the sync change logs step and says the sync change logs are deleted".
- Decided by: chibenwa, [issue #1052](https://github.com/linagora/twake-mail-admin/issues/1052), following twake-calendar-side-service [0f16963](https://github.com/linagora/twake-calendar-side-service/commit/0f16963c93aca961119521ebf82156a13433c745); wording, and keeping the per-step statuses in the raw JSON rather than labelling them on the task page, chosen by agent (PR for #1052), to be confirmed by chibenwa.
- Why: the side service now purges, in a new step usable as `fromStep`, the user's address-book autocomplete collections before their address books are deleted, which the console neither offered nor announced.
- Scope: desktop and mobile, APPLICATION CALENDAR, user page, User Tasks Delete user data dialog, in every locale. The mail Delete user data steps are unchanged.
