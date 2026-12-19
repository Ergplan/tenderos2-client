// The agent box's server side (docs/AGENT.md): administrators only. It forwards to the agent
// service (AGENT_URL, agent/server.mjs) with the shared token; the browser never sees either.
//   GET  /api/agent/status                 is the box on for this user; is this a preview
//   GET  /api/agent/runs                   the requests
//   POST /api/agent/runs                   a new request { text, page }
//   GET  /api/agent/runs/<id>              one request with its log
//   POST /api/agent/runs/<id>/message      a follow-up { text }
//   POST /api/agent/runs/<id>/action       { action: preview | apply | discard | undo }
//   POST /api/agent/runs/<id>/stop
//   GET  /api/agent/diagnose               each link of the chain, checked, with the reason where one fails
import http from "node:http";
import dns from "node:dns/promises";
import { currentUserWithAccess, handler, HttpError } from "@/lib/auth";
import { logEvent } from "@/lib/activity";

export const dynamic = "force-dynamic";
const AGENT_URL = process.env.AGENT_URL || "";
const AGENT_TOKEN = process.env.AGENT_TOKEN || "";
const PREVIEW = process.env.TENDEROS_PREVIEW || null;
// the box is shown only where the installation switches it on (AGENT_BOX=1): elsewhere changes are
// asked for with "Send a comment" (docs/COMMENTS.md) and made by the people who maintain it
const BOX = process.env.AGENT_BOX === "1";

/**
 * One call to the agent service on a connection of its own (no pool: the agent's container is
 * replaced on every restart, and a kept connection would point at the one before).
 */
function agentCall(path, { method = "GET", body = null, timeoutMs = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    let target;
    try { target = new URL(`${AGENT_URL}/${path}`); } catch { reject(new Error(`AGENT_URL is not an address: ${AGENT_URL}`)); return; }
    const req = http.request(target, { method, agent: false, timeout: timeoutMs, headers: { "x-agent-token": AGENT_TOKEN, connection: "close", ...(body ? { "content-type": "application/json", "content-length": Buffer.byteLength(body) } : {}) } }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (c) => { text += c; });
      res.on("end", () => { let data; try { data = JSON.parse(text); } catch { data = { error: `The agent service sent no JSON (status ${res.statusCode}): ${text.slice(0, 120)}` }; } resolve({ status: res.statusCode || 502, data }); });
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error("no answer in time"), { code: "TIMEOUT" })));
    req.on("error", (err) => reject(Object.assign(new Error(`${err.code || "error"}${err.message && err.message !== err.code ? `: ${err.message}` : ""}`), { code: err.code })));
    if (body) req.write(body);
    req.end();
  });
}

/** Every link from this web app to a change going live, checked one by one. */
async function diagnose() {
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok, detail: String(detail || "").slice(0, 400) });
  add("Agent box in this installation", Boolean(AGENT_URL && AGENT_TOKEN), AGENT_URL ? `the web app calls ${AGENT_URL}${AGENT_TOKEN ? "" : "; AGENT_TOKEN is not set"}` : "AGENT_URL is not set: on the server, sudo bash deploy/agent/install.sh");
  if (!AGENT_URL || !AGENT_TOKEN) return { checks, deployLog: [] };
  const host = (() => { try { return new URL(AGENT_URL).hostname; } catch { return ""; } })();
  try { const found = await dns.lookup(host, { all: true }); add("The agent's address", true, `${host} is ${found.map((f) => f.address).join(", ")}`); } catch (err) { add("The agent's address", false, `${host} is not found from the web app (${err.code || err.message}): the agent container is not on the web app's network; on the server, cd /opt/tenderos && sudo docker compose up -d`); }
  try { const h = await agentCall("health", { timeoutMs: 8000 }); add("The agent service answers", h.status === 200, `status ${h.status}`); } catch (err) { add("The agent service answers", false, `${err.message}: on the server, sudo docker compose ps agent && sudo docker compose logs --tail 30 agent`); return { checks, deployLog: [] }; }
  try {
    const d = await agentCall("diagnostics", { timeoutMs: 40000 });
    if (d.status === 401) add("The shared token", false, "the agent does not accept the web app's token: the two containers were started with different AGENT_TOKEN values; on the server, cd /opt/tenderos && sudo docker compose up -d --force-recreate web agent");
    else if (d.status !== 200) add("The agent's own checks", false, d.data.error || `status ${d.status}`);
    else { add("The shared token", true, "accepted"); checks.push(...(d.data.checks || [])); return { checks, deployLog: d.data.deployLog || [], serviceLog: d.data.serviceLog || [], agentStarted: d.data.started }; }
  } catch (err) { add("The agent's own checks", false, err.message); }
  return { checks, deployLog: [] };
}

async function forward(req, { params }) {
  const user = await currentUserWithAccess();
  if (!user) throw new HttpError(401, "Sign in required.");
  const { path } = await params;
  const admin = user.role === "admin";
  if (path.length === 1 && path[0] === "status") {
    return Response.json({ enabled: Boolean(admin && BOX && AGENT_URL && AGENT_TOKEN && !PREVIEW), preview: PREVIEW, admin });
  }
  if (!admin) throw new HttpError(403, "Administrator access required.");
  if (path.length === 1 && path[0] === "diagnose" && req.method === "GET" && !PREVIEW) return Response.json(await diagnose());
  if (!BOX || !AGENT_URL || !AGENT_TOKEN || PREVIEW) throw new HttpError(404, "The agent box is not switched on in this installation.");
  if (path[0] !== "runs" || path.length > 3 || !path.every((p) => /^[\w-]+$/.test(p))) throw new HttpError(404, "Not found.");
  let body = null;
  if (req.method === "POST") {
    const given = await req.json().catch(() => ({}));
    body = JSON.stringify({ text: given.text, page: given.page, action: given.action, user: user.name || user.email });
  }
  let res;
  try {
    res = await agentCall(path.join("/"), { method: req.method, body });
  } catch (err) {
    throw new HttpError(502, `The agent service does not answer (${err.message}). Open Diagnostics below for where it stops.`);
  }
  const data = res.data;
  if (req.method === "POST" && res.status < 300) {
    await logEvent({ user, kind: "agent", detail: { what: path[2] || "request", run: data.run?.id || path[1] || null, action: body ? JSON.parse(body).action || null : null }, req });
  }
  return Response.json(data, { status: res.status });
}

export const GET = handler(forward);
export const POST = handler(forward);
