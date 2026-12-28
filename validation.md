# Self-adaptive frontend — endpoint inventory

> **Purpose:** list every API call made by each page, section, and action button.  
> Legend: **MUST** = component hidden if forbidden · **MAY** = degraded but still shown

## Resolver rules (validated)

- **Fallbacks ignored**: only the domain-scoped pattern is evaluated (e.g. `/domains/{domain}/resources`). Legacy fallback patterns are not declared as required.
- **Query strings included**: the resolver compares verb + path + query string (e.g. `/users/{username}/mailboxes?task=reIndex` is distinct from `/users/{username}/mailboxes`).
- **DOMAIN mode — tasks**: only `/domains/{domain}/tasks/{id}` is evaluated (the global `/tasks/{id}` pattern is ignored in DOMAIN mode).
- **DOMAIN mode — never a global route**: a domain administrator is only ever asked about, and only ever calls, routes that the proxy pins to its own domain (`{domain}` or `%@{domain}`). The global `/registeredUsers`, `/tasks` and `/mailingLists` routes span every tenant: a DOMAIN profile must not grant them, and no DOMAIN-mode control depends on them.
- **`.proxy/` calls**: never blocked, not subject to evaluation.
- **`Accept` header**: a rule may carry `"accept"`: the proxy then sends that media type to the backend instead of the caller's, and grants the route in that representation only (webadmin-proxy #80). A control calling a route that serves several representations asks the resolver for the one it wants (`useIsAllowed("GET", pattern, "message/rfc822")` for a download); a rule forcing another one refuses it. Rows marked `(Accept: …)` say which.
- **Gate ≠ call**: a number of components ask the resolver about one pattern and then call another — almost always the bare path while the call carries a query string. A query-less rule on the path grants both (the proxy applies it to every query); a rule written against the call alone does not match the bare gate, and the control never renders. They are all listed under [Permission gates that differ from the call](#permission-gates-that-differ-from-the-call).
- **Two left bars**: GLOBAL and DOMAIN mode do not share a page tree. See [DOMAIN mode left bar](#domain-mode-left-bar).
- **Application scope**: MAIL and CALENDAR mount different components. Every section below is annotated `MAIL`, `CALENDAR`, or both.

---

## Permission gates that differ from the call

A component asks the resolver about one pattern and then calls another. Like the
proxy, the resolver lets a rule without query match any query, and ignores
parameters a rule does not list. So a query-less rule on the gate's path (`POST
/servers`) grants both the gate and the call; but a rule written against the call
(`POST /servers?reload-certificate`) requires a parameter the gate does not carry:
**grant only the call and the control is never rendered**.

Almost every case is the same shape — the gate is the bare path, the call carries
a task or action parameter.

| Gate the component evaluates | Call it actually makes |
|---|---|
| `DELETE /blobs` | `DELETE /blobs?scope=unreferenced&{params}` |
| `DELETE /deletedMessages` | `DELETE /deletedMessages?scope=expired` |
| `DELETE /jmap/uploads` | `DELETE /jmap/uploads?scope=expired&{params}` |
| `DELETE /mappings/sources/{username}` | `DELETE /mappings/sources/{username}?type={type}` |
| `GET /mappings/sources/{username}` | `GET /mappings/sources/{username}?type={type}` |
| `DELETE /messages` | `DELETE /messages?mailbox={mailbox}&olderThan={date}&useSavedDate` |
| `DELETE /messages?user={username}&mailbox=Spam` | `DELETE /messages?user={username}&mailbox={mailbox}&olderThan={date}&useSavedDate` |
| `DELETE /messages?user={username}&mailbox=Trash` | `DELETE /messages?user={username}&mailbox={mailbox}&olderThan={date}&useSavedDate` |
| `DELETE /registeredUsers` | `DELETE /registeredUsers?email={email}` |
| `DELETE /domains/{domain}/registeredUsers` | `DELETE /domains/{domain}/registeredUsers?email={email}` |
| `DELETE /tasks` | `DELETE /tasks?olderThan={days}day` |
| `GET /tasks` | `GET /tasks?{query_params}` |
| `GET /tasks/{id}/await` | `GET /tasks/{id}/await?timeout={timeout}` |
| `GET /domains/{domain}/tasks/{id}/await` | `GET /domains/{domain}/tasks/{id}/await?timeout={timeout}` |
| `GET /users/{username}/authorizedUsers` | `GET /users/{username}/authorizedUsers?details=true` |
| `PATCH /registeredUsers` | `PATCH /registeredUsers?id={id}` |
| `PATCH /domains/{domain}/registeredUsers` | `PATCH /domains/{domain}/registeredUsers?id={id}` |
| `POST /addressbook/domain-members/{domain}` | `POST /addressbook/domain-members/{domain}?task=sync` |
| `POST /calendars/{username}` | `POST /calendars/{username}?task=archive` |
| `POST /cassandra/mappings` | `POST /cassandra/mappings?action=SolveInconsistencies&{params}` |
| `POST /deletedMessages/users/{username}` | `POST /deletedMessages/users/{username}?action=restore` |
| `POST /events/deadLetter/groups/{group}` | `POST /events/deadLetter/groups/{group}?action=reDeliver` |
| `POST /mailboxes` | `POST /mailboxes?{params}` |
| `POST /messages` | `POST /messages?{params}` |
| `POST /quota/users` | `POST /quota/users?{params}` |
| `POST /servers` | `POST /servers?reload-certificate` |
| `POST /team-mailboxes` | `POST /team-mailboxes?action=repositionSystemRights` |
| `POST /unsentMails` | `POST /unsentMails?action=resend`<br>`POST /unsentMails?action=delete` |
| `POST /unsentMails/{id}` | `POST /unsentMails/{id}?action=resend` |
| `POST /users` | `POST /users?{params}` |
| `POST /users/{username}/mailboxes` | `POST /users/{username}/mailboxes?task=reIndex`<br>`POST /users/{username}/mailboxes?task=subscribeAll`<br>`POST /users/{username}/mailboxes?task=recomputeFastViewProjectionItems` |
| `POST /users/{username}/mails` | `POST /users/{username}/mails?limit={limit}&offset={offset}` |
| `POST /users/{username}/rename/{newUser}` | `POST /users/{username}/rename/{newUsername}?action=rename` |
| `PUT /mailRepositories/{encodedPath}` | `PUT /mailRepositories/{encodedPath}?protocol={protocol}` |
| `PUT /users/{username}/authorizedUsers/{authorizedUser}` | `PUT /users/{username}/authorizedUsers/{delegated}?sendAs={sendAs}` |

The gate patterns are also the reason a rule cannot simply be written against the
documented call. They are kept in step by
`profile-editor/twake_profile_editor/inventory.py` (the `gates=` field) and
checked by `profile-editor/tests/test_frontend_crosscheck.py`, which fails when a
component starts gating on something no rule grants.

---

## DOMAIN mode left bar

GLOBAL and DOMAIN mode do **not** share a page tree. In DOMAIN mode the frontend
mounts a different sidebar and a different route table
(`modules/domain-admin/`): there is no domain list, no global user list and no
health check page, and what are sections of a domain in GLOBAL mode become
top-level entries.

### APPLICATION:"MAIL" — `domain-admin/domain-sidebar.tsx`

| Left bar entry | Gated on |
|---|---|
| Users | `GET /domains/{domain}/users` |
| Domain aliases | `GET /domains/{domain}/aliases` |
| Team mailboxes | `GET /domains/{domain}/team-mailboxes` |
| Quota | `GET /quota/domains/{domain}` |
| Rate limiting | `GET /domains/{domain}/ratelimits` |
| DKIM | `GET /domains/{domain}/dkim` |
| Mailing lists | `GET /mailingLists?domain={domain}` |
| Tasks | any of `POST /domains/{domain}/signature-templates?action=apply`, `POST /domains/{domain}?action=deleteData`, `POST /domains/{domain}/templates`, `GET /domains/{domain}/tasks/{id}` |

### APPLICATION:"CALENDAR" — `domain-admin/calendar-domain-sidebar.tsx`

| Left bar entry | Gated on |
|---|---|
| Calendar admins | `GET /domains/{domain}/admins` |
| Resources | `GET /domains/{domain}/resources` |
| Users | `GET /domains/{domain}/users` |
| Registered users | `GET /domains/{domain}/registeredUsers` |
| Calendar settings | `GET /domains/{domain}/settings` |
| Tasks | any of the actions of the [domain Tasks page](#tasks-page-domain-mode), or `GET /domains/{domain}/tasks/{id}` |

The user detail page is reachable from the Users entry in both applications
(`user/:username`), so every *User detail* section below applies in DOMAIN mode
too — gated by the domain Users page rather than by `GET /users`.

---

## App bootstrap

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| App init (DOMAIN mode only) | GET | `/.proxy/myDomain` | — (never blocked) |

---

## Health check (default route)

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/healthcheck` | MUST |

---

## Domains

### Domain list

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/domains` | MUST |

### Domain detail — Summary strip *(GLOBAL mode)*

Under the domain, how many users it has (called with `limit=51`: "50+" beyond); the chip opens
`/users?domain={domain}`. On the calendar domain page, chips then count the domain admins, the
resources and the team calendars from the requests of their sections (see these sections): no
request of their own.

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/users?domain={domain}&{params}` | MAY (the chip is not shown if missing) |

### Domain detail — Aliases tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/domains/{domain}/aliases` | MUST |
| "Add alias" button | PUT | `/domains/{domain}/aliases/{source}` | MAY (do not show the button) |
| "Delete alias" button | DELETE | `/domains/{domain}/aliases/{source}` | MAY (do not show the button) |

### Domain detail — Users tab *(DOMAIN mode: this is the domain admin Users page)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/domains/{domain}/users` | MUST |
| Tab load, paginated and searched by the server | GET | `/users?domain={domain}&{params}` | MAY (falls back to `/domains/{domain}/users`, paginated in the browser) |

### Domain detail — Quota tab *(APPLICATION:"MAIL")*

The usage figures come from the same call as the tab load; there is no second endpoint.

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load, and domain quota usage section | GET | `/quota/domains/{domain}` | MUST |
| "Edit limits" dialog: message count | PUT | `/quota/domains/{domain}/count` | MAY (the count row is not shown if PUT is missing) |
| "Edit limits" dialog: message count, emptied field | DELETE | `/quota/domains/{domain}/count` | MAY (a refusal is shown in the dialog) |
| "Edit limits" dialog: size | PUT | `/quota/domains/{domain}/size` | MAY (the size row is not shown if PUT is missing) |
| "Edit limits" dialog: size, emptied field | DELETE | `/quota/domains/{domain}/size` | MAY (a refusal is shown in the dialog) |
| "Remove domain limits" button | DELETE | `/quota/domains/{domain}/size` | MAY (do not show the button if missing) |
| "Remove domain limits" button, message count | DELETE | `/quota/domains/{domain}/count` | MAY |

### Domain detail — Rate limits tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/domains/{domain}/ratelimits` | MUST |
| Save button | PUT | `/domains/{domain}/ratelimits` | MAY (do not show update options) |

### Domain detail — Contacts tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/domains/{domain}/contacts` | MUST |
| Contact detail load | GET | `/domains/{domain}/contacts/{username}` | MUST |
| "Create contact" button | POST | `/domains/{domain}/contacts` | MAY (do not show the button if missing) |
| "Edit contact" form | PUT | `/domains/{domain}/contacts/{username}` | MAY (do not show the button if missing)|
| "Delete contact" button | DELETE | `/domains/{domain}/contacts/{username}` | MAY (do not show the button if missing) |
| "Team mailbox" badge, disabled "Delete contact" of a team mailbox's contact | GET | `/domains/{domain}/team-mailboxes` | MAY (no badge if missing: the delete of such a contact is then refused by the server with a 409, reported in a toast) |

### Domain detail — Team mailboxes tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/domains/{domain}/team-mailboxes` | MUST |
| "Create team mailbox" button | PUT | `/domains/{domain}/team-mailboxes/{name}` | MAY (do not show the button if missing) |
| "Delete team mailbox" button | DELETE | `/domains/{domain}/team-mailboxes/{name}` | MAY (do not show the button if missing) |
| "Rename team mailbox" button, on each row and on the team mailbox page | POST | `/domains/{domain}/team-mailboxes/{name}/rename/{newName}` | MAY (do not show the button if missing) |
| "Rename team mailbox" dialog: "Keep receiving mail sent to the old address" | PUT | `/address/aliases/{username}/sources/{alias}` | MAY (no checkbox if missing: the dialog only says the old address stops receiving mail; `{username}` is the new address, `{alias}` the old one) |

Note: a rename stays within the domain of the team mailbox, so in DOMAIN mode the
`/domains/{domain}/*` rule of the mail baseline scopes it to the administered domain. The
alias kept for the old address joins two addresses of that domain, which the DOMAIN alias
rule allows (`/address/aliases/%@{domain}/sources/%@{domain}`).

#### Team mailbox detail — Twake Space sub-tab

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Sub-tab load | GET | `/domains/{domain}/team-mailboxes/{mailbox}/space` | MUST (do not show the sub-tab if missing, nor on a server without the Twake Space extension, whose WebAdmin answers "GET ... can not be found"; the 404 of a mailbox bound to no space reads "Not bound to any Twake space") |
| "Bind to a space" / "Reopen space" dialog, to a live space | PUT | `/domains/{domain}/team-mailboxes/{mailbox}/space` | MAY (do not show the button if missing; this route refuses `deletedAt` with a 400) |
| "Bind to a space" dialog: "The space was deleted" (platform operator only: GLOBAL mode) | PUT | `/spaces/bindings/{domain}/{mailbox}` | MAY (in DOMAIN mode or if missing, the checkbox is disabled and the dialog says only the platform operator can bind to a deleted space; DOMAIN profiles and the mail baseline never grant it) |
| "Sync this space" button (GLOBAL mode only: one task over the spaces of every domain) | POST | `/spaces?action=sync` | MAY (do not show the button if missing) |

#### Team mailbox detail — Members sub-tab

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Sub-tab load | GET | `/domains/{domain}/team-mailboxes/{mailbox}/members` | MUST |
| "Add member" button | PUT | `/domains/{domain}/team-mailboxes/{mailbox}/members/{username}` | MAY (do not show the button if missing) |
| "Remove member" button | DELETE | `/domains/{domain}/team-mailboxes/{mailbox}/members/{username}` | MAY (do not show the button if missing) |

#### Team mailbox detail — Extra senders sub-tab

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Sub-tab load | GET | `/domains/{domain}/team-mailboxes/{mailbox}/extraSenders` | MUST |
| "Add sender" button | PUT | `/domains/{domain}/team-mailboxes/{mailbox}/extraSenders/{username}` | MAY (do not show the button if missing) |
| "Remove sender" button | DELETE | `/domains/{domain}/team-mailboxes/{mailbox}/extraSenders/{username}` | MAY (do not show the button if missing) |

#### Team mailbox detail — Mail reception section

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Receive mail" switch state | GET | `/domains/{domain}/team-mailboxes/{mailbox}/mail-reception` | MAY (do not show the switch if missing; the section is hidden when neither status may be read, and on a server without the routes, whose WebAdmin answers "GET ... can not be found") |
| "Receive mail" switch | PUT | `/domains/{domain}/team-mailboxes/{mailbox}/mail-reception` | MAY (the switch is disabled if missing) |
| "Receive mail from external senders" switch state | GET | `/domains/{domain}/team-mailboxes/{mailbox}/remote-mail-reception` | MAY (do not show the switch if missing) |
| "Receive mail from external senders" switch | PUT | `/domains/{domain}/team-mailboxes/{mailbox}/remote-mail-reception` | MAY (the switch is disabled if missing) |

#### Team mailbox detail — Quota sub-tab

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Sub-tab load | GET | `/domains/{domain}/team-mailboxes/{mailbox}/quota` | MUST |
| "Edit limits" dialog: message count | PUT | `/domains/{domain}/team-mailboxes/{mailbox}/quota/limit/count` | MAY (the count row is not shown if PUT is missing) |
| "Edit limits" dialog: message count, emptied field | DELETE | `/domains/{domain}/team-mailboxes/{mailbox}/quota/limit/count` | MAY (a refusal is shown in the dialog) |
| "Edit limits" dialog: size | PUT | `/domains/{domain}/team-mailboxes/{mailbox}/quota/limit/size` | MAY (the size row is not shown if PUT is missing) |
| "Edit limits" dialog: size, emptied field | DELETE | `/domains/{domain}/team-mailboxes/{mailbox}/quota/limit/size` | MAY (a refusal is shown in the dialog) |
| "Remove specific limits" button | DELETE | `/domains/{domain}/team-mailboxes/{mailbox}/quota/limit/size` | MAY (do not show the button if missing) |
| "Remove specific limits" button, message count | DELETE | `/domains/{domain}/team-mailboxes/{mailbox}/quota/limit/count` | MAY |
| Never called: sets both limits at once, so a profile refusing "Edit limits" must refuse it too | PUT | `/domains/{domain}/team-mailboxes/{mailbox}/quota/limit` | MAY |

#### Team mailbox detail — Folders sub-tab

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Sub-tab load | GET | `/domains/{domain}/team-mailboxes/{mailbox}/mailboxes` | MUST |
| Folder message count | GET | `/domains/{domain}/team-mailboxes/{mailbox}/mailboxes/{folderName}/messageCount` | MAY |
| Folder unseen count | GET | `/domains/{domain}/team-mailboxes/{mailbox}/mailboxes/{folderName}/unseenMessageCount` | MAY |
| "Create folder" button | PUT | `/domains/{domain}/team-mailboxes/{mailbox}/mailboxes/{folderName}` | MAY (do not show the button if missing) |
| "Delete folder" button | DELETE | `/domains/{domain}/team-mailboxes/{mailbox}/mailboxes/{folderName}` | MAY (do not show the button if missing) |
| Subaddressing status | GET | `/domains/{domain}/team-mailboxes/{mailbox}/mailboxes/{folderName}/subaddressing` | MAY |
| Toggle subaddressing | PUT | `/domains/{domain}/team-mailboxes/{mailbox}/mailboxes/{folderName}/subaddressing` | MAY (do not show the button if missing) |
| Extra ACL tab load | GET | `/domains/{domain}/team-mailboxes/{mailbox}/mailboxes/{folderName}/extraAcl` | MUST |
| "Add ACL entry" button | PUT | `/domains/{domain}/team-mailboxes/{mailbox}/mailboxes/{folderName}/extraAcl/{username}` | MAY (do not show the button if missing) |
| "Remove ACL entry" button | DELETE | `/domains/{domain}/team-mailboxes/{mailbox}/mailboxes/{folderName}/extraAcl/{username}` | MAY (do not show the button if missing) |
| "Clear all ACL" button | DELETE | `/domains/{domain}/team-mailboxes/{mailbox}/mailboxes/{folderName}/extraAcl` | MAY (do not show the button if missing) |

### Domain detail — Signature templates section *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Section load | GET | `/domains/{domain}/signature-templates` | MUST (do not show the section if forbidden) |
| "Save signatures" form | PUT | `/domains/{domain}/signature-templates` | MAY (do not show the form controls if missing) |
| "Delete signatures" button | DELETE | `/domains/{domain}/signature-templates` | MAY (do not show the button if missing) |

### Domain detail — DKIM section *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Section load | GET | `/domains/{domain}/dkim` | MUST (do not show the section if forbidden) |
| "Configure DKIM" / "Rotate DKIM key" buttons | PUT | `/domains/{domain}/dkim` | MAY (do not show the buttons if missing) |
| "Delete DKIM configuration" button | DELETE | `/domains/{domain}/dkim` | MAY (do not show the button if missing) |

### Domain detail — JMAP settings report section *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Section load | GET | `/jmap/settings/reports` | MUST (do not show the section if forbidden) |

### Domain detail — Tasks section *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Apply signature templates" button | POST | `/domains/{domain}/signature-templates?action=apply` | MAY (do not show the button if missing) |
| "Provision templates" button | POST | `/domains/{domain}/templates?action=provision&from={sourceUser}&{params}` | MAY (do not show the button if missing) |

### Domain actions

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Create domain" and "Import" buttons | PUT | `/domains/{domain}` | MAY (do not show the buttons if missing) |
| "Delete domain" button | DELETE | `/domains/{domain}` | MAY (do not show the button if missing) |
| "Delete domain" button: users the domain still holds | GET | `/users?domain={domain}&{params}` (called with `limit=51`) | MAY (the dialog says it could not check what the domain holds) |
| "Delete domain" button: domain aliases still pointing to it *(APPLICATION:"MAIL")* | GET | `/domains/{domain}/aliases` | MAY (aliases not counted) |
| "Delete domain" button: removes the domain aliases pointing to it *(APPLICATION:"MAIL")* | DELETE | `/domains/{domain}/aliases/{source}` | MAY (the dialog says the aliases stay as mappings) |
| "Delete domain" button: DKIM configuration the domain still has *(APPLICATION:"MAIL")* | GET | `/domains/{domain}/dkim` | MAY (DKIM configuration not mentioned) |
| "Delete domain" button: team mailboxes the domain still holds *(APPLICATION:"MAIL")* | GET | `/domains/{domain}/team-mailboxes` | MAY (team mailboxes not counted) |
| "Delete all data" button | POST | `/domains/{domain}?action=deleteData` | MAY (do not show the button if missing) |

#### Team mailbox detail — Deleted messages sub-tab

Rendered by `team-mailbox-detail.tsx`, not by the domain detail page.

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Search deleted messages" button | POST | `/deletedMessages/users/{mailbox@domain}/messages?force=true` | MAY (disable search button if missing) |
| "Restore messages" button | POST | `/deletedMessages/teamMailbox/{mailbox@domain}?action=restore` | MAY (disable restore button if missing) |

Note: if none are present, hide the deleted message vault.

### Domain detail — Calendar: Admins tab *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/domains/{domain}/admins` | MUST |
| "Add admin" button | PUT | `/domains/{domain}/admins/{username}` | MAY (do not show the button if missing) |
| "Remove admin" button | DELETE | `/domains/{domain}/admins/{username}` | MAY (do not show the button if missing) |

### Domain detail — Calendar: Resources tab *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/domains/{domain}/resources` | MUST |
| Resource detail load | GET | `/domains/{domain}/resources/{resourceId}` | MUST |
| Event counter of each resource | GET | `/domains/{domain}/resources/{resourceId}/eventCount` | MAY (do not show the counters if missing) |
| "Create resource" button | POST | `/domains/{domain}/resources` | MAY (do not show the button if missing) |
| "Delete resource" button | DELETE | `/domains/{domain}/resources/{resourceId}` | MAY (do not show the button if missing) |
| "Edit resource" form | PATCH | `/domains/{domain}/resources/{resourceId}` | MAY (do not show the button if missing) |
| "Export resource calendar" button (download) | POST | `/domains/{domain}/resources/{resourceId}?action=export` | MAY (do not show the download icon if missing) |
| "Import events" button (upload) | POST | `/domains/{domain}/resources/{resourceId}?action=import` | MAY (do not show the upload icon if missing) |
| "Public visibility" button | POST | `/domains/{domain}/resources/{resourceId}/publicRight` | MAY (do not show the globe icon if missing) |
| Event counter refresh after an import | GET | `/tasks/{id}` (`/domains/{domain}/tasks/{id}` in DOMAIN mode) | MAY (the counter is then only re-read when the tab is reopened) |
| "Reposition write rights" button | POST | `/domains/{domain}/resources?task=repositionWriteRights` | MAY (do not show the button if missing) |

### Domain detail — Calendar: Team calendars section *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Section load | GET | `/domains/{domain}/team-calendars` | MUST (hide the whole section if forbidden) |
| Event counter of each team calendar | GET | `/domains/{domain}/team-calendars/{teamCalendarId}/eventCount` | MAY (do not show the counters if missing) |
| "Create team calendar" button | POST | `/domains/{domain}/team-calendars` | MAY (do not show the button if missing) |
| "Edit team calendar" button | PATCH | `/domains/{domain}/team-calendars/{teamCalendarId}` | MAY (do not show the button if missing) |
| "Delete team calendar" button | DELETE | `/domains/{domain}/team-calendars/{teamCalendarId}` | MAY (do not show the button if missing) |
| "Export team calendar" button (download) | POST | `/domains/{domain}/team-calendars/{teamCalendarId}?action=export` | MAY (do not show the download icon if missing) |
| "Import events" button (upload) | POST | `/domains/{domain}/team-calendars/{teamCalendarId}?action=import` | MAY (do not show the upload icon if missing) |
| "Public visibility" button | POST | `/domains/{domain}/team-calendars/{teamCalendarId}/publicRight` | MAY (do not show the globe icon if missing) |
| Event counter refresh after an import | GET | `/tasks/{id}` (`/domains/{domain}/tasks/{id}` in DOMAIN mode) | MAY (the counter is then only re-read when the section is reopened) |
| "Manage members" button, and the members chip of each listed row | GET | `/domains/{domain}/team-calendars/{teamCalendarId}/members` | MAY (do not show the button nor the chips if missing) |
| "Add/change/remove member" apply | POST | `/domains/{domain}/team-calendars/{teamCalendarId}/members/invitee` | MAY (read-only members view if missing) |

### Domain detail — Calendar: Sync members *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Sync members" button | POST | `/addressbook/domain-members/{domain}?task=sync` | MAY (do not show the button if missing) |

### Domain detail — Calendar: Domain contacts *(APPLICATION:"CALENDAR" only)*

Shown on the domain detail page and on the DOMAIN mode Tasks page.

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Contact counter of the domain address book | GET | `/domains/{domain}/addressbooks/dab/contactCount` | MAY (do not show the counter if missing) |
| Contact counter of the domain members | GET | `/domains/{domain}/addressbooks/domain-members/contactCount` | MAY (do not show the counter if missing) |
| "Export address book" button of the domain address book (vCard download) | POST | `/domains/{domain}/addressbooks/dab?action=export` | MAY (do not show the button if missing) |
| "Export address book" button of the domain members (vCard download) | POST | `/domains/{domain}/addressbooks/domain-members?action=export` | MAY (do not show the button if missing) |
| "Import contacts" button of the domain address book (vCard upload, creates a `domain-addressbook-import` task) | POST | `/domains/{domain}/addressbooks/dab?action=import` | MAY (do not show the button if missing) |
| "Clear contacts" button of the domain address book (optional `sourceDomain` query parameter, creates a `domain-addressbook-clear` task) | DELETE | `/domains/{domain}/addressbooks/dab/contacts` | MAY (do not show the button if missing) |
| "Copy users from another domain" button of the domain address book (GLOBAL mode only; required `sourceDomain` and optional `ldapFilter` query parameters, creates a `domain-addressbook-copy` task) | POST | `/domains/{domain}/addressbooks/dab?action=copyFrom` | MAY (do not show the button if missing) |

Note: a DOMAIN profile never grants the copy. `{domain}` only binds the target address book, `sourceDomain` would name any tenant, whose directory would then be copied into it.

Note: an address book row is shown when at least one of its actions is allowed; if none are present, hide the whole block. Imports, clears and copies are never offered for the domain members address book: the LDAP synchronization feeds it and the server rejects them.

### Domain detail — Calendar: Team address books section *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Section load (name, description, visibility and members of each book come from the listing) | GET | `/domains/{domain}/team-addressbooks` | MUST (hide the whole section if forbidden) |
| Contact counter of each team address book | GET | `/domains/{domain}/team-addressbooks/{addressBookId}/contactCount` | MAY (do not show the counters if missing) |
| "Add team address book" button (never sends an `id`) | POST | `/domains/{domain}/team-addressbooks` | MAY (do not show the button if missing) |
| "Edit team address book" button (sends only the changed fields) | PATCH | `/domains/{domain}/team-addressbooks/{addressBookId}` | MAY (do not show the button if missing) |
| "Delete team address book" button | DELETE | `/domains/{domain}/team-addressbooks/{addressBookId}` | MAY (do not show the button if missing) |
| "Export the address book" button (vCard download) | POST | `/domains/{domain}/team-addressbooks/{addressBookId}?action=export` | MAY (do not show the download icon if missing) |
| "Import contacts" button (vCard upload, creates a `domain-addressbook-import` task) | POST | `/domains/{domain}/team-addressbooks/{addressBookId}?action=import` | MAY (do not show the upload icon if missing) |
| Contact counter refresh after an import | GET | `/tasks/{id}` (`/domains/{domain}/tasks/{id}` in DOMAIN mode) | MAY (the counter is then only re-read when the section is reopened) |
| "Public visibility" button | POST | `/domains/{domain}/team-addressbooks/{addressBookId}/publicRight` | MAY (do not show the eye icon if missing) |
| "Manage members" button, and the opening of the members chip | POST | `/domains/{domain}/team-addressbooks/{addressBookId}/invitee` | MAY (the chip only lists the members if missing) |
| E-mail of the members, which the ACL lists by user id | GET | `/registeredUsers` (`/domains/{domain}/registeredUsers` in DOMAIN mode) | MAY (members are then shown by user id, and cannot be changed) |

### Domain detail — Calendar: Republish common contacts *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Republish common contacts" button | POST | `/domains/{domain}/contacts?action=republish` | MAY (do not show the button if missing) |

### Domain detail — Calendar: Reindex contact autocomplete *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Reindex contact autocomplete for this domain" button | POST | `/domains/{domain}/contacts/autocomplete?task=reindex` | MAY (do not show the button if missing) |

### Domain detail — Calendar: Settings section *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Foldable section load | GET | `/domains/{domain}/settings` | MUST (do not show the section if forbidden) |
| "Save settings" button | PUT | `/domains/{domain}/settings` | MAY (do not show the form controls / save button if missing) |
| "Reapply access rule" button (sends only `userSearchMode`) | PATCH | `/domains/{domain}/settings` | MAY (do not show the button if missing) |

---

## User fields — suggestions *(APPLICATION:"MAIL" and "CALENDAR")*

Every field expecting a user of the server (delegation, sharing, members, administrators,
extra senders, ACL, rename target, provisioning source, registration, forwards, mailing list
members and owners) offers up to five users starting with what is typed. Only a suggestion:
without the right, the field is a plain one and accepts any address.

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Typing in a user field (GLOBAL mode) | GET | `/users` (called as `/users?query={typed}&limit=5`, from 3 typed characters) | MAY (no suggestion if missing) |
| Typing in a user field (DOMAIN mode) | GET | `/users?domain={domain}&{params}` (called with `query={typed}&limit=5`, from 3 typed characters) | MAY (no suggestion if missing) |

## Users

### User list

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/users` | MUST |
| Domain filter selector | GET | `/domains` | MAY (do not show the selector if missing) |

### User detail — Summary strip *(APPLICATION:"MAIL")*

Under the user, the essential facts of the account; each opens its section. Mailboxes, aliases and
forwards are counted by their sections, whose own rows below apply; the strip itself reads:

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Quota fact | GET | `/quota/users/{username}` | MAY (the fact is not shown if missing) |
| Vacation fact | GET | `/vacation/{username}` | MAY (the fact is not shown if missing) |
| Account check, on page load | HEAD | `/users/{username}` | MAY (not gated: a refusal renders the page as usual; a 404 shows the "no account" state with only Forwards and Mappings) |

### User detail — Mailboxes tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/users/{username}/mailboxes` | MUST |
| Mailbox message count | GET | `/users/{username}/mailboxes/{mailboxName}/messageCount` | MAY |
| Mailbox unseen count | GET | `/users/{username}/mailboxes/{mailboxName}/unseenMessageCount` | MAY |
| "Create mailbox" button | PUT | `/users/{username}/mailboxes/{mailboxName}` | MAY (do not show the button if missing) |
| "Delete mailbox" button | DELETE | `/users/{username}/mailboxes/{mailboxName}` | MAY (do not show the button if missing) |
| "Clear mailbox" button | DELETE | `/users/{username}/mailboxes/{mailboxName}/messages` | MAY (do not show the button if missing) |
| "Delete all mailboxes" button | DELETE | `/users/{username}/mailboxes` | MAY (do not show the button if missing) |
| "Reindex mailboxes" button | POST | `/users/{username}/mailboxes?task=reIndex` | MAY (do not show the button if missing) |
| "Subscribe all" button | POST | `/users/{username}/mailboxes?task=subscribeAll` | MAY (do not show the button if missing) |
| "Recompute projection" button | POST | `/users/{username}/mailboxes?task=recomputeFastViewProjectionItems` | MAY (do not show the button if missing) |

### User detail — Quota tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/quota/users/{username}` | MUST |
| "Edit limits" dialog: message count | PUT | `/quota/users/{username}/count` | MAY (the count row is not shown if PUT is missing) |
| "Edit limits" dialog: message count, emptied field | DELETE | `/quota/users/{username}/count` | MAY (a refusal is shown in the dialog) |
| "Edit limits" dialog: size | PUT | `/quota/users/{username}/size` | MAY (the size row is not shown if PUT is missing) |
| "Edit limits" dialog: size, emptied field | DELETE | `/quota/users/{username}/size` | MAY (a refusal is shown in the dialog) |
| "Remove specific limits" button | DELETE | `/quota/users/{username}/size` | MAY (do not show the button if missing) |
| "Remove specific limits" button, message count | DELETE | `/quota/users/{username}/count` | MAY |

### User detail — Aliases tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/address/aliases/{username}` | MUST |
| "Add alias" button | PUT | `/address/aliases/{username}/sources/{alias}` | MAY (do not show the button if missing) |
| "Add alias": the typed address checked against the accounts | HEAD | `/users/{username}` | MAY (not gated, like the delegation form: refused, the dialog shows no warning and an existing account is no longer stopped) |
| "Remove alias" button | DELETE | `/address/aliases/{username}/sources/{alias}` | MAY (do not show the button if missing)|

Note: in DOMAIN mode the alias is an address of the domain too
(`/address/aliases/%@{domain}/sources/%@{domain}`): an alias in another domain would deliver
that tenant's mail to a user of the domain.

### User detail — Forwards tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/address/forwards/{username}` | MUST |
| "Add forward" button | PUT | `/address/forwards/{username}/targets/{destination}` | MAY (do not show the button if missing) |
| "Remove forward" button | DELETE | `/address/forwards/{username}/targets/{destination}` | MAY (do not show the button if missing) |

### User detail — Vacation tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Section open | GET | `/vacation/{username}` | MUST |
| "Save vacation" button | POST | `/vacation/{username}` | MAY (do not show the button if missing) |
| "Delete vacation" button | DELETE | `/vacation/{username}` | MAY (do not show the button if missing) |

### User detail — Identities tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/users/{username}/identities` | MUST |
| "Create identity" button | POST | `/users/{username}/identities` | MAY (do not show the button if missing) |
| "Edit identity" form | PUT | `/users/{username}/identities/{identityId}` | MAY (do not show the button if missing) |
| "Delete identity" button | DELETE | `/users/{username}/identities/{identityId}` | MAY (do not show the button if missing) |

### User detail - allowed from header section *(APPLICATION:"MAIL")*

| Allowed from headers (detail load) | GET | `/users/{username}/allowedFromHeaders` | MUST |

### User detail — Delegated users tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/users/{username}/authorizedUsers?details=true` | MUST |
| "Add delegated user" button | PUT | `/users/{username}/authorizedUsers/{delegated}` | MAY (do not show the button if missing) |
| "Can send as" option of the add modal, "Send as / Send on behalf" select of a row | PUT | `/users/{username}/authorizedUsers/{delegated}?sendAs={sendAs}` | MAY (a read-only badge replaces the select if missing) |
| "Remove delegated user" button | DELETE | `/users/{username}/authorizedUsers/{delegated}` | MAY (do not show the button if missing) |

### User detail — Channels tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/servers/channels/{username}` | MUST |
| "Disconnect channels" button | DELETE | `/servers/channels/{username}` | MAY (do not show the button if missing) |

### User detail — Rate limits tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/users/{username}/ratelimits` | MUST |
| Save button | PUT | `/users/{username}/ratelimits` | MAY (do not show the button if missing) |

### User detail — Mappings tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/mappings/user/{username}` | MUST |
| Mapping sources | GET | `/mappings/sources/{username}?type={type}` | MAY (do not show the sources pointing to the user if missing; platform operators only, see below) |
| "Delete mapping sources" button | DELETE | `/mappings/sources/{username}?type={type}` | MAY (do not show the button if missing; platform operators only) |

`/mappings/sources/{username}` is a reverse lookup: it lists, and removes, every source pointing at the user **in any domain**. A domain profile must not grant it — pinning `{username}` to the caller's domain pins the target, not the owner of the records.

### User detail — Labels tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/users/{username}/labels` | MUST |
| "Create label" button | POST | `/users/{username}/labels` | MAY (do not show the button if missing) |
| "Edit label" form | PATCH | `/users/{username}/labels/{labelId}` | MAY (do not show the button if missing) |
| "Delete label" button | DELETE | `/users/{username}/labels/{labelId}` | MAY (do not show the button if missing) |

### User detail — Deleted messages tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Search deleted messages" button | POST | `/deletedMessages/users/{username}/messages` | MAY (do not show the button if missing) |
| "Restore messages" button | POST | `/deletedMessages/users/{username}?action=restore` | MAY (do not show the button if missing) |

Same than for team mailbox: if both are missing do not display the section...

### User detail — Team mailboxes tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Tab load | GET | `/users/{username}/team-mailboxes` | MUST |
| "Leave" button | DELETE | `/domains/{domain}/team-mailboxes/{mailbox}/members/{username}` | MAY (do not show the button if missing) |

### User detail — Message search tab *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Search messages" button | POST | `/users/{username}/mails?limit={limit}&offset={offset}` | MUST |

### User detail — Tasks section *(APPLICATION:"MAIL")*

Rendered by `user-tasks.tsx`. Every button of the panel gates on a pattern that
differs from the call it makes — see [Permission gates that differ from the call](#permission-gates-that-differ-from-the-call).

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Cleanup mailbox" button | DELETE | `/messages?user={username}&mailbox={mailbox}&olderThan={date}&useSavedDate` | MAY (do not show the button if missing) |
| "Tier user data" button | POST | `/users/{username}/data?tiering={tiering}` | MAY (do not show the button if missing) |
| "Provision templates" button | POST | `/users/{username}/templates?action=provision&from={sourceUser}&{params}` | MAY (do not show the button if missing) |

Note: the provisioning copies every message of a folder of the `from` user, whoever
they are: WebAdmin does not know the caller. In DOMAIN mode the profile scopes the source
like the target (`/users/%@{domain}/templates?action=provision&from=%@{domain}`, and
`/domains/{domain}/templates?action=provision&from=%@{domain}` for the domain task), and
the form refuses a source user outside the administered domain. Unscoped, a domain
administrator would copy the mailbox of a user of any other tenant into their own domain.

### User detail — JMAP settings section *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Section load | GET | `/users/{username}/jmap/settings` | MUST (do not show the section if forbidden) |
| "Save settings" form | PUT | `/users/{username}/jmap/settings` | MAY (do not show the form controls if missing) |

### User actions

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Rename user" button | POST | `/users/{username}/rename/{newUsername}?action=rename` | MAY (do not show the button if missing) |
| "Delete user data" button | POST | `/users/{username}?action=deleteData` | MAY (do not show the button if missing) |

Note: in DOMAIN mode the rename target is a user of the domain too: the rename moves the
delegations and forwards of the renamed user onto the target, so a target in another
domain would hand that account over. The profile scopes both addresses
(`/users/%@{domain}/rename/%@{domain}`), and the form refuses a new username outside the
administered domain.

### User detail — Calendar: Archive events *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Archive events" button | POST | `/calendars/{username}?task=archive` | MAY (do not show the button if missing)|

### User detail — Calendar: Republish common contacts *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Republish common contacts" button | POST | `/users/{username}/contacts?action=republish` | MAY (do not show the button if missing) |

### User detail — Calendar: Reindex contact autocomplete *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Reindex contact autocomplete for this user" button | POST | `/users/{username}/contacts/autocomplete?task=reindex` | MAY (do not show the button if missing) |

### User detail — Calendar: Calendars section *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Section load | GET | `/users/{username}/calendars` | MUST (hide the whole section if missing) |
| Event counter of each calendar | GET | `/users/{username}/calendars/{calendarId}/eventCount` | MAY (do not show the counters if missing) |
| "Create calendar" button (+) | POST | `/users/{username}/calendars` | MAY (do not show the + if missing) |
| "Edit calendar" button (pencil) | PATCH | `/users/{username}/calendars/{calendarId}` | MAY (do not show the pencil icon if missing) |
| "Public visibility" button (eye) | POST | `/users/{username}/calendars/{calendarId}/publicRight` | MAY (do not show the eye icon if missing) |
| "Invitees / delegation" button (users) | POST | `/users/{username}/calendars/{calendarId}/invitee` | MAY (do not show the users icon if missing) |
| "Export calendar" button (download, owned calendars) | POST | `/users/{username}/calendars/{calendarId}?action=export` | MAY (do not show the download icon if missing) |
| "Import events" button (upload, owned calendars) | POST | `/users/{username}/calendars/{calendarId}?action=import` | MAY (do not show the upload icon if missing) |
| Event counter refresh after an import | GET | `/tasks/{id}` (`/domains/{domain}/tasks/{id}` in DOMAIN mode) | MAY (the counter is then only re-read when the section is reopened) |
| Invitee email existence check | HEAD | `/users/{username}` | MAY |
| Owner email resolution (delegated/subscription) | GET | `/registeredUsers` (`/domains/{domain}/registeredUsers` in DOMAIN mode) | MAY (owner line hidden if missing) |
| "Delete calendar" button (trash) | DELETE | `/users/{username}/calendars/{calendarId}` | MAY (do not show the trash icon if missing) |

### User detail — Calendar: Address books section *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Section load | GET | `/users/{username}/addressbooks` | MUST (hide the whole section if missing) |
| Contact counter of each address book | GET | `/users/{username}/addressbooks/{addressBookId}/contactCount` | MAY (do not show the counters if missing) |
| "Create address book" button | POST | `/users/{username}/addressbooks` | MAY (do not show the button if missing) |
| "Edit address book" button (pencil, owned address books) | PATCH | `/users/{username}/addressbooks/{addressBookId}` | MAY (do not show the pencil icon if missing) |
| "Delete address book" button | DELETE | `/users/{username}/addressbooks/{addressBookId}` | MAY (do not show the button if missing) |
| "Public visibility" button | POST | `/users/{username}/addressbooks/{addressBookId}/publicRight` | MAY (do not show the button if missing) |
| "Invitees / delegation" button | POST | `/users/{username}/addressbooks/{addressBookId}/invitee` | MAY (do not show the button if missing) |
| Current sharees of a shared copy, read on the owner's address book | GET | `/users/{username}/addressbooks` (`{username}` = the owner) | MAY (the copy's own ACL is then listed) |
| "Export address book" button (owned address books) | POST | `/users/{username}/addressbooks/{addressBookId}?action=export` | MAY (do not show the button if missing) |
| "Import contacts" button (owned address books) | POST | `/users/{username}/addressbooks/{addressBookId}?action=import` | MAY (do not show the button if missing) |
| Contact counter refresh after an import | GET | `/tasks/{id}` (`/domains/{domain}/tasks/{id}` in DOMAIN mode) | MAY (the counter is then only re-read when the section is reopened) |

### User detail — Calendar: Booking links section *(APPLICATION:"CALENDAR" only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Section load | GET | `/users/{username}/booking-links` | MUST (hide the whole section if missing) |
| "Create booking link" button | POST | `/users/{username}/booking-links` | MAY (do not show the button if missing) |
| "Edit booking link" form | PATCH | `/users/{username}/booking-links/{publicId}` | MAY (do not show the button if missing) |
| "Delete booking link" button | DELETE | `/users/{username}/booking-links/{publicId}` | MAY (do not show the button if missing) |
| "Regenerate link" button | POST | `/users/{username}/booking-links/{publicId}/reset` | MAY (do not show the button if missing) |
| "Delete booked events" button | POST | `/users/{username}/booking-links/{publicId}?action=deleteEvents` | MAY (do not show the button if missing) |
| Owner email of a delegated calendar, in the calendar names | GET | `/registeredUsers` (`/domains/{domain}/registeredUsers` in DOMAIN mode) | MAY (the calendar name is then shown alone) |

### User detail — Calendar: registration *(APPLICATION:"CALENDAR" only)*

Shown when the user exists in Twake Mail but is not yet a registered calendar user. An address
that is not a registered user and has no account shows the "no account" state instead, without
registration.

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Registration status load | GET | `/registeredUsers` (`/domains/{domain}/registeredUsers` in DOMAIN mode) | MUST (hide the whole detail page if missing) |
| Account check, on page load | HEAD | `/users/{username}` | MAY (not gated: a refusal offers registration as before; a 404 of an unregistered address shows the "no account" state) |
| "Register user" button | POST | `/registeredUsers` (`/domains/{domain}/registeredUsers` in DOMAIN mode) | MAY (do not show the button if missing) |

### User quota explorer (inline component) *(APPLICATION:"MAIL")*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Search by occupation ratio" button (GLOBAL mode) | GET | `/quota/users?minOccupationRatio={min}&maxOccupationRatio={max}&limit={limit}&offset={offset}` | MUST |
| "Search by occupation ratio" button (DOMAIN mode) | GET | `/quota/users?minOccupationRatio={min}&maxOccupationRatio={max}&limit={limit}&offset={offset}&domain={domain}` | MUST |

---

## Mailing lists *(APPLICATION:"MAIL")*

### Mailing list list

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load (GLOBAL mode) | GET | `/mailingLists` | MUST |
| Page load (DOMAIN mode) | GET | `/mailingLists?domain={domain}` | MUST |
| "Create mailing list" form (GLOBAL mode) | PUT | `/mailingLists/{address}` | MAY (do not show the form if missing) |
| "Create mailing list" form (DOMAIN mode) | PUT | `/mailingLists/%@{domain}` | MAY (do not show the form if missing) |
| "Create mailing list" form (DOMAIN mode, lists sub-domain) | PUT | `/mailingLists/%@lists.{domain}` | MAY (do not show the form if missing) |
| "Delete mailing list" button (GLOBAL mode) | DELETE | `/mailingLists/{address}` | MAY (do not show the button if missing) |
| "Delete mailing list" button (DOMAIN mode) | DELETE | `/mailingLists/%@{domain}` | MAY (do not show the button if missing) |
| "Delete mailing list" button (DOMAIN mode, lists sub-domain) | DELETE | `/mailingLists/%@lists.{domain}` | MAY (do not show the button if missing) |

### Mailing list detail *("Show details" row)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Detail load (GLOBAL mode) | GET | `/mailingLists/{address}` | MUST |
| Detail load (DOMAIN mode) | GET | `/mailingLists/%@{domain}` | MUST |
| Detail load (DOMAIN mode, lists sub-domain) | GET | `/mailingLists/%@lists.{domain}` | MUST |
| "Add member" button (GLOBAL mode) | PUT | `/mailingLists/{address}/members/{member}` | MAY (do not show the button if missing) |
| "Add member" button (DOMAIN mode) | PUT | `/mailingLists/%@{domain}/members/{member}` | MAY (do not show the button if missing) |
| "Add member" button (DOMAIN mode, lists sub-domain) | PUT | `/mailingLists/%@lists.{domain}/members/{member}` | MAY (do not show the button if missing) |
| "Remove member" button (GLOBAL mode) | DELETE | `/mailingLists/{address}/members/{member}` | MAY (do not show the button if missing) |
| "Remove member" button (DOMAIN mode) | DELETE | `/mailingLists/%@{domain}/members/{member}` | MAY (do not show the button if missing) |
| "Remove member" button (DOMAIN mode, lists sub-domain) | DELETE | `/mailingLists/%@lists.{domain}/members/{member}` | MAY (do not show the button if missing) |
| "Add owner" button (GLOBAL mode) | PUT | `/mailingLists/{address}/owners/{owner}` | MAY (do not show the button if missing) |
| "Add owner" button (DOMAIN mode) | PUT | `/mailingLists/%@{domain}/owners/{owner}` | MAY (do not show the button if missing) |
| "Add owner" button (DOMAIN mode, lists sub-domain) | PUT | `/mailingLists/%@lists.{domain}/owners/{owner}` | MAY (do not show the button if missing) |
| "Remove owner" button (GLOBAL mode) | DELETE | `/mailingLists/{address}/owners/{owner}` | MAY (do not show the button if missing) |
| "Remove owner" button (DOMAIN mode) | DELETE | `/mailingLists/%@{domain}/owners/{owner}` | MAY (do not show the button if missing) |
| "Remove owner" button (DOMAIN mode, lists sub-domain) | DELETE | `/mailingLists/%@lists.{domain}/owners/{owner}` | MAY (do not show the button if missing) |

Note: the sidebar entry is gated on `GET /mailingLists` in GLOBAL mode and on
`GET /mailingLists?domain={domain}` in DOMAIN mode, the call the page then makes:
`GET /mailingLists` lists the lists of every domain and must not be granted to a
domain administrator. Likewise, in DOMAIN mode a list is only reached by an address of
the domain or of its `lists.` sub-domain (`/mailingLists/%@{domain}`,
`/mailingLists/%@lists.{domain}`): `/mailingLists/{address}` names the lists of every
tenant.

---

## Mail repositories *(APPLICATION:"MAIL", GLOBAL mode)*

### Repository list

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/mailRepositories` | MUST |
| "Create repository" button | PUT | `/mailRepositories/{encodedPath}?protocol={protocol}` | MAY (do not show the button if missing) |

### Repository detail

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Detail load — info | GET | `/mailRepositories/{encodedPath}` | MUST |
| Detail load — mail keys | GET | `/mailRepositories/{encodedPath}/mails` | MUST |
| "Clear all mails" button | DELETE | `/mailRepositories/{encodedPath}/mails` | MAY (do not show the button if missing) |
| "Reprocess all" button | PATCH | `/mailRepositories/{encodedPath}/mails?action=reprocess` | MAY (do not show the button if missing) |
| "Move all mails" button | PATCH | `/mailRepositories/{encodedPath}/mails` | MAY (do not show the button if missing) |
| Mail detail load | GET | `/mailRepositories/{encodedPath}/mails/{mailKey}` (Accept: application/json) | MUST |
| Extended view: size of each listed mail | GET | `/mailRepositories/{encodedPath}/mails/{mailKey}?additionalFields=messageSize` (Accept: application/json) | MAY (missing, the mails are listed without their size) |
| "Download mail" button | GET | `/mailRepositories/{encodedPath}/mails/{mailKey}` (Accept: message/rfc822) | MAY (do not show the button if missing) |
| "Reprocess mail" button | PATCH | `/mailRepositories/{encodedPath}/mails/{mailKey}?action=reprocess` | MAY (do not show the button if missing) |
| "Move mail" button | PATCH | `/mailRepositories/{encodedPath}/mails/{mailKey}` | MAY (do not show the button if missing) |
| "Delete mail" button | DELETE | `/mailRepositories/{encodedPath}/mails/{mailKey}` | MAY (do not show the button if missing) |

---

## Event dead-letter *(APPLICATION:"MAIL", GLOBAL mode)*

### Group list

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/events/deadLetter/groups` | MUST |
| "Redeliver all" button | POST | `/events/deadLetter?action=reDeliver` | MAY (do not show the button if missing) |

### Group detail

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Detail load | GET | `/events/deadLetter/groups/{group}` | MUST |
| "Redeliver group" button | POST | `/events/deadLetter/groups/{group}?action=reDeliver` | MAY (do not show the button if missing) |
| "Delete all group events" button | DELETE | `/events/deadLetter/groups/{group}` | MAY (do not show the button if missing) |
| Event rows of the page (type, user, mailbox) and "View JSON" | GET | `/events/deadLetter/groups/{group}/{insertionId}` | MAY (rows show the bare ID, no "View JSON") |
| "Delete event" button | DELETE | `/events/deadLetter/groups/{group}/{insertionId}` | MAY (do not show the button if missing) |

### Search by event ID

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Search by event ID" subsection | GET | `/events/deadLetter?eventId={eventId}` | MAY (do not show the subsection if missing) |
| "Group" narrowing input | GET | `/events/deadLetter?eventId={eventId}&group={group}` | MAY (do not show the input if missing) |

---

## Global quota *(APPLICATION:"MAIL", GLOBAL mode)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/quota` | MUST |
| "Edit limits" dialog: message count | PUT | `/quota/count` | MAY (the count row is not shown if PUT is missing) |
| "Edit limits" dialog: message count, emptied field | DELETE | `/quota/count` | MAY (a refusal is shown in the dialog) |
| "Edit limits" dialog: size | PUT | `/quota/size` | MAY (the size row is not shown if PUT is missing) |
| "Edit limits" dialog: size, emptied field | DELETE | `/quota/size` | MAY (a refusal is shown in the dialog) |
| "Remove global limits" button | DELETE | `/quota/size` | MAY (do not show the button if missing) |
| "Remove global limits" button, message count | DELETE | `/quota/count` | MAY |
| Report: users with specific quotas | GET | `/reports/quota/users?hasSpecificQuota` | MAY (do not show the section if missing)|
| Report: quota summary | GET | `/reports/quota/users/sum?hasSpecificQuota` | MAY (do not show the button if missing) |
| Global quota usage section open | GET | `/quota/sum` | MUST (do not show the section if forbidden) |

---

## Tasks

A left bar entry in both modes; the detail pattern differs, see the two snackbar sections below.

| Trigger | Verb | Pattern | MUST/MAY | Mode |
|---------|------|---------|----------|------|
| Page load | GET | `/tasks?{query_params}` | MUST | GLOBAL |
| Task detail load | GET | `/tasks/{id}` | MUST | GLOBAL |
| "Cancel task" button | DELETE | `/tasks/{id}` | MAY (do not show the button if missing) | GLOBAL |
| Task detail: name of the team calendar a calendar task worked on *(APPLICATION:"CALENDAR")* | GET | `/domains/{domain}/team-calendars` | MAY (the target is shown without its name) | GLOBAL |
| Task detail: name of the resource a calendar task worked on *(APPLICATION:"CALENDAR")* | GET | `/domains/{domain}/resources/{resourceId}` | MAY (the target is shown without its name) | GLOBAL |
| Task detail: name of the team address book a `domain-addressbook-import` task worked on *(APPLICATION:"CALENDAR")* | GET | `/domains/{domain}/team-addressbooks/{addressBookId}` | MAY (the target is shown without its name) | GLOBAL |

### Tasks page *(DOMAIN mode)*

The domain administrator's Tasks page never calls `GET /tasks`, which lists the tasks of
every domain, with their details. It lists the tasks of the domain through
`GET /domains/{domain}/tasks`: a task belongs to a domain when it worked on a user, a team
mailbox (team mailbox vault restore, team mailbox quota recomputation) or the domain
itself. WebAdmin filters that list by status only: the list filters it by type, and offers
no date filter. It starts the tasks of the domain, and is shown as soon as one of them, the
list, or the task detail (`GET /domains/{domain}/tasks/{id}`), is allowed:

| Trigger | Verb | Pattern | MUST/MAY | Mode |
|---------|------|---------|----------|------|
| Tasks of the domain *(APPLICATION:"MAIL")* | GET | `/domains/{domain}/tasks` | MAY (the list is not shown if missing) | DOMAIN |

Its "Cancel task" button is the one of the task details: `DELETE /domains/{domain}/tasks/{id}`.

The actions it starts:

- APPLICATION:"MAIL": the actions of *Domain detail — Tasks section* (`domain-tasks.tsx`): apply the signature templates, delete all data of the domain, provision the mailbox templates.
- APPLICATION:"CALENDAR": the actions of `calendar-domain-tasks.tsx` (delete all data, sync the domain members, republish the common contacts) and of `domain-address-book-counts.tsx` (count, export, import, clear and copy the contacts of the domain address books).

## Tasks snackbar *(GLOBAL mode)*

| Trigger | Verb | Pattern | MUST/MAY | Mode |
|---------|------|---------|----------|------|
| Task detail load | GET | `/tasks/{id}` | MUST | GLOBAL |
| "Cancel task" button | DELETE | `/tasks/{id}` | MAY (do not show the button if missing) | GLOBAL |
| Outcome toast of a task started from the console (rounds of 25 s) | GET | `/tasks/{id}/await?timeout={timeout}` | MAY (no outcome toast if missing) | GLOBAL |

## Tasks snackbar *(DOMAIN mode)*

| Trigger | Verb | Pattern | MUST/MAY | Mode |
|---------|------|---------|----------|------|
| Task detail load | GET | `/domains/{domain}/tasks/{id}` | MUST | DOMAIN |
| "Cancel task" button | DELETE | `/domains/{domain}/tasks/{id}` | MAY (do not show the button if missing) | DOMAIN |
| Outcome toast of a task started from the console (rounds of 25 s) | GET | `/domains/{domain}/tasks/{id}/await?timeout={timeout}` | MAY (no outcome toast if missing) | DOMAIN |

---

## Live metrics *(APPLICATION:"MAIL", GLOBAL mode)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/metrics` | MUST |

---

## Network channels *(APPLICATION:"MAIL", GLOBAL mode)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/servers/channels` | MUST |
| "Disconnect all" button | DELETE | `/servers/channels` | MAY (do not show the button if missing)|

---

## Mappings *(APPLICATION:"MAIL", GLOBAL mode)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/mappings` | MUST |
| "Add mapping" button | POST | `/mappings/address/{source}/targets/{destination}` | MAY (do not show the button if missing)|
| "Add mapping", Address type: source and destination checked against the accounts | HEAD | `/users/{username}` | MAY (not gated: refused, an existing account as source is no longer stopped, and the destination reads as not local) |
| "Remove mapping" button | DELETE | `/mappings/address/{source}/targets/{destination}` | MAY (do not show the button if missing)|
| "Remove alias mapping" button | DELETE | `/address/aliases/{userAddress}/sources/{aliasSource}` | MAY (do not show the button if missing)|
| "Remove forward mapping" button | DELETE | `/address/forwards/{userAddress}/targets/{targetAddress}` | MAY (do not show the button if missing)|
| "Remove group member" button | DELETE | `/address/groups/{groupAddress}/{memberAddress}` | MAY (do not show the button if missing)|
| "Add domain mapping" button | PUT | `/domainMappings/{fromDomain}` | MAY (do not show the button if missing)|
| "Remove domain alias mapping" button | DELETE | `/domainAliases/{destinationDomain}/sources/{sourceDomain}` | MAY (do not show the button if missing)|
| "Add regex mapping" button | POST | `/mappings/regex/{mappingSource}/targets/{regex}` | MAY (do not show the button if missing)|
| "Remove regex mapping" button | DELETE | `/mappings/regex/{mappingSource}/targets/{regex}` | MAY (do not show the button if missing)|

Group members are removed one at a time: `DELETE /address/groups/{groupAddress}` (without a member) returns 400, and `DELETE /address/groups` (with nothing) would wipe every Group mapping across all groups. Neither is used here. This is the recipient rewrite table only — the LDAP-backed TMail mailing lists are a distinct feature and are unaffected by this button.

---

## Cassandra *(APPLICATION:"MAIL", GLOBAL mode)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load — current version | GET | `/cassandra/version` | MUST |
| Page load — latest version | GET | `/cassandra/version/latest` | MUST |
| "Upgrade" button | POST | `/cassandra/version/upgrade/latest` | MAY (do not show the button if missing)|

---

## Resource locator *(APPLICATION:"MAIL", GLOBAL mode)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Search mailbox" button | GET | `/mailboxes/{mailboxId}` | MAY (do not show the button if missing)|
| "Search message" button | GET | `/messages/{messageId}` | MAY (do not show the button if missing) |

If both are missing hide the page

---

## Registered users *(APPLICATION:"CALENDAR")*

| Trigger | Verb | Pattern | MUST/MAY | Mode |
|---------|------|---------|----------|------|
| Page load | GET | `/domains/{domain}/registeredUsers` | MUST | DOMAIN |
| Page load | GET | `/registeredUsers` | MUST | GLOBAL |
| "Create user" button | POST | `/domains/{domain}/registeredUsers` | MAY (do not show the button if missing) | DOMAIN |
| "Create user" button | POST | `/registeredUsers` | MAY (do not show the button if missing) | GLOBAL |
| "Edit user" form | PATCH | `/domains/{domain}/registeredUsers?id={id}` | MAY (do not show the button if missing) | DOMAIN |
| "Edit user" form | PATCH | `/registeredUsers?id={id}` | MAY (do not show the button if missing) | GLOBAL |
| "Edit user" form: a changed e-mail checked against the accounts | HEAD | `/users/{username}` | MAY (not gated, like the "Register a user" dialog: refused, the changed e-mail reads "User not found" and Confirm stays disabled) | GLOBAL, DOMAIN |
| "Delete user" button | DELETE | `/domains/{domain}/registeredUsers?email={email}` | MAY (do not show the button if missing) | DOMAIN |
| "Delete user" button | DELETE | `/registeredUsers?email={email}` | MAY (do not show the button if missing) | GLOBAL |

---

## Unsent mails *(APPLICATION:"CALENDAR", GLOBAL mode)*

### Unsent mail list

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/unsentMails` | MUST |
| Mail detail (for list display) | GET | `/unsentMails/{id}` (Accept: application/json) | MUST |
| "Download mail" button | GET | `/unsentMails/{id}` (Accept: message/rfc822) | MAY (do not show the button if missing) |
| "Resend all" button | POST | `/unsentMails?action=resend` | MAY (do not show the button if missing) |
| "Delete all" button | POST | `/unsentMails?action=delete` | MAY (do not show the button if missing) |
| "Purge old unsent mails" task | POST | `/unsentMails?action=purge` | MAY (do not show the task if missing) |

Both bulk buttons carry the sender and recipient filters typed in the page, so
the task never covers more than what is being looked at.

The purge carries only `olderThan` (the retention, `30d` when left empty), never
the sender, recipient or limit of the page: the server refuses them on this action.
It is gated on its own `action=purge`, so that a profile may grant it, e.g. to a
periodic job, without granting the selective resend and deletion.

### Unsent mail detail

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Detail load | GET | `/unsentMails/{id}` (Accept: application/json) | MUST |
| "Resend mail" button | POST | `/unsentMails/{id}?action=resend` | MAY (do not show the button if missing) |
| "Delete mail" button | DELETE | `/unsentMails/{id}` | MAY (do not show the button if missing) |
| "Download mail" button | GET | `/unsentMails/{id}` (Accept: message/rfc822) | MAY (do not show the button if missing) |

---

## JMAP settings report *(APPLICATION:"MAIL", GLOBAL mode)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| Page load | GET | `/jmap/settings/reports` | MUST |

---

## Common tasks *(admin operations panel)*

### APPLICATION:"MAIL" tasks

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Run mailbox task" button | POST | `/mailboxes?{params}` | MAY |
| "Run message task" button | POST | `/messages?{params}` | MAY |
| "Run quota task" button | POST | `/quota/users?{params}` | MAY |
| "Report mailbox usage to Twake Workplace" button (GLOBAL mode only, mail usage module) | POST | `/quota/usage?action=report` | MAY |
| "Fix cassandra mappings" button | POST | `/cassandra/mappings?action=SolveInconsistencies&{params}` | MAY |
| "Cleanup JMAP uploads" button | DELETE | `/jmap/uploads?scope=expired&{params}` | MAY |
| "Blob garbage collection" button | DELETE | `/blobs?scope=unreferenced&{params}` | MAY |
| "Purge deleted messages" button | DELETE | `/deletedMessages?scope=expired` | MAY |
| "Reload certificates" button | POST | `/servers?reload-certificate` | MAY |
| "Cleanup old messages" button | DELETE | `/messages?mailbox={mailbox}&olderThan={date}&useSavedDate` | MAY |
| "Delete old tasks" button | DELETE | `/tasks?olderThan={days}day` | MAY |
| "Reposition system rights" button | POST | `/team-mailboxes?action=repositionSystemRights` | MAY |
| "Sync Twake spaces" button (GLOBAL mode only) | POST | `/spaces?action=sync` | MAY |
| "Reindex users" button | POST | `/users?{params}` | MAY |
| "Rebuild the space index" button (Twake Space extension) | POST | `/spaces?action=reindex` | MAY |
| "Purge team mailboxes of deleted spaces" button (Twake Space extension) | POST | `/spaces?action=purge` | MAY |
| "Send an email" button (dialog: compose, paste or load an `.eml`, sent as `message/rfc822`) | POST | `/mail-transfer-service` | MAY |
| "Report spam to Rspamd" button (GLOBAL mode only, Rspamd extension of James) | POST | `/rspamd?action=reportSpam` | MAY |
| "Report ham to Rspamd" button (GLOBAL mode only, Rspamd extension of James) | POST | `/rspamd?action=reportHam` | MAY |

Note: Hide tasks button that are not allowed

### APPLICATION:"CALENDAR" tasks *(calendar only)*

| Trigger | Verb | Pattern | MUST/MAY |
|---------|------|---------|----------|
| "Import LDAP users" button | POST | `/registeredUsers/tasks?task=importFromLDAP` | MAY |
| "Sync domain members" button | POST | `/addressbook/domain-members?task=sync` | MAY |
| "Reindex calendar events" button | POST | `/calendars?task=reindex` | MAY |
| "Reindex contact autocomplete (all users and domains)" button | POST | `/contacts/autocomplete?task=reindex` | MAY |
| "Archive calendar events" button | POST | `/calendars?task=archive` | MAY |
| "Schedule alarms" button | POST | `/calendars?task=scheduleAlarms` | MAY |
| "Add missing user fields" button | POST | `/registeredUsers?action=addMissingFields` | MAY |
| "Republish all common contacts" button | POST | `/contacts?action=republish` | MAY |
| "Prune calendar and address book sync change logs" button | POST | `/syncChanges?action=prune` | MAY |

Note: Hide tasks button that are not allowed
