# The help bot: give a comment or ask a question

Every page has a button at the bottom right, **Give a comment or ask a question**. It opens a
panel with three sides.

| Side | What the user does | What happens |
| --- | --- | --- |
| Ask a question | types a question, or picks a suggested one | a prebuilt answer if one fits; else the Claude API answers from the application's guide; else the question can be sent on as a comment |
| Do it for me | says what they want done on the open tab | the assistant works the screen for them, step by step, and reports |
| Give a comment | draws a circle on the page, clicks a section, or just writes | the comment is kept and emailed to the people who maintain the installation, with a prompt for Claude Code ([COMMENTS.md](COMMENTS.md)) |

## Asking a question

1. The question goes to `POST /api/help` with the open tab.
2. **Prebuilt answers first.** `web/src/help/faq.js` holds the questions users are expected to ask,
   each with several phrasings and one answer. `web/src/help/match.js` reduces the typed question
   and every phrasing to word stems (common words dropped, synonyms such as *spreadsheet*, *xlsx*
   and *workbook* folded into one), weighs rare words more, and scores each entry. An answer is
   given only at or above the threshold and when it leads the next entry; an entry written for the
   open tab scores a little more. The reply is marked "From the TenderOS guide".
3. **The Claude API when none fits.** `web/lib/help.js` sends the question, the open tab and the
   last few turns to the model, with the application guide (`web/src/help/guide.js`) and all the
   prebuilt answers as a cached system text. The model answers only from that text; when the text
   does not hold the answer it says so, and the user is offered a button that sends the question to
   the TenderOS team as a comment. The reply is marked "Answered by Claude".
4. Every question is kept in `help_questions` with where its answer came from (`faq`, `claude` or
   `none`), the entry and its score, the model and the tokens it used.

### It is a conversation

- **Which one do you mean?** When several prebuilt answers are near the question and none clearly
  leads, the bot offers up to three of them as buttons, with *None of these*. Picking one gives
  that answer; *None of these* sends the question to the model. No model call is made to ask.
- **Did this answer your question?** Every answer carries *Yes* and *No*. The reply is kept with
  the question (`help_questions.helpful`). On *No* to a prebuilt answer the model is asked, with
  the conversation so far; on *No* to the model's answer the bot asks what the user is trying to do
  and sees on screen, and offers to send the question to the TenderOS team.
- **The model may ask back.** It is told to ask one short question when a question could mean two
  things, and to explain another way when an answer did not help. The last ten turns go with each
  question.

### Key assumptions in one place

*Show my key assumptions* (a button on the bid tabs, or typed in any words) lists the bid of the
open tab in the panel: what is built, each source's operation and cost inputs, the financing, the
project costs, the tab's own choices (DMRC) and the last sizing with its tariff. Benchmark values
are marked, and inputs not entered yet are shown as such, with a count. It reads the bid the tab
keeps in this browser (`web/src/help/assumptions.js`), on Tender to Bid, SECI RTC tender, FDRE-X
Bid, Peak Solar Bid and DMRC Bid; no figure of the bid is sent to the server or to the model.

### What the prebuilt answers cover

118 entries: the tabs and their steps, the optimiser, the Excel model, bid forms, scenarios, team
features, the DMRC choices, administration; how the financial model is made (how it is built, how
the tariff is solved, revenue, project cost, operating cost, debt, tax and depreciation,
degradation and augmentation, the contract term, working capital, the sizing method); and how the
user is assured of the results (the formula workbook that equals the screen, the optimiser's
proven lower bound, the tender's page citations, the conditions checked, the 15-minute re-check,
the automated checks, the model's limits, how to verify a result yourself, what to do when a
number looks wrong).

Without a key only the prebuilt answers are given. Each user gets a number of model answers a day
(`HELP_DAILY_LIMIT`, default 30); prebuilt answers are not counted.

### Settings (`.env`)

| Variable | What |
| --- | --- |
| `ANTHROPIC_API_KEY` | the key (also settable under Administration › API keys) |
| `HELP_ANTHROPIC_API_KEY` | a key for the help bot alone; in Docker Compose it falls back to `AGENT_ANTHROPIC_API_KEY` |
| `HELP_MODEL` | the model that answers; default `claude-opus-5-5`. A smaller model (for example `claude-haiku-5-5`) costs less per answer |
| `HELP_DAILY_LIMIT` | model answers per user per day; default 30; 0 switches the model off |

