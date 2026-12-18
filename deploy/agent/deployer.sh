#!/usr/bin/env bash
# The deployer of the agent box (docs/AGENT.md): runs on the host as root, under systemd
# (tenderos-deployer.service). The agent service cannot touch Docker; it leaves a job file in
# $WORK/queue and this script carries it out and answers in $WORK/queue/done:
#   preview  build the change's working copy and serve it at preview.<site>, on a copy of the database
#   apply    back up the database, move the live checkout to the change, rebuild and restart
#   undo     move the live checkout back to where it was before the last apply, rebuild and restart
#   discard  take the preview down
# Usage: deployer.sh loop | deployer.sh once
set -uo pipefail
APP="${TENDEROS_DIR:-/opt/tenderos}"
WORK="${AGENT_WORK_DIR:-/opt/tenderos-agent}"
QUEUE="$WORK/queue"
DONE="$QUEUE/done"
mkdir -p "$DONE"
G="git -c safe.directory=*"

field() { python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get(sys.argv[2]) or "")' "$1" "$2"; }
preview() { PREVIEW_TREE="$1" PREVIEW_ID="$2" docker compose -p tenderos-preview --env-file "$APP/.env" -f "$APP/deploy/agent/docker-compose.preview.yml" "${@:3}"; }
live() { (cd "$APP" && docker compose "$@"); }
healthy() { # wait for the live site
  local site; site="$(grep -E '^SITE_ADDRESS=' "$APP/.env" | cut -d= -f2-)"
  for _ in $(seq 1 60); do curl -fsS -m 5 "https://$site/api/health" >/dev/null 2>&1 && return 0; sleep 3; done
  return 1
}

do_preview() { # id
  local tree="$WORK/runs/$1/tree"
  [ -d "$tree" ] || { echo "the working copy of $1 is missing"; return 1; }
  # the agent's link to its own packages is not part of the change, and would break the image build
  [ -L "$tree/web/node_modules" ] && rm -f "$tree/web/node_modules"
  preview "$tree" "$1" down -v --remove-orphans >/dev/null 2>&1 || true
  preview "$tree" "$1" build -q || return 1
  preview "$tree" "$1" up -d db || return 1
  for _ in $(seq 1 40); do preview "$tree" "$1" exec -T db pg_isready -U tenderos -d tenderos >/dev/null 2>&1 && break; sleep 2; done
  live exec -T db pg_dump -U tenderos --no-owner tenderos | preview "$tree" "$1" exec -T db psql -q -U tenderos -d tenderos >/dev/null || return 1
  preview "$tree" "$1" up -d || return 1
  for _ in $(seq 1 60); do
    preview "$tree" "$1" exec -T web wget -qO- http://127.0.0.1:3000/api/health 2>/dev/null | grep -q '"database":"ok"' && { echo "preview of $1 is up"; return 0; }
    sleep 3
  done
  preview "$tree" "$1" logs --tail 30 web
  echo "the preview did not become healthy"; return 1
}

rebuild_live() {
  live build -q || return 1
  live up -d || return 1
  healthy || { echo "the site did not answer after the restart"; return 1; }
}

do_apply() { # id commit
  local before; before="$($G -C "$APP" rev-parse HEAD)"
  [ -z "$($G -C "$APP" status --porcelain --untracked-files=no)" ] || { echo "the live checkout has local changes: not applied"; return 1; }
  bash "$APP/deploy/backup.sh" >/dev/null || { echo "the database backup failed: not applied"; return 1; }
  $G -C "$APP" fetch -q "$WORK/repo" "agent/$1" || return 1
  [ "$($G -C "$APP" rev-parse FETCH_HEAD)" = "$2" ] || { echo "the change is not the one that was previewed: not applied"; return 1; }
  $G -C "$APP" merge -q --ff-only FETCH_HEAD || { echo "the live code moved on since this change was made: ask the agent for it again"; return 1; }
  if rebuild_live; then
    echo "$before" > "$WORK/previous"
    preview "$WORK/runs/$1/tree" "$1" down -v --remove-orphans >/dev/null 2>&1 || true
    echo "applied $2 (was $before)"
  else
    echo "the build or restart failed: going back to $before"
    $G -C "$APP" reset -q --hard "$before" && rebuild_live
    return 1
  fi
}

do_undo() {
  [ -s "$WORK/previous" ] || { echo "nothing to undo"; return 1; }
  local to; to="$(cat "$WORK/previous")"
  bash "$APP/deploy/backup.sh" >/dev/null || true
  $G -C "$APP" reset -q --hard "$to" || return 1
  rebuild_live || return 1
  rm -f "$WORK/previous"
  echo "back at $to (database changes a change made are not reverted: the backups are in $APP/backups)"
}

do_discard() { preview "$WORK/runs/$1/tree" "$1" down -v --remove-orphans >/dev/null 2>&1 || true; echo "discarded"; }

once() {
  local job
  for job in $(ls "$QUEUE"/*.json 2>/dev/null | sort); do
    local id action commit out ok=true
    id="$(field "$job" id)"; action="$(field "$job" action)"; commit="$(field "$job" commit)"
    case "$id" in *[!0-9a-f-]*|"") rm -f "$job"; continue;; esac
    echo "$(date -Is) $action $id"
    case "$action" in
      preview) out="$(do_preview "$id" 2>&1)" || ok=false ;;
      apply) out="$(do_apply "$id" "$commit" 2>&1)" || ok=false ;;
      undo) out="$(do_undo 2>&1)" || ok=false ;;
      discard) out="$(do_discard "$id" 2>&1)" || ok=false ;;
      *) out="unknown action"; ok=false ;;
    esac
    echo "$out" | tail -5
    OUT="$out" python3 -c 'import json,os,sys; json.dump({"id":sys.argv[1],"action":sys.argv[2],"ok":sys.argv[3]=="true","message":os.environ["OUT"][-3000:]}, open(sys.argv[4],"w"))' "$id" "$action" "$ok" "$DONE/$(basename "$job")"
    chmod 644 "$DONE/$(basename "$job")"
    rm -f "$job"
  done
}

case "${1:-loop}" in
  once) once ;;
  loop)
    while true; do
      # what the box's Diagnostics reads: that the deployer is alive, and its last lines
      date +%s > "$WORK/deployer.heartbeat"
      once 2>&1 | tee -a "$WORK/deployer.log"
      [ "$(wc -l < "$WORK/deployer.log" 2>/dev/null || echo 0)" -gt 2000 ] && tail -500 "$WORK/deployer.log" > "$WORK/deployer.log.tmp" && mv "$WORK/deployer.log.tmp" "$WORK/deployer.log"
      sleep 3
    done ;;
  *) echo "usage: deployer.sh loop|once" >&2; exit 2 ;;
esac
