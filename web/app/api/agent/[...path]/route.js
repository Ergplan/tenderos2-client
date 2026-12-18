// The agent box's server side (docs/AGENT.md): administrators only. It forwards to the agent
// service (AGENT_URL, agent/server.mjs) with the shared token; the browser never sees either.
//   GET  /api/agent/status                 is the box on for this user; is this a preview
//   GET  /api/agent/runs                   the requests
//   POST /api/agent/runs                   a new request { text, page }
//   GET  /api/agent/runs/<id>              one request with its log
//   POST /api/agent/runs/<id>/message      a follow-up { text }
//   POST /api/agent/runs/<id>/action       { action: preview | apply | discard | undo }
//   POST /api/agent/runs/<id>/stop
import { currentUserWithAccess, handler, HttpError } from "@/lib/auth";
import { logEvent } from "@/lib/activity";

export const dynamic = "force-dynamic";
const AGENT_URL = process.env.AGENT_URL || "";
const AGENT_TOKEN = process.env.AGENT_TOKEN || "";
const PREVIEW = process.env.TENDEROS_PREVIEW || null;

async function forward(req, { params }) {
  const user = await currentUserWithAccess();
  if (!user) throw new HttpError(401, "Sign in required.");
  const { path } = await params;
  const admin = user.role === "admin";
  if (path.length === 1 && path[0] === "status") {
    return Response.json({ enabled: Boolean(admin && AGENT_URL && AGENT_TOKEN && !PREVIEW), preview: PREVIEW, admin });
  }
  if (!admin) throw new HttpError(403, "Administrator access required.");
  if (!AGENT_URL || !AGENT_TOKEN || PREVIEW) throw new HttpError(404, "The agent box is not switched on in this installation.");
  if (path[0] !== "runs" || path.length > 3 || !path.every((p) => /^[\w-]+$/.test(p))) throw new HttpError(404, "Not found.");
  let body = null;
  if (req.method === "POST") {
    const given = await req.json().catch(() => ({}));
    body = JSON.stringify({ text: given.text, page: given.page, action: given.action, user: user.name || user.email });
  }
  let res;
  try {
    res = await fetch(`${AGENT_URL}/${path.join("/")}`, { method: req.method, headers: { "x-agent-token": AGENT_TOKEN, ...(body ? { "content-type": "application/json" } : {}) }, body, cache: "no-store" });
  } catch (err) {
    throw new HttpError(502, `The agent service does not answer (${err.message}).`);
  }
  const data = await res.json().catch(() => ({ error: "The agent service sent no answer." }));
  if (req.method === "POST" && res.ok) {
    await logEvent({ user, kind: "agent", detail: { what: path[2] || "request", run: data.run?.id || path[1] || null, action: body ? JSON.parse(body).action || null : null }, req });
  }
  return Response.json(data, { status: res.status });
}

export const GET = handler(forward);
export const POST = handler(forward);