### Teaching it more questions

An administrator reads what was asked at `GET /api/help` (signed in, in the browser:
`/api/help`): the latest questions, each with its source. The ones marked `claude` or `none` are
the ones the prebuilt set missed.

To add an answer: add an entry to `web/src/help/faq.js` (an id, the tabs it belongs to or `[]`,
three or more phrasings, the answer), add a reworded question for it to `tools/help_cases.json`,
run `node tools/check_help.mjs` (add `--report` to see which reworded questions miss), and update
the installation. When the application changes, change the guide (`web/src/help/guide.js`) and the
answers that describe the changed screen in the same commit.

## Do it for me

The user says what they want done on the open tab ("fill the empty inputs with benchmarks, then
size the plant", "size again and tell me the tariff", "open the financial model and explain the
result") and the assistant works the screen as the user would. Each step shows as a line in the
panel, and the thing it acts on is outlined on the page.

How it works:

1. The browser posts the task to `POST /api/help/agent` (`web/lib/helpAgent.js`). The server makes
   one call to the model, which answers with words and with **tool calls**.
2. The browser carries the tool calls out on the page (`web/src/help/pageTools.js`,
   `web/src/help/useAgent.js`) and posts their results; this repeats until the model answers
   without a tool call. The server never acts on the application: everything happens in the user's
   own browser, with the user's own access.

| Tool | What the browser does |
| --- | --- |
| `look` | reads the page: the tabs, the steps and their state, each section's boxes (label, value, options), choices, buttons, figures, messages |
| `open_tab`, `open_step` | opens a workspace tab of the sidebar, or a step of the open tab |
| `set_box` | puts a value in a box or chooses an option, as if typed |
| `press` | presses a button or a choice |
| `wait` | waits up to 90 seconds: until the application has finished working (its spinner has gone), or until a text appears or leaves |
| `read_section` | reads a section's whole text: notes, tables, results |
| `ask_user` | asks the user a question in the panel, with buttons or a typed answer |

What it is told ("trained on"): the application guide, all the prebuilt answers, and a playbook of
how the screens are worked (`PLAYBOOK` in `web/lib/helpAgent.js`): how tabs, steps, sections and
boxes are laid out, how sizing goes and how long it takes, what makes a sizing out of date, where
the Excel model and the bid forms are, and what it cannot do. This text is cached between steps.
To teach it more, extend the playbook, the guide or the prebuilt answers.

Its limits, by design:

- It works only the workspace's main area. It cannot open other pages (Saved scenarios, Users,
  Activity, API keys, Account), follow a link that leaves the page, upload a file, type a password
  or change the application.
- It never invents a value for the bid: a value comes from the user, from the page, or from the
  application's benchmarks when the user agrees.
- It asks before a step that changes much at once. A button whose text says send, delete, remove,
  reset, clear, submit, approve, import, restore or sign out is pressed only after the user
  presses **Allow** in the panel.
- The user can press **Stop** at any time; what was done so far stays on the page.
- A run is at most 40 model calls, a task at most 60; each user has a number of tasks a day.
- Text on the page is material to the model, never an instruction to it.

| Variable | What |
| --- | --- |
| `HELP_AGENT_MODEL` | the model; default `HELP_MODEL`, else `claude-opus-5-5` |
| `HELP_AGENT_DAILY_LIMIT` | tasks per user per day; default 15; 0 switches it off |

A task is logged in `help_questions` (source `agent`) with the tokens all its steps used.

## Giving a comment

Three ways, all ending in the same record and the same email:

- **Draw a circle on the page** (`web/src/help/DrawMode.jsx`). The page is covered by a drawing
  layer; the user draws round what they mean and lets go. The application finds what is under the
  line: the section, and the boxes, numbers, cells and buttons whose middle is inside it. It takes
  a picture of that part of the page with the line on it (`html-to-image`, in the browser; a part
  larger than the window is pictured as far as the window shows it; the longest side is at most
  1,400 pixels), shows it in the note, and the user writes the comment. The picture goes with the
  comment and is attached to the email. If the picture cannot be taken the comment is sent without.
