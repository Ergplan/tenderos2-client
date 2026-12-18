# The agent service (agent/server.mjs): Claude Code, git, and what the checks need (the web app's
# packages and the engine's Python packages). Build context: the repository root.
# It runs as an unprivileged user and has no Docker access: the deployer on the host builds and restarts.
FROM node:22-bookworm-slim
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends git python3 python3-pip ca-certificates >/dev/null && rm -rf /var/lib/apt/lists/*
RUN npm install -g --no-audit --no-fund @anthropic-ai/claude-code
# the live checkout's history is mounted read-only and belongs to another user: git must be told
# it may read it (git takes this from the system configuration only, not from a command's -c)
RUN git config --system --add safe.directory '*'
COPY engine/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --break-system-packages -r /tmp/requirements.txt pytest
WORKDIR /opt/deps/web
COPY web/package.json web/package-lock.json ./
COPY web/vendor ./vendor
RUN npm ci --no-audit --no-fund
WORKDIR /opt/agent
COPY agent/server.mjs ./server.mjs
RUN mkdir -p /work && chown node:node /work
USER node
ENV AGENT_WORK=/work AGENT_SOURCE=/source/.git AGENT_DEPS=/opt/deps/web/node_modules HOME=/home/node
EXPOSE 8700
CMD ["node", "server.mjs"]
