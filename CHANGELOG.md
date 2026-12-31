# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)

## [Unreleased]

### Upgrade instructions

- Geolocation of client IPs on the network channels map is now opt-in: set an https `GEOIP_URL` in `env.js` to enable it. Client IPs are no longer sent in clear text to ip-api.com.
- Regenerate the `webadmin-proxy` profiles of domain administrators (DOMAIN mode) and redeploy them. They are stricter: a profile granting nothing now denies every call, and domain alias writes, `copyFrom` and the Twake Space sync are no longer granted to domain administrators. Aliases, renames and template provisioning are pinned to the administrator's own domain, and the global `/registeredUsers`, `/tasks` and `/mailingLists` routes are never granted. The reverse mapping lookup `/mappings/sources/{user}`, which lists and removes the mappings of every domain pointing at a user, is no longer granted either. Every generated DOMAIN profile now carries this deny and the template-provisioning rules itself, because webadmin-proxy's own `functional-admin-mail-baseline.json` still grants the reverse lookup and template provisioning from a user of any domain (the vendored copy's rules only apply through a `file://` include of that copy). DOMAIN profiles generated before this fix (#803) must be regenerated.
- Rebuild the Docker image with `docker build --pull --no-cache`: the serve image applies Alpine security updates (libxslt, busybox, OpenSSL CVEs), and a cached `apk upgrade` layer would bring back the packages of the day it was built (#863).
- Regenerate and redeploy the `webadmin-proxy` profiles generated before the denials listed under Security (mailbox triage, mailbox and mail repository names holding a slash, mailbox restore, user mailbox cleanup, mapping sources, calendar resources, renamed team mailbox old address): the older ones still let those calls through (#1008, #1016, #1033, #1034).
- Regenerate and redeploy the profiles of domain administrators once more: on webadmin-proxy 1.2.1 those reusing a baseline let account, domain and quota writes through. A `.questions` file reusing a platform operator profile in DOMAIN mode must choose a tenant baseline.
- Revoke a paid geolocation key set in `GEOIP_URL`: `env.js` is public. Point it to a relay that adds the key.

### Added

- Destructive confirmations are red, name their verb, open with the focus on Cancel and can require typing DELETE (#412).
- Task Run buttons show their risk (safe, "Modifies data", "Deletes data") in green, orange or red. Task parameters are labelled in plain language with help, units and optional marks (#416, #417).
- Common Tasks are grouped by purpose, each with a description and a filter. Their dialogs are titled after the task, and archiving warns that every event will be moved while no criterion is set (#418, #422, #439).
- Every task is named in plain words in toasts, the Tasks list, the task page and the cancel dialog. Calendar tasks show their user, domain, team calendar or resource (#440, #447, #499).
- Started tasks are followed to the end: a toast reports their status, duration and a link to their details on any page (#440).
- The task page shows a readable summary that refreshes while the task runs (#414, #467, #498).
- The Tasks list follows running tasks by itself, with status chips and counts, a type picker by task name, folded date filters and filters kept in the URL (#480).
- Detail pages have a title, a breadcrumb back to the parent list and a sticky bar with Expand all / Collapse all. Sections remember whether they are open (#425, #428, #445).
- The user page has a summary strip (quota, mailboxes, aliases, forwards, vacation) and a clear "Address without account" state. The calendar user and domain pages get the same strip, and domain pages link to their users (#415, #433, #436, #451).
- Calendar and address book rows show who they are shared with. Shared items say where they come from, and removing them reads "Remove" (#429, #446).
- Registered Users link to the user pages, and both lists explain how they differ (#426).
- Domain pages show resource administrators and team calendar members (#449).
- Health Check is a triage page with an overall banner, causes shown and problems first. UnsentMails links to Unsent Mails (#413).
- Pages without data explain themselves: an empty Event Dead Letter, empty repositories and unavailable features (Mailing Lists, Live Metrics) (#420, #421).
- Event dead letters are readable and can be redelivered from their group page (#434).
- Mail Repositories gets one toolbar line, repository descriptions and repositories holding mails first (#438).
- Quota limits (message count and size) are edited together in one prefilled modal. Each level and the source of the applied limit are shown (#437, #443).
- Every local address links to its user page (#435).
- User fields suggest matching users from three typed characters (#460).
- Forwards ask whether to keep a copy in the mailbox and warn when mail is only forwarded (#431).
- Deleting a domain tells what it still holds and asks for typed confirmation. It also removes the domain's aliases (#432, #457).
- Creation and add actions open a modal that keeps typed values and shows refusals in the dialog. This covers domains, registered users, mappings, mailing lists, mailboxes, aliases, forwards, delegations, labels, identities, team mailboxes and folders, resources, calendars and address books (#456, #473).
- The sidebar is grouped into Monitoring, Accounts and addresses, and Maintenance, including for domain administrators (#442, #483).
- Users and Domains lists are compact and counted. Registered users get the same layout (#444).
- Common Tasks can run the Twake Space reindex and purge tasks. Team mailboxes show, bind and sync their Twake space (#550, #551, #552).
- Warnings before adding a team mailbox member or extra sender from another domain. Folder names with an empty hierarchy part are refused (#547, #548, #549).
- Regex mappings explain the RE2 limits and warn while typing.
- The calendar Delete user data dialog supports the `DavDomainMemberDeletionTaskStep` step (#591).
- The calendar Delete user data dialog suggests the side service deletion steps, `BookingLinkDeletionTaskStep` included, and the user page is read again once the deletion ended (#856).
- The calendar Delete user data dialog suggests `UserConfigurationDeletionTaskStep`, `SecretLinkDeletionTaskStep` and `UnsentMailDeletionTaskStep`, and its confirmation says the user's settings, the secret links of their private ICS feeds and the unsent mails they sent are deleted, and that they leave the recipients of the other unsent mails (#920).
- The calendar Delete user data dialog suggests `DavSyncChangeLogDeletionTaskStep`, and its confirmation says the sync change logs of the user's calendars and address books are deleted (#941).
- The calendar Delete user data dialog suggests `ContactAutocompleteDeletionTaskStep`, and its confirmation says the user's contact autocomplete data is deleted (#1052).
- The mail Delete user data and Rename user dialogs suggest the James and TMail steps, `SieveUserDeletionTaskStep` and `SieveUsernameChangeTaskStep` included. The deletion confirmation says the Sieve scripts and Sieve quota are deleted, and the rename dialog says how the Sieve scripts, the active script and the Sieve quota merge into the existing account (#1024).
- The delete confirmation for a registered user states that their calendar delegations are revoked (#590).
- Calendar resources: all 40 icons of the side service are available (#409).
- Domain contacts explain the two address books (#452).
- Domain settings name the system default and explain each setting (#448).
- Message Search and Signature Templates say up front when the server does not provide them, instead of showing a raw error or an empty list; the "Apply signature templates" domain task is then disabled with the reason (#651).
- Common Tasks: a "Send an email" task sends a plain text message or a pasted or loaded .eml through WebAdmin, after checking its From and recipient addresses (#730).
- Team mailbox page: a "Restore all deleted messages" action for its vault, replacing the criteria and per-message Restore that never filtered anything (#737).
- Domain Tasks (Mail): the page lists and opens the team mailbox tasks of the domain, such as the vault restore and the quota recomputation (#736).
- Reindexing a user has an optional "force" box (#725).
- Domain Contacts and Explore User Quota mark team mailboxes with a "Team mailbox" badge linking to their page (#735, #747).
- Domain settings: a line under User search mode describes the effect of the picked mode on the Domain members address book, and a "Reapply access rule" action applies the stored mode again (#834).
- Mail domain page: a DKIM section shows the DNS record to publish (copyable), configures or rotates the key (generated by the server or your own PEM key, between 1024 and 4096 bits) and deletes it. It reads "not available on this server" for older backends (#867, #869).
- Team mailbox: mail reception and remote mail reception are shown and can be toggled (#870).
- Team mailbox members: the read-only Reader role can be given, next to Member and Manager (#868).
- Calendar domain page: a Team Address Books section lists the address books the domain owns (name, description, visibility, contact count, members), creates, edits, deletes, exports and imports them, publishes them to the users of the domain and manages their members. A contact import into a team address book is named after it in the tasks (#983).
- Delegated Users: each delegatee shows whether they send as the user or on behalf of them, and it can be changed per row or when adding. The console reports when an older server ignored a restriction to sending on behalf, and offers to remove the delegation (#890, #893, #908, #909).
- Unsent Mails: a "Purge old unsent mails" task deletes, without sending them, the unsent mails older than a retention (30d by default, at most 36500 days) (#919, #923).
- Common Tasks: a safe "Report mailbox usage to Twake Workplace" task, under consistency repair, reports the size usage of every user and team mailbox to the Twake Workplace quota service (#932, #936).
- Calendar Common Tasks, Cleanup: a "Prune calendar and address book sync change logs" task deletes the sync changes older than the side service's retention (#933, #937).
- Common Tasks, Server: "Report spam to Rspamd" and "Report ham to Rspamd" train Rspamd from the mailboxes (#939).
- Global mode: an address matching no page shows a "Page not found" page naming it, with a link back to Health Check, instead of an empty content area (#958).
- Team mailboxes: a Rename action on each row of the list and on the team mailbox page. Its dialog checks the new name like the creation, previews the new address, states the consequences and can add the alias old -> new (#999, #1005).

### Changed

- The main calendar reads "Main calendar" instead of "#default", including in exported file names (#427).
- The French wording for mappings is "Réécriture d'adresse".
- Mailing lists, event dead letters and other triage pages share the same toolbars, empty states and hover highlighting.
- Pagination disappears when everything fits on one page (#419).
- Mail repository downloads release their memory once the file is saved (#489).
- Domain administrators' deletion and rename dialogs follow the stricter profiles above.
- Counts use real plurals in every language instead of "(s)" (#535, #593).
- Tier user data marks its retention period as required.
- Blob garbage collection and Purge Deleted Messages are marked "Modifies data" and ask for a confirmation instead of a typed word.
- The cancel-task confirmation reads "Keep running" / "Cancel task".
- User page: Disconnect all looks and reads like the global one, with a confirmation naming the user (#667).
- Delete user data states that the mail delegations from and to the user are removed (#723).
- Rename user explains that the existing target account keeps its own labels on a keyword collision and its rate limits (#732).
- Domain Contacts: the contact of a team mailbox cannot be deleted, and a server refusal is reported without removing the row (#735).
- Labels and JMAP settings: the size limits of the server are checked while typing, with a counter near the limit (#734).
- Mail repositories: the reprocess dialogs explain the processor, suggest the existing mail queues and warn when the typed queue is unknown. A cleared processor reads "Empty: each mail's own state" (#726, #727, #748).
- Mail repositories: the Extended view shows the size of each mail (#778).
- Tasks: the resend of a single unsent mail is named "Resend unsent mail" and links to its mail, and the counters and fields of the unsent mail resend and deletion tasks are labelled (#841).
- Tasks: the counters of event dead letter redeliveries are labelled, and the group is shown as the target of the task, linked to its dead-lettered events (#845).
- Address book Sharing: a refusal from the server is shown in the dialog, which keeps the staged changes (#860).
- Calendar event archival: the texts say that only the main calendar is archived and the other calendars are left untouched (#820).
- Health Check: the "Checked at" time is formatted like the Tasks "Updated at" time (#810).
- Mail downloads follow a profile granting the mail as JSON only: the download buttons of mail repositories and unsent mails are shown only when the raw mail can be downloaded (#916).
- Booking links: a team calendar is named after its domain (#899, #914).
- User page Mappings: the forward of a user to itself is shown as "Forward (copy kept)", and "Remove all Forward sources" warns that the user will no longer receive their own mail (#903, #911).
- Domain address book import: a missing address book is created by the first import, the counter is refreshed once the import task is over, a file without contact is refused, and an unknown domain is reported as such (#891, #892).
- Team mailbox extra senders and folder Extra ACL: an address with no account is named "not an existing user" in the add dialog, which keeps the typed address and disables Add until it changes (#951, #953).
- Team mailbox Add member: an address with no account is named "not an existing user" in the dialog, which keeps the typed address and role and disables Add until it changes (#1023, #1026).
- Unsent Mails: resending a mail announces the task with the shared task toast (#959).
- Domain contacts Clear and Copy users: a refusal is shown in the dialog with the server message, typed values kept, instead of a toast that vanished (#955).

### Fixed

- A task that ended meanwhile is no longer reported as cancelled.
- Removing a calendar or an address book shared by another user from a user revokes the share: the owner's row no longer counts that user (#751).
- Adding a regular expression mapping on an existing account is refused like an address mapping: its mail would be rewritten (#674).
- Creating a mailbox that already exists says so instead of "created" (#455).
- Fractional message counts in quota limits are refused (#454).
- Removing a user's last forward also removes the self-forward kept for the copy (#464).
- Invalid addresses read "Invalid username" or "Invalid address" instead of "User not found" or "Address without account" (#461, #494).
- The Escape key closes an open suggestion or icon list before the dialog (#460, #475).
- The `lang` attribute of the page follows the interface language (#474).
- Calendar resource edit refuses a blank name and keeps an icon the console doesn't know (#409, #553).
- Registered Users search finds a full name such as "Emma QA" (#410).
- Team calendar Members closes after a successful Apply (#476).
- Mail repository Extended view and Explore User Quota are readable on phones (#525, #526, #609).
- Touch screens: tooltips open on tap and the navigation sheet has a Close button (#530, #531, #592).
- Focus returns to the button that opened a dialog.
- Icon buttons in rows are named after the item they act on (#492).
- A load error on Mailing Lists replaces the list (#610).
- The channel grid sort is consistent (#625).
- Task page Details drop empty unlabelled lists (#612).
- Creating a domain that already exists says so instead of announcing its creation (#655).
- Adding a team mailbox, a domain alias or a user alias that already exists says so instead of announcing its addition (#680).
- Mail repositories: with a filter active, the total and the pagination count the matching mails instead of the whole repository (#679).
- Mail repositories: each per-mail button and confirmation names its mail (#678).
- Row buttons of team mailbox members, labels, JMAP identities and domain contacts are named after their item (#658).
- Deleted Message Vault: Restore is disabled when the last search found no message (#665).
- Delete user data and Rename user: a blank "Resume from step" is ignored, a padded one is trimmed, and the Command preview encodes special characters like the request sent (#676).
- A deleted calendar resource says so and no longer offers Edit or administrator changes (#677).
- Task Run tooltips open below the button when there is no room on the left, e.g. on a phone (#661).
- Long addresses under Mappings on the user page wrap instead of overflowing a phone screen (#681).
- Touch targets: the Close button of dialogs and sheets and the sticky bar actions on a phone are bigger (#657, #682).
- Screen readers announce the consequence of a confirmation along with its question (#653).
- Escape closes the open dialog instead of the toast it raised (#673).
- Explanations for disabled Search messages, unavailable tasks and the "domain not managed" badge also show on touch screens (#654).
- French: the command label of task dialogs reads "Commande :" (#663).
- Reindexing an unknown user reports that the user does not exist instead of creating no visible task (#725).
- Quota occupation of a zero limit shows 0 or 100% instead of NaN (#724).
- Adding a mapping from a domain to itself is refused before sending (#729).
- Team mailbox folders: system folders (INBOX, Sent, Trash, Outbox, Drafts, Templates) show a badge and cannot be deleted, and folder names starting with `#` are refused (#738).
- Tier user data refuses a zero retention period and says when the user does not exist (#733).
- Mail repositories: creating a repository requires a protocol (#728), refuses the path of an existing repository (#746) and a malformed path (#776).
- Mail repositories: a repository page opened without its size no longer reads "Total: 0" without pagination (#742), and a repository whose name contains an encoded slash opens the right one (#777).
- Rate limits: an invalid limit is reported under the field and Save is disabled (#722).
- Delegated users: adding a user already delegated is refused instead of announcing an addition (#750).
- Team mailbox Add member: an existing member is reported, and the button becomes "Change role" with the other role (#749).
- Booking links: "Remove all rules" is only offered on a link with rules (#752).
- Creating a mailbox or team mailbox named "." or ".." is refused (#744).
- Users: the counters of a cleared mailbox and the quota refresh once the task ended or the mailbox is deleted (#741, #781).
- Remove buttons of extra ACL, extra senders, calendar admins and delegated users are named after their row (#745, #780).
- Long addresses, setting values and calendar or address book descriptions wrap instead of widening the page (#754, #779, #782).
- Mappings: the removal dialog uses one verb and a lower-case type (#771).
- Users: a domain filter that is not managed is shown as selected, labelled "domain not managed" (#772).
- Domains: an unknown domain says so with a way back to Domains instead of rendering its page (#773).
- Domain Contacts follows the team mailboxes created or deleted on the page (#774).
- Tasks: a page beyond the last one comes back to the last page (#775).
- Users: only the user's own main calendar reads "Main calendar", not any calendar named "#default" (#783).
- Health Check: an answer listing no component is shown as an error instead of "all healthy" (#784).
- The "Resume from step" help is read with its field by screen readers (#785).
- Provision templates: only a source in the target's domain and a `Templates` folder or sub-folder are accepted (#801).
- Calendar domain admins: only users of the domain can be added (#800).
- Unsent mail detail and Resource page: long addresses, names and descriptions wrap instead of overflowing a phone screen (#812, #816).
- Calendar domain page: an unknown domain says so with a way back to Domains instead of rendering its page (#818).
- Calendar user page: an address without account is told as such and cannot be registered, and the Edit registered user dialog checks a changed e-mail (#811).
- Edit registered user: the address of another registered user reads "Already registered" and Confirm stays disabled (#840).
- Deleted Message Vault: each row Restore button names its message (#813).
- Mail Repositories: an empty repository says in its row why Reprocess, Move and Clear are disabled (#817).
- Mail repository pages bring an out-of-range `?page=` back into range, in the basic and the Extended view (#847).
- Mail repository basic view: View JSON and (MIME) are named after their mail (#846).
- Tasks sorted by Type: Trash and Spam cleanups are ordered by the name the list displays (#815).
- Tasks: an empty list without filter reads "No tasks yet." (#849).
- Task dialogs refuse a rate that is not a whole number above 0 and an "older than" that is not a positive duration, instead of creating a failing task (#844).
- User page: a name without domain that is no account reads "Invalid address" (#848).
- Mappings: removing a Domain alias row removes it from the aliases of its domain instead of leaving it in place (#843).
- Domains import: a domain is counted once whatever its case (#839).
- Booking links: the calendar of a link on a delegated resource calendar is found and named, and a calendar that cannot be booked is flagged instead of "Calendar deleted" (#838).
- Unsent Mails: resending a mail that no longer exists says so and starts no task (#857).
- Team calendar Members dialog: each remove button names its member (#842).
- Create calendar: the calendar gets the default colour its dialog shows instead of grey (#819).
- Calendar Delegation and address book Sharing dialogs: each remove button names its invitee (#884, #885).
- Global quota: the limits of users with specific quotas wrap under the address on a phone instead of breaking it (#882, #887).
- Mobile: tapping the entry of the current page closes the navigation sheet (#883, #886).
- Mappings: removing a source's last forward removes its kept copy too (#656, #897).
- No-match messages wrap a long search term instead of making the page scroll sideways (#901, #912).
- Domain Contacts: "Create contact" refuses an address that is already a contact instead of silently replacing its names (#900, #913).
- Dialogs: when the action removes the button that opened the dialog (deleting a calendar or a row), the focus goes to a neighbouring control instead of being lost (#904, #910).
- Add delegated user and Add member: an input that is no valid user name is no longer also flagged as another domain (#906, #907).
- User page quota chip: takes the message-count limit into account, so a mailbox full by its message count no longer reads green or "Unlimited" (#902, #905).
- Calendar resources: an unknown resource id no longer breaks the Calendar Resources of the domain until a page reload (#944, #949).
- Numbered list rows are read with spaces between their number, name, description and chips by screen readers (#946, #947).
- Domain contacts import: a 404 from the server is titled with the server message (#945, #948).
- Add delegated user and Add member: the other-domain warning no longer pushes the fields and the Add button down while it is shown (#963, #966).
- Tier user data: a fractional or negative retention period reads "Enter a whole number of at least 1 for the retention period." (#961, #968).
- User page quota chip: message counts are formatted in the UI language (#964, #965).
- Calendar resources: only users of the resource's domain are accepted as creator and administrators, as the side service requires (#957, #972).
- Reprocess all mails: the maximum number of mails and the retries to skip are checked on the field (#962, #967).
- Booking links: a duration above 2147483647 minutes is refused on the field instead of after Create or Save with a raw server message (#960).
- Delete domain: the team mailboxes the domain still holds are counted, named in the consequence and require the typed confirmation, instead of the domain being called empty (#956).
- Add team mailbox: names the server refuses are refused while typing, with a limit of 190 characters and a counter (#979, #980).
- Team calendar Members dialog: a user of another domain is refused instead of being accepted and failing the whole batch on Apply (#1017).

### Security

- The profile editor ships the updated mail baseline of webadmin-proxy, which withholds from every tenant profile the domain-wide data wipe, the creation and removal of the domain, the creation, overwrite and deletion of accounts (a `PUT /users/{user}?force` reset the password of any user of the domain) and the quota routes setting both limits at once. A domain profile answering yes to the domain data wipe now grants it with an explicit rule before the include. New generator tests check that a read-only tenant profile refuses every quota write, account write, domain wipe and template provisioning.
- Domain administrators can no longer rename users into another domain, add aliases of another domain, copy another tenant's address book, provision templates from another tenant, or read other tenants' mailing lists.
- Domain administrators can no longer run platform-wide tasks through the mail baseline profile: `POST /messages` is denied, and only `DELETE /messages?user=…` and `GET /quota/users?domain=…` remain granted, so the triage, SolveInconsistencies and RecomputeCurrentQuotas tasks are out of their reach (#643).
- A profile granting nothing now denies every call instead of allowing everything.
- A GET rule now also covers HEAD in the proxy resolver.
- Leaflet is bundled instead of loaded from unpkg. The CSP no longer allows unpkg, and geolocation answers are shown as text (GHSA-wgch-mmfq-r383).
- nginx sends `X-Content-Type-Options: nosniff` on every response.
- npm audit fixes: minimatch (GHSA-g3hv-75wg-m249) and follow-redirects (GHSA-mrwp-f3q8-3g9p).
- The Docker image applies Alpine security updates (#632).
- Without SSO, the WebAdmin token is kept in sessionStorage for the tab only, no longer 7 days in a cookie, and the sidebar offers Logout to forget it (#684). Operators sign in again in each new tab.
- Domain administrators can no longer use the reverse mapping lookup, which listed and removed other tenants' aliases, forwards and groups (#786).
- Generated DOMAIN profiles that refuse team mailbox quota edits also refuse `PUT …/quota/limit`, which sets both limits at once (#805).
- nginx hides its version and sends a `Referrer-Policy: strict-origin-when-cross-origin` header (#768).
- Generated profiles that refuse "Empty a mailbox" also deny the per-user mailbox triage, and DOMAIN profiles reusing a baseline deny writing the signature templates and the contacts of the domain; regenerate DOMAIN profiles to get these denials (#995).
- Generated profiles now deny every refused call, even those the vendored baseline already denies and those the proxy's own copy of the baseline grants. The denials cover mailbox names and mail repository paths holding a slash, and refusing to delete every mailbox also refuses their restore.
- A refused user mailbox cleanup is denied on the user alone: `DELETE /messages?user=…&olderThan=…` could reach the baseline's grant for the messages of a user of the domain (#1007, #1008).
- A refused "Delete mapping sources" is denied over a mail baseline in GLOBAL mode, where the proxy's own copy grants the route (#1015, #1016).
- Calendar DOMAIN profiles only list the legacy calendar resources: they deny creating, changing and deleting resources through `/resources`, which the proxy's calendar baseline granted for every verb (#1028, #1033).
- Calendar DOMAIN profiles deny writing domain aliases (`PUT`/`DELETE /domains/{domain}/aliases/{source}`): the answer told a domain administrator whether another domain is hosted. Regenerate and redeploy them.
- Refusing "Add an alias" also refuses keeping a renamed team mailbox's old address, which granted the same call; the generator now warns when a refusal is overridden by another answer (#1027, #1029, #1032, #1034).
- The Docker image re-applies the Alpine security updates whenever Alpine publishes one, even on a cached build (busybox CVE-2026-124747 and CVE-2026-38754) (#1030, #1031).

## [1.0.12] - 2026-10-22

### Changed

- Global quota: the users with specific quotas and the aggregated extra quotas reports are now collapsed sections fetched when opened, so they no longer block the display of the page; they are hidden when the profile does not grant their report endpoint (ISSUE-407)
- Health check: the cards of each section are sorted by component name (ISSUE-403)

### Fixed

- Common Tasks: the Trash and Spam cleanup tooltips show the command of their dialog (ISSUE-402)
- Confirm task: a stray "0" is no longer displayed for a task without parameter (ISSUE-404)

## [1.0.11] - 2026-10-22

### Upgrade instructions

- To sign in against an OpenID provider served over plain http (for example a local demo), set `SSO_ALLOW_INSECURE_REQUESTS: "true"` in `env.js`. It is off unless set to the literal `"true"` (#231)

### Added

- Domain and global quota: remove the size limit, with a "Reset to global default" action on a domain quota and a "Remove size limit" action on the Global Quota page (#185)
- Mobile: a menu button opens the sidebar below 768 px, and the sidebar closes after choosing an entry (#154, #202)
- Address Books: the system address books ("My contacts", "Collected contacts") are labelled with a "System" badge and can no longer be edited or deleted (#309)
- Address Books: the Sharing dialog lists the existing sharees, including those of the owner's book from a shared copy, and shared books are named after their source with a link to their owner (#276, #270, #398)
- Booking links: links whose calendar was deleted are flagged "Calendar deleted", inactive links read "Inactive", and availability rules ending before they start or in an unknown time zone are flagged (#358, #364, #359)
- Health Check: each component card writes out its status ("Healthy", "Degraded", "Unhealthy") and the cards are readable (#369, #246)
- Domain Tasks: the Provision templates and Delete all users data dialogs preview the curl command (#354)
- User Tasks: every confirmation dialog previews the WebAdmin call it makes (#332)
- Common Tasks: the Run tooltips show the command with its default parameters (#378, #397)
- Tasks: a single "Task created" toast with a link to the task is shown whenever a task is created (#373)
- Empty-state messages when no user, domain, registered user, unsent mail or mail matches (#175, #204, #305, #324, #355)
- Event Dead Letter: an unknown event ID is reported as not found (#345)
- Task page: cancelling a task asks for confirmation (#351)
- Forms can be submitted with Enter (create mail repository, labels, identities, booking links) (#370)
- Sizes and percentages are formatted in the UI language (#287, #333)
- Keyboard and screen reader accessibility improvements: labelled fields and icon buttons, keyboard-reachable details and help, focus returned after closing dialogs, current page exposed in the sidebar, readable toasts (#117, #139, #149, #166, #169, #180, #181, #183, #184, #205, #206, #208, #210, #212, #233, #234, #243, #248, #254, #274, #280, #340, #346, #350, #353, #357, #365, #367, #393, #394)

### Changed

- Tasks: the whole list is sorted, not only the current page, and is fetched once when the filters are applied (#285, #352)
- Tasks: the end date of failed and cancelled tasks is shown, statuses are translated and task details are displayed as returned by WebAdmin (#325, #344, #241, #219)
- Tasks list: header aligned with rows, rows stacked on phones with full type and dates (#200, #242)
- Error toasts show the WebAdmin message instead of the raw Axios error, printed once (#150, #308, #335, #273)
- Task dialogs stay open until WebAdmin accepts the request, keeping the typed values on failure (#244, #201, #307)
- Dialogs: required fields are reported in place and long words wrap so the buttons stay inside (#141, #337)
- Calendar: documentation links point to the twake-calendar side-service WebAdmin documentation (#265)
- Registered Users: adding a user asks for firstname and lastname, and flags users already registered (#343, #271, #362)
- Domain Admins: only existing users who are not yet admins can be added (#272, #311)
- Delegated users and team mailbox members, extra senders and extra ACL: self-delegation is refused and unknown accounts ask for confirmation (#187, #288)
- Sharing and Delegation: the owner cannot be added as sharee and DAV errors are readable (#264)
- Edit label: the colour cannot be cleared and the current colour is kept (#148, #372)
- Rename user dialog labels the current username and requires the new one (#142)
- Mail repositories: confirmations name the repository (#177)
- Signature templates: Save changes is only shown when the list differs from the saved one (#396)
- Mail repository: the Extended view opens on the mails of the current page (#384)
- Team mailbox folders: the team mailbox root is hidden from the folder list (#211)
- Phones: layouts of list, detail and dialog pages no longer overflow the screen (#129, #147, #162, #189, #303, #306, #318, #341, #348, #361, #375, #283)
- Booking links: the duration can be emptied and retyped, and values below 1 are refused (#315)
- Calendars: the main calendar of a user cannot be deleted, and the colour of calendars is validated (#312, #314)
- Booking links and calendar resources: delegated calendars are named after their owner, resource calendars are no longer offered to their administrator, and resources without a name are tolerated (#399, #275, #316)
- User Address Books: Sharing and visibility are hidden on read-only shared address books (#339)
- Vacation, Explore User Quota, Rate limits, Event Dead Letter and Common Tasks reject invalid values (#178, #291, #347, #144, #245, #151)
- Deleted Message Vault: Search and Restore are blocked while a criterion is incomplete (#342, #356)
- Booking links: the calendar list is refreshed when the section is expanded (#317)
- User detail: every mapping-related section refreshes after a change, and leaving a team mailbox refreshes Allowed From Headers and JMAP Identities (#179, #336)
- Unsent Mails: bulk actions require complete addresses and filters match them exactly (#269)

### Fixed

- Vacation: From/To dates are displayed in the browser time zone (#138)
- Hardcoded English strings are translated (#139, #214, #400, #371, #376, #377)
- Tier user data: the duration is prefilled with 30 days (#140)
- Per user reindexing: the toast counts planned tasks and errors correctly (#145)
- Domain mapping removal uses the right route (#153)
- Domain resource usage no longer blanks the console on an unexpected answer (#157)
- Common tasks: malformed URLs for mapping, JMAP uploads and blob GC tasks fixed (#156)
- Mail repositories: moving mails to another repository, reprocessing, and opening repositories whose path contains a space now work (#155, #177, #290)
- Event Dead Letter: the group total and pagination are computed from its events, and the redeliver limit and maxRetries are sent (#191, #203)
- Tasks: the Cancelled / Cancel Requested filters work (#152)
- Live Metrics shows load errors and empty states (#146)
- Common tasks: the Run error toast is titled correctly and the tooltips no longer cover the previous Run button (#214, #360)
- Users: the domain filter is sorted, and paging restarts at page 1 when a previous filter is revisited (#176, #213)
- User detail: the page is remounted when navigating to another user (#268)
- Booking links: rule count is pluralized correctly (#267)
- Load errors follow language changes (#199)
- User mappings name source types with a translated label (#198)
- Exports show the WebAdmin message when a blob request fails (#273)
- Health Check shows the components when WebAdmin answers 503 (#386)
- Mail repository Extended view shows the repository path again (#349)
- Calendar Resources: a resource with an unknown icon no longer renders a broken image (#316)
- Address Books: no ghost row when the same book is listed twice (#363)
- Delete User Data in the calendar console suggests a calendar step (#266)

### Security

- Profile editor: in DOMAIN mode the quota explorer is scoped to the caller's domain, so another tenant's quotas can no longer be read (#405)

## [1.0.10] - 2026-10-09

### Added

- Health check page now shows sections, and a tooltip with the cause of a failure (#94)
- Calendar domain pages show how many contacts the domain address book and the domain members address book hold, with a refresh button (#96)
- Calendar domain pages can export the domain address book and the domain members address book as vCards, and import a vCard file into the domain address book (#101)
- Calendar domain pages can clear the contacts of the domain address book, optionally restricted to contacts having a mail address in a given source domain (#105)
- Calendar domain pages can copy the users of another domain into the domain address book, with an optional LDAP filter (#113)
- The user lists support server-side pagination, prefix search on the username and filtering by domain (#115)
- Spanish, German and Italian are available in the language selector
- Labels that were hardcoded are now translated, and dates and times are formatted in the UI language

### Fixed

- A domain without signature templates now shows "No signature templates configured." instead of a 404 error (#98)

### Security

- Fixed the vulnerable dependencies reported by npm audit (braces, source-map-js) by migrating to Tailwind CSS v4 and bumping source-map-js (#103, #108)

## [1.0.9] - 2026-09-29

### Added

- Team mailboxes, calendar domain administrators, resources and team calendars are now listed 50 per page (configurable with `VITE_PAGE_LIMIT`) and can be searched by name and by the secondary text shown on each row (ISSUE-86)
- User and domain rate limit forms now include the recipients sent per minute, hour and day limits (ISSUE-87)

### Changed

- Complete Mongolian, Russian and Vietnamese translations (team calendars, domain import and event dead-letter group search), which previously fell back to English (ISSUE-86)
- Improved French translations: team calendars wording, ellipsis, and error messages that now say what failed (ISSUE-86)

## [1.0.8] - 2026-09-25

### Added

- Domains: an Import button next to domain creation imports domains in bulk from a text file, one domain per line (LF or CRLF, `#` and `//` comments allowed). Missing domains are created one by one, a toast reports the created, already existing and failed counts, and a details dialog lists the failures (ISSUE-82)
- Domain > Team calendars and Domain > Resources: a globe button next to each calendar opens the private / public visibility dialog already available for user calendars, using the new `publicRight` webadmin routes of twake-calendar-side-service (ISSUE-84)

## [1.0.7] - 2026-09-22

### Added

- Global quota: the list of users with specific quotas is folded by default and paginated by 20 users (#68, #69)
- Unsent mails: a button to delete all of them, and "delete all" and "resend all" now apply only to the sender and recipient filters typed in the page (#77, #78)
- Users > Calendars and Users > Address books: the number of events or contacts of each collection is displayed, including delegated, subscribed and shared ones (#73)
- Common contacts: contacts can be republished from the admin UI, from the Common tasks page and from the domain detail Tasks section, for bootstrap and repair (#76)
- Domain > Team calendars and Domain > Resources: the number of events of each calendar is displayed, with buttons to export a calendar as an ICS document and import one back (#74, #81)
- Address books: their name and description can be edited, when the endpoint is allowed for the current OIDC client (#75, #80)

### Fixed

- Address books: sharing with the administration right no longer revokes the share, and revoking a share now works, the DAV share access codes having been swapped

## [1.0.6] - 2026-09-17

### Changed

- Front and profile editor aligned with webadmin-proxy (#65)

## [1.0.4] - 2026-08-26

### Added

- Mass delete for mappings (#41)
- Generator of Twake Admin profiles (#54)

### Changed

- Quota views now label the per-user limits of the domain and the user as "Per user limit" instead of the ambiguous "Limits" (#48)
- The Delegated Users section of the user page now describes the direction of delegation: the listed users can access the viewed user's data (#49)

### Fixed

- Mailbox and team-mailbox names containing special characters such as `&` or `*` are no longer rejected upfront by the interface; the validation is left to James, whose error is shown to the user (#42)

### Security

- Dependencies updated for security fixes

## [1.0.3] - 2026-07-17

### Added

- Calendar user page: users not yet registered on the DAV server are now stated explicitly, with a button to register them when the admin is allowed to (#36)
- Mailing lists can now be created, deleted, and have their members and owners added or removed from the page, when the backend exposes the write routes and the admin is allowed to (#38)
- Mappings page: group members can now be removed with a delete icon on Group rows, when the admin is allowed to (#40)

### Fixed

- Calendar user page no longer shows a wall of errors for users that are not registered on the DAV server yet (#36)

## [1.0.2] - 2026-07-10

### Added

- Address Books section on the user page (CALENDAR): list, create and delete a user's address books, set their public visibility and manage their sharees.
- Russian, Vietnamese and Mongolian translations (#6). The language selector is now a dropdown listing all supported languages.
- Booking links now have an optional name and description, which can be set in the create and edit dialogs and are shown in the list (#9).
- Booking links now have a color (default `#6B4ECC`), chosen with a color picker in the create and edit dialogs and shown as a swatch in the list (#32).
- Mail template provisioning (#11).
- Booking link event clean up action: delete every calendar event created through a given booking link (#16).
- Team Calendars section on the calendar domain page: list, create, rename and delete the team calendars of a domain (#18).
- Team calendar member management: view, add, change the role of and remove the members of a team calendar (#30).
- Per user reindexing button in the mail common tasks (#20).
- Domain mapping creation from the Mappings page (#23).
- Read-only Mailing Lists page listing LDAP mailing lists, with search, pagination and the members, owners and business category of each list (#26).
- `maxIterations` and `autoMerge` parameters for the mailbox SolveInconsistencies task, exposed in its confirmation dialog (#34).

### Changed

- Booking link administration improved (#21).
- Booking link create and edit dialogs only offer the calendars the user can write to, excluding read-only shares and resource calendars (#28).

### Fixed

- Duplicated query parameters in the command preview of the task confirmation dialog (#14).

### Security

- Stricter Content Security Policy.
- Cookies are now marked secure.
- Safer HTML rendering in the mailRepository and eventDeadLetter pages.

## [1.0.0] - 2026-06-24

### Added

- Health check page showing the state of the James server
- Mail repositories: browse, view mails (JSON/MIME), paginate, copy a mail key, remove a single mail, reprocess mails (individually, asking for a processor and queue), filter, create repositories and move mails between them
- Event dead letter management: list failed events by group, display the full error, redeliver and delete events
- Common tasks page with customizable task parameters, task detail page and tasks list with pagination
- Mailbox inconsistencies fix task and cleanup of old tasks
- Authentication support, then OIDC login with a session store for OIDC tokens and logout handling
- User management: list users, rename, delete user data, per-user reindexing, subscription and preview tasks, username validation
- Mailbox management: create, read, update, delete, mailbox count, mailbox ID display and search, clear mailbox content, delete all mailboxes
- User quota management, quota search and global quotas
- Alias, forward and address mapping management, including regex mappings, removal of every mapping type, a list of all mappings and a mappings section on the user page
- User restored messages, deleted message vault browser, purge, restore button and message search
- Label management
- User vacation handling
- User network channels, global channels, channel grid with source IP and search, IP world map and user agent pie chart
- Certificate reload
- Domain management: list, create, delete, quota, aliases, data deletion, contacts, signature and settings
- Team mailbox management: CRUD, members, folders, quotas, folder rights, sub-addressing control, extra ACLs, extra senders, deleted message vault and a section in the user page
- Live metrics, rate limiting and Cassandra sections
- Delegated user management, allowed From header and JMAP identities (with a button to delete them)
- Reindexing of contacts from the Sent mailbox
- Utilities for Spam and Trash cleanup
- Management of user settings and reports on JMAP settings
- Registered users: delete, filter and scope by domain, with a warning when editing
- Email query view re-computation
- Data tiering
- Twake Calendar Admin imported into this project: list, create, edit and delete calendars and entries, manage public visibility and sharing, domain member deletion, ldapFilters handling upon domain member sync, and booking link management
- Domain mode with multi-tenancy for resources, registered users and tasks, and clarified role of calendar domain admins
- French translation
- Adaptive, responsive UI with a new sidebar, pagination controls and the Twake Calendar styling
- Docker packaging (Dockerfile, Docker Compose and published image) with `VITE_API_BASE_URL` configurable through environment variables
- Licensed under AGPL-V3

### Changed

- Docker now requires `env.js` to run
- Functional admin merged into the global admin
- Channel pagination adapted for JAMES-4091

### Fixed

- Mail repository pagination and reprocess API calls
- Event dead letter count and size
- `bun run dev` repaired
- Unwanted 403 errors
- Several reported vulnerabilities (npm audit and dependency CVEs)

### Upgrade instructions

- Provide an `env.js` when running the Docker image, and set `VITE_API_BASE_URL` through environment variables to point to the James admin API
