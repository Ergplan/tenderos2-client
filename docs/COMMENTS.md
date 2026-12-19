# Comments

Any signed-in user can comment on any part of any page; the comment is kept in the database and
emailed to the people who maintain this installation, who then change the application.

## For the user

1. In the sidebar, press **Send a comment**. The pointer now outlines what it is over: a section, a
   box, a number, a button, a table cell.
2. Click the thing the comment is about and write what should change.
3. **Send**. A line at the bottom confirms it with its number. Escape, or the same button, leaves
   comment mode.

## What the maintainers receive

One email a comment, through Resend, with the sender as the reply-to address:

- who sent it, and from which installation;
- where: the tab, the step, the section with its number and title;
- on what: the element clicked, what it showed at that moment, and its id in the code (`data-testid`);
- the page address and the comment itself.

## Settings (in `/opt/tenderos/.env`, then `sudo docker compose up -d web`)

| Setting | |
| --- | --- |
| `RESEND_API_KEY` | The Resend API key. Without it comments are kept but not emailed |
| `COMMENTS_TO` | Who receives them: one address, or several separated by commas |
| `COMMENTS_FROM` | The sender, for example `TenderOS <comments@your-domain>`, on a domain verified in Resend. Left empty, Resend's test sender is used, which delivers only to the address the Resend account itself is registered with |

## Nothing is lost

A comment is stored before the email is tried (`comments` table, migration 024), with whether the
email went and, if not, why. An administrator can read the latest at `GET /api/comments`, and
`POST /api/comments?resend=1` sends again the ones that did not go, once the settings are right.

## Code

`web/lib/comments.js` (store, email text, Resend), `web/app/api/comments/route.js`, the comment mode
itself in `web/src/feedback/FeedbackMode.jsx` (shared with the team's change requests), wired in
`web/src/main.jsx`. `tools/check_comments.mjs` checks the email and the Resend call.