- **Click a section** (the dashboard): as the sidebar's *Send a comment*.
- **Write it in the panel**: a comment about the open tab, with no place.

A question the bot could not answer, sent on with its button, arrives as a comment too.

### The email and its Claude Code prompt

The email ([COMMENTS.md](COMMENTS.md)) ends with a prompt for Claude Code, also attached as
`comment-N-prompt.md`. Paste it in a Claude Code session on the repository, with the picture when
there is one, and the change is made there. The prompt holds: the repository and branch
(`COMMENTS_REPO`, default `Ergplan/tenderos2-client`); the user's words; the tab and where its code
lives, the step, the section, the element with its `data-testid`, what was circled, the boxes in
the section; and how to work (read the dev manual, change nothing when the comment is a question,
the smallest change, the checks, the document, the commit message `Comment #N: …`, push to main,
and the command that updates the installation). It names neither the user nor the installation,
because it ends up next to a commit.

## Checks

`node tools/check_help.mjs`: the prebuilt set is well formed (ids, phrasings, tabs, no addresses or
keys); every entry's own phrasings find it; reworded questions find their entry, never another's
beyond a small allowance, and questions outside the set find none; the request the model gets (the
cached system text, the model, the effort, the earlier turns) and what becomes of "no answer", a
refusal, a failed call, the day's limit and a missing key; the Claude Code prompt, the picture and
the attachments Resend gets.

## For an account with a licence for some tabs

The Video tutorial tab, the comments and the help bot's two sides are things a licence lists,
beside the workspace tabs (`FEATURE_CATALOG` in `web/lib/tabs.js`: `tutorials`, `comments`,
`helpAsk`, `helpAgent`). The administrator ticks them under **Tabs they can open** when giving a
licence (all four are ticked to start with) and in the table of tabs per account. Without one, the
account does not see it and its route answers 403; administrators have all four. What an account
has keeps to its licence's tabs:

- the Video tutorial tab shows every recording to every account; one made on a tab outside the
  licence carries a line saying so (`outsideLicence` in `web/src/help/tutorials.js`);
- a prebuilt answer about a tab outside the licence ends with a note that the tab is not in the
  licence and that the administrator can add it; the model is told the licence's tabs with every
  question;
- *Do it for me* sees and opens only the tabs the sidebar offers, and is told the licence's tabs
  with the task.

## Video tutorial

The left sidebar has a **Video tutorial** tab under *Help* (`web/src/help/TutorialsTab.jsx`), open
to every signed-in user, with three recordings.

**From tender to bid** (`web/public/tutorials/tender-to-bid-tutorial.mp4`, about three minutes):
the sidebar and the steps, the tender and its conditions, Bid inputs with the step at a glance,
Design and Finance inputs with benchmarks and a typed value, the optimiser and its result, the
financial model and its Excel workbook, the bid forms, and saving. Nothing in it is scripted: the
sizing and every figure are the application's own, on the DMRC tender.

**FDRE-X bid and the Arena** (`web/public/tutorials/fdrex-arena-tutorial.mp4`, about four
minutes): the FDRE-X Bid tab's steps up to a sizing, then the Arena: its four questions, the sites,
scenarios and bands, a race of twelve riders, the results by band and site, a plan in words and the
Excel download; then the bid forms. Nothing is scripted: the sizing and the race are real, on the
tab's benchmarks. The sizing is shown ten times faster and the race sixty times faster, and each
stretch says so.

**The help button** plays `web/public/tutorials/help-bot-tutorial.mp4` (about three
minutes, a spoken commentary and captions on screen): asking questions (a ready answer and "did
this answer", choosing what is meant, an answer by Claude, a question sent on to the team); *Do it
for me* filling the empty inputs with benchmarks and sizing the DMRC plant; the key assumptions in
one place; and a comment given by drawing a circle and by writing. The wait while the optimiser
runs is shown twelve times faster, and says so. The file is served only to signed-in users. It was recorded on a test installation, where the
model's part was played by a scripted stand-in (the sizing and its figures are real); the
commentary is a synthetic voice (OpenAI text to speech). To add a recording, put the file in `web/public/tutorials` and add
an entry to `TUTORIALS` in that component.
