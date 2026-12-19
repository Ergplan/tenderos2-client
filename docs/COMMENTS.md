# Comments

Any signed-in user can comment on any part of any page; the comment is kept in the database and
emailed to the people who maintain this installation, who then change the application.

## For the user

1. In the sidebar, press **Send a comment**. The pointer now outlines what it is over: a section, a
   box, a number, a button, a table cell.
2. Click the thing the comment is about and write what should change.
3. **Send**. A line at the bottom confirms it with its number. Escape, or the same button, leaves
   comment mode.

The button at the bottom right of every page, **Give a comment or ask a question**, offers the same
and two more ways: **draw a circle on the page** round what is meant (a picture of that part goes
with the comment), or just write. See [HELP.md](HELP.md).

## What the maintainers receive

One email a comment, through Resend, with the sender as the reply-to address:

- who sent it, and from which installation;
- where: the tab, the step, the section with its number and title;
- on what: the element clicked, what it showed at that moment, and its id in the code (`data-testid`);
- what was circled, and the picture of that part of the page with the line drawn on it (attached,
  `comment-N.jpg`), when the comment was drawn;
- the page address and the comment itself;
- **a prompt for Claude Code** (at the end of the email, and attached as `comment-N-prompt.md`):
  paste it in a Claude Code session on the repository, with the picture, and the change is made
  there. It carries the place, the user's words and how to work; it names neither the user nor the
  installation ([HELP.md](HELP.md)).

## Settings (in `/opt/tenderos/.env`, then `sudo docker compose up -d web`)

| Setting | |
| --- | --- |
| `RESEND_API_KEY` | The Resend API key. Without it comments are kept but not emailed |
| `COMMENTS_TO` | Who receives them: one address, or several separated by commas |
| `COMMENTS_REPO` | The repository the Claude Code prompt names; default `Ergplan/tenderos2-client` |
| `COMMENTS_FROM` | The sender, for example `TenderOS <comments@your-domain>`, on a domain verified in Resend. Left empty, Resend's test sender is used, which delivers only to the address the Resend account itself is registered with |

## Nothing is lost

A comment is stored before the email is tried (`comments` table, migrations 024 and 025; the picture is kept with it), with whether the
email went and, if not, why. An administrator can read the latest at `GET /api/comments`, and
`POST /api/comments?resend=1` sends again the ones that did not go, once the settings are right.

## Code

`web/lib/comments.js` (store, email text, Resend), `web/app/api/comments/route.js`, the comment mode
itself in `web/src/feedback/FeedbackMode.jsx` (shared with the team's change requests), wired in
`web/src/main.jsx`; drawing on the page in `web/src/help/DrawMode.jsx`. `tools/check_comments.mjs`
checks the email and the Resend call; `tools/check_help.mjs` the prompt, the picture and the attachments.
