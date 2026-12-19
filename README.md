# TenderOS 2: client copy

This repository is a client's own copy of TenderOS 2. It was taken from `Ergplan/tenderos2` on
18 December 2026 and is developed on its own from here: nothing in it is shared with that
repository or with any other installation.

What differs from the source it was taken from:

* no public website (`site/`) and no shared-VM deployment files;
* no built-in administrator: the installer creates the first one and prints its password;
* the install scripts fetch this repository.

## Install on a new VM

`docs/DEPLOY.md` has the whole procedure. In short, on a fresh Ubuntu VM with ports 80 and 443 open:

```
curl -fsSL https://raw.githubusercontent.com/Ergplan/tenderos2-client/main/deploy/bootstrap.sh -o bootstrap.sh
sudo ADMIN_EMAIL=<administrator's email> bash bootstrap.sh
```

It installs Docker, clones this repository to `/opt/tenderos`, writes `.env` with generated secrets,
builds and starts the database, the engine and the web app, creates the administrator, and opens
the site over HTTPS. Update later with `sudo bash /opt/tenderos/deploy/update.sh`.

## Comments

Any user can click a section of any page and send a comment; it is emailed to the maintainers, who
then change the application: `docs/COMMENTS.md`.

## Help bot

The button at the bottom right of every page, **Give a comment or ask a question**: a question gets
a prebuilt answer, or one from the Claude API when none fits; a comment can be given by drawing a
circle on the page, and its email carries a prompt for Claude Code: `docs/HELP.md`.

## The agent box

Hidden unless `AGENT_BOX=1`. 
Administrators can change the application from inside it, in English: `docs/AGENT.md`.

## Documentation

`docs/PRODUCT.md` (what the application does), `docs/ARCHITECTURE.md`, `docs/dev/DEV-MANUAL.md`,
`docs/dev/FUNCTIONAL-TESTS.md`, and one document per tab (`docs/DMRC.md`, `docs/PEAK.md`,
`docs/FDREX.md`, `docs/CFD.md`, `docs/SECI_RTC.md`, `docs/TENDER_TO_BID.md`).
changed by the agent
changed by the agent

A line added by the agent.
changed by the agent
changed by the agent
changed by the agent
changed by the agent
changed by the agent
changed by the agent
changed by the agent
changed by the agent
changed by the agent
changed by the agent
changed by the agent
changed by the agent
