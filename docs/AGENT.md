# The agent box

An administrator types an instruction in English, on any page; Claude Code carries it out on a copy
of this application's code; the change is checked and shown as a preview; the administrator applies
or discards it, and can undo the last change applied. Only administrators see the box.

## What happens to a request

1. **Send.** The box (`web/src/agent/AgentBox.jsx`) sends the text and where it was typed (the tab
   and step) to `/api/agent/runs`, which forwards it to the agent service.
2. **Work.** The agent service (`agent/server.mjs`, its own container) makes a branch
   `agent/<id>` in a working copy of the code and runs Claude Code there. The box shows what it
   reads and edits as it goes. One request is worked on at a time.
3. **Check.** When Claude Code stops, the service lists the files changed, refuses a change to a
   protected file, runs every `tools/check_*.mjs` (three at a time, about five minutes) and commits
   the change on its branch. A question changes nothing and is simply answered.
4. **Preview.** "Build the preview" asks the deployer to build the change and serve it at
   `https://preview.<site>`, on a copy of the database taken at that moment. It takes several
   minutes. A bar at the top of the preview says which change it shows.
5. **Apply or discard.** "Apply" backs up the database, moves the live code to the change, rebuilds
   and restarts (the site is away for a few minutes). If the build or the restart fails, the
   deployer goes back to the code before. "Discard" takes the preview down.
6. **Undo.** The change applied last can be undone: the code goes back and the site restarts.
   What a change did to the database is not undone; the backup made before it is in `backups/`.

A follow-up ("fix the failing check", "make the chart smaller") continues the same request and the
same Claude Code session, until the change is previewed.

## The parts

| Part | Where | What it may do |
| --- | --- | --- |
| The box | `web/src/agent/`, in both page shells | Talk to `/api/agent/*` |
| The route | `web/app/api/agent/[...path]/route.js` | Administrators only; adds the shared token; records each request and action in the activity log |
| The agent service | `agent/server.mjs`, `agent/Dockerfile`; compose service `agent` | Edit code and run checks in `/work`, as an unprivileged user. It sees the live checkout's git history read-only. It does not see `.env`, the database or Docker, and is on a network of its own with the web app |
| The deployer | `deploy/agent/deployer.sh`, systemd unit `tenderos-deployer` on the host, as root | Build the preview, apply, undo, discard: the only part that touches Docker and the live checkout. It takes jobs from `/opt/tenderos-agent/queue` and answers in `queue/done` |
| The preview | `deploy/agent/docker-compose.preview.yml`, compose project `tenderos-preview` | Its own database, engine and web app; no agent box |

## Guard rails

- **Administrators only**, checked on the server for every call.
- **Protected files.** A change that touches `agent/`, `deploy/`, `docker-compose.yml`, `.env*` or
  `.github/` cannot be previewed or applied: the agent cannot rewrite its own limits or the deployment.
- **What Claude Code may run** is a fixed list (`AGENT_ALLOWED_TOOLS`): read and edit files, the
  repository's checks and tests, read-only git. Anything else is refused, as nobody is there to approve it.
- **Checks before preview, preview before apply.** A change whose checks fail cannot be previewed;
  a change cannot be applied before it was previewed; the deployer applies only the commit that was previewed.
- **Limits.** A spend limit for each Claude Code run (`AGENT_MAX_BUDGET_USD`, default 5), 90 minutes
  for a run, 40 for the checks, 4 CPUs and 8 GB for the container.
- **A record.** Every request and action is in the activity log; every change is a git commit on the
  server, with who asked and where.

What the guard rails do not do: they do not judge whether a change to the model is right. The checks
catch what they cover; a change to the optimiser or the financial model should be compared on a known
bid in the preview before it is applied.

## Switching it on (once, on the VM)

The box is hidden unless `/opt/tenderos/.env` has `AGENT_BOX=1`: an installation whose changes are
made by its maintainers uses "Send a comment" instead (`docs/COMMENTS.md`).

```
sudo bash /opt/tenderos/deploy/update.sh
sudo bash /opt/tenderos/deploy/agent/install.sh
```

Then give Claude Code a way to sign in, in `/opt/tenderos/.env`, and run
`cd /opt/tenderos && sudo docker compose up -d agent`. One of:

- `AGENT_CLAUDE_OAUTH_TOKEN=...`: a Claude subscription. On a computer where Claude Code is signed in
  to the subscription, `claude setup-token` prints a token valid for a year. Requests then count
  against the plan's usage limits and are not billed one by one; when a limit is reached the agent
  stops until it resets. The subscription must be the installation owner's own, and the person who
  uses the box its holder: Anthropic does not allow a product to put its users through someone
  else's subscription login.
- `AGENT_ANTHROPIC_API_KEY=...`: an Anthropic API key of the owner's own Console account. Each
  request is paid for by its tokens.

When both are set the subscription is used. Either is passed to the agent only.

Settings, in `/opt/tenderos/.env` (then `sudo docker compose up -d agent`):

| Setting | Default | |
| --- | --- | --- |
| `AGENT_MODEL` | `sonnet` on an API key; Claude Code's own default on a subscription | The model Claude Code runs on: an alias (`sonnet`, `opus`, `haiku`) or a model id. The larger the model, the more a request costs or uses |
| `AGENT_MAX_BUDGET_USD` | `5` | The most one run may spend; Claude Code stops there. A follow-up is a new run |
| `AGENT_WORK_DIR` | `/opt/tenderos-agent` | |

## What a request costs

The box shows what each request has cost on the Anthropic API, as Claude Code reports it, and the
list of requests shows it for each. The cost is mostly what the agent reads: the code is large, and
every file read is paid for again on every later step of the same run. So:

- say where the change is ("on the Peak Solar Bid tab, in the heading..."): the agent then searches less;
- one change a request: a long request with follow-ups carries everything read so far;
- start a new request for a new topic rather than a follow-up;
- keep `AGENT_MODEL` at `sonnet` for wording, layout and small rules; set `opus` for a change to the
  optimiser or the financial model, and back afterwards.

**Diagnostics**, at the bottom of the box, checks every link now and says what to do where one
fails: the agent's address and answer, the shared token, the API key (never shown), Claude Code, the
code it works on, its work directory, the deployer (alive in the last minute) with its last lines.

On the server: `sudo journalctl -u tenderos-deployer -f` (the deployer), `sudo docker compose logs -f agent`
(the service), `/opt/tenderos-agent/runs/<id>/log.txt` (one request).

## Updates from the repository

Applied changes are commits on the server's checkout; they are not pushed to GitHub. After the first
applied change, `deploy/update.sh` (a fast-forward pull) works only while GitHub has nothing newer;
bringing in newer code from GitHub then needs a merge on the server.

## Tested, and not

`tools/check_agent.mjs` drives the service end to end with a stand-in for Claude Code and for the
deployer. The box was clicked through in a browser against that service. Not yet run: the agent
image's build, the deployer and the preview on a VM, and a request carried out by Claude Code itself.
