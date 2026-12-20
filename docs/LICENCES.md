# Demo licences

TenderOS 2 gives clients demo licences: an account that opens only the tabs chosen for it, until
an end date, in a workspace of its own. The licensing administrator gives them on **Administration ›
Users and licences** and hands over the sign-in details the screen shows.

## Before the first licence

A licence needs sign-in. An installation made with `deploy/bootstrap.sh` (`docs/DEPLOY.md`) has it:
there is no demo mode, and the installer creates the first administrator and prints its password
(also kept on the server in `/root/tenderos-admin.txt`). Sign in at `https://<site>/login` and
change the password at once: your name at the bottom of the sidebar › Account.

This copy carries no built-in account: `web/db/migrations/021_licences.sql` adds the licence columns
only.

## Giving a licence

**Give a demo licence** takes:

| Field | Meaning |
| --- | --- |
| Email | The client's sign-in |
| Name | Shown in the sidebar and the list |
| Company (its workspace) | Required for a client. Everyone of one company shares a workspace: they see each other's saved bids, and nobody else's. Tick *One of our team* for a colleague instead: our workspace, no end needed |
| Role | User; or Administrator (every tab, every workspace, this screen) |
| Valid for | 7, 14, 30, 60 or 90 days, until a date (the end of that day, India time), or no end date |
| Note | For us: the deal, the contact |
| Tabs they can open | The tabs of the workspace; the others show locked, with whom to contact. The same list ends with four things that are not workspace tabs, ticked to start with: **Video tutorial**, **Comments (send a comment)**, **Help bot: ask a question** and **Help bot: do it for me**. Untick one and the account does not see it, and the server refuses it. A licence needs at least one workspace tab |

**Give the licence** generates the password (four groups of five letters and digits, no look-alike
characters) and shows a card with the address, the email, the password, the tabs and the end date:
**Copy** puts it on the clipboard, **Write an email** opens it in the mail program. The password is
shown only then; TenderOS keeps only its hash.

## Managing licences

The list shows each account's workspace, tabs, licence (days left; amber in the last week; red when
ended or switched off) and last sign-in, with:

* **New password**: a new generated password, shown once in the card; the old one stops and every
  session of that account ends.
* **+30 days**: thirty days more, from the end date (or from today if it has passed).
* **Switch off / Switch on**: off signs the account out at once and refuses sign-in.
* **Remove**: deletes the account; its saved bids pass to our workspace.

The tabs of an account are changed in the table under the list (*Change the tabs of an account*).

When a licence is switched off or has ended, sign-in says so ("This demo licence ended on 19
November 2026. To continue, write to <the administrator's email>.") and an open session stops at its next
request. Every licence given or changed is in **Activity**.

## What a client sees

* Its tabs; the others locked.
* When its licence lists them (they are ticked to start with): **Comments** in the sidebar (*Send
  a comment*), and the help button at the bottom right of every page with the sides the licence
  lists: *Ask a question*, *Do it for me* and *Give a comment* (`docs/HELP.md`,
  `docs/COMMENTS.md`). The answers and the assistant keep to the licence's tabs:
  an answer about a tab outside it says the tab is not in the licence, and the assistant works
  only the tabs the account can open.
* **Video tutorial** in the sidebar when the licence lists it, with every recording; one about a
  tab outside the licence says so.

Accounts and the default list from before these four existed were given all four
(`web/db/migrations/027_access_features.sql`), so nobody lost anything; untick what an account
should not have under *Change the tabs of an account*.
* Its company and the licence's end under its name in the sidebar, and over every screen the bar
  "Beta version for demo" with the disclaimer and the trial period: from the account's creation to
  its end, with the days left (red in the last three days). Every account sees the disclaimer;
  the sign-in page carries it too.
* The library (Saved scenarios), tender readings and uploaded wind and solar profiles of its own
  workspace, and the built-in ones. A bid of another workspace is "not found", by list or by link.
* No Team setup, Messages, Feedback or Change requests: the tender team spans the installation.
* Its account page, to change its password.

The server enforces all of it: a tab's routes refuse an account without the tab, the library and
the readings are filtered by workspace in the database query, and a client is never a member of
the tender team.

## Where it is in the code

| | |
| --- | --- |
| `web/db/migrations/021_licences.sql` | `users.org`, `expires_at`, `disabled`, `note`, `created_by`; the administrator |
| `web/lib/workspace.js` | `isClient`, `visibleTo` (the SQL condition per viewer), `licenceProblem`, `licenceEnd`, `generatePassword` |
| `web/lib/auth.js` | `currentUser` refuses an account switched off or ended; `currentUserWithAccess` marks `client` |
| `web/app/api/auth/login/route.js` | Sign-in says why a licence does not sign in |
| `web/app/api/users/route.js`, `[id]/route.js` | Give a licence (password generated and returned once); change its end, workspace, note, on/off; a new password |
| `web/lib/scenarios.js`, `tenders.js`, `profiles.js` | Lists and items filtered by workspace |
| `web/lib/team.js` | `actingMember`: a client is never on the team |
| `web/components/UserAdmin.jsx` | The screen and the credentials card |
| `web/src/main.jsx` | The sidebar for a client |

Checks: `tools/check_licences.mjs` (the rules, the generated passwords, the migration). The
browser test of the whole flow (administrator, two clients, switch off, an ended licence, +30 days)
is described in `docs/dev/FUNCTIONAL-TESTS.md`.
