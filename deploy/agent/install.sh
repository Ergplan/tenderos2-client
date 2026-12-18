#!/usr/bin/env bash
# Switch the agent box on (docs/AGENT.md), on a VM installed with deploy/bootstrap.sh:
#   sudo bash /opt/tenderos/deploy/agent/install.sh
# It makes the agent's work directory, adds the agent service to the stack, starts the deployer
# under systemd, and rebuilds. Safe to run again. The Anthropic API key is not asked here: put it
# in /opt/tenderos/.env as AGENT_ANTHROPIC_API_KEY=... and run this script (or deploy/update.sh) again.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo)" >&2; exit 1; }
APP="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="${AGENT_WORK_DIR:-/opt/tenderos-agent}"
cd "$APP"
[ -f .env ] || { echo "no .env in $APP: install the application first (deploy/bootstrap.sh)" >&2; exit 1; }

mkdir -p "$WORK/queue/done" "$WORK/runs"
chown -R 1000:1000 "$WORK"

grep -q '^AGENT_TOKEN=' .env || echo "AGENT_TOKEN=$(openssl rand -hex 24)" >> .env
grep -q '^AGENT_ANTHROPIC_API_KEY=' .env || echo "AGENT_ANTHROPIC_API_KEY=" >> .env
grep -q '^AGENT_CLAUDE_OAUTH_TOKEN=' .env || echo "AGENT_CLAUDE_OAUTH_TOKEN=" >> .env
grep -q '^AGENT_WORK_DIR=' .env || echo "AGENT_WORK_DIR=$WORK" >> .env
if ! grep -q 'deploy/agent/docker-compose.agent.yml' .env; then
  sed -i 's#^COMPOSE_FILE=\(.*\)$#COMPOSE_FILE=\1:deploy/agent/docker-compose.agent.yml#' .env
fi

echo "==> Building the agent service (a few minutes the first time)"
docker compose build -q agent web
docker compose up -d
# Caddy reads its file at start: the preview address was added to it
docker compose restart caddy >/dev/null

echo "==> Starting the deployer"
sed "s#/opt/tenderos/#$APP/#" deploy/agent/tenderos-deployer.service > /etc/systemd/system/tenderos-deployer.service
mkdir -p /etc/systemd/system/tenderos-deployer.service.d
printf '[Service]\nEnvironment=TENDEROS_DIR=%s AGENT_WORK_DIR=%s LIVE_NETWORK=%s_default\n' "$APP" "$WORK" "$(basename "$APP")" > /etc/systemd/system/tenderos-deployer.service.d/env.conf
systemctl daemon-reload
systemctl enable --now tenderos-deployer.service >/dev/null
systemctl restart tenderos-deployer.service

site="$(grep -E '^SITE_ADDRESS=' .env | cut -d= -f2-)"
echo
echo "  Agent box:  on, for administrators, at https://$site"
echo "  Preview:    https://preview.$site (shows a change while it waits for approval)"
if [ -z "$(grep -E '^AGENT_ANTHROPIC_API_KEY=' .env | cut -d= -f2-)" ]; then
  echo "  API key:    NOT SET. Put the client's Anthropic API key in $APP/.env as AGENT_ANTHROPIC_API_KEY=..."
  echo "              then: cd $APP && sudo docker compose up -d agent"
fi
