// Checks for the agent box's service (agent/server.mjs), end to end with a stand-in for Claude Code
// and for the deployer: a request becomes a branch with a commit after its checks pass; a change to
// a protected file, a failing check and a question are each handled; a follow-up continues the same
// request; preview, apply, undo and discard go through the job queue in the order the box allows;
// only the token opens the service. No Docker, no network, no model.
// Run from the repository root:   node tools/check_agent.mjs
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agent-check-"));
const src = path.join(tmp, "live");
const work = path.join(tmp, "work");
fs.mkdirSync(path.join(src, "tools"), { recursive: true });
fs.mkdirSync(path.join(src, "deploy"), { recursive: true });
fs.mkdirSync(work);
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
fs.writeFileSync(path.join(src, "README.md"), "live\n");
fs.writeFileSync(path.join(src, "deploy", "keep.txt"), "x\n");
// the stand-in repository's one check: fails when the file "bad" exists
fs.writeFileSync(path.join(src, "tools", "check_ok.mjs"), 'import fs from "node:fs"; if (fs.existsSync("bad")) { console.error("bad is there"); process.exit(1); } console.log("ok");\n');
git(src, "init", "-q", "-b", "main");
git(src, "-c", "user.name=t", "-c", "user.email=t@t", "add", "-A");
git(src, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "live");

// the stand-in for Claude Code: acts on a word of the request, and prints the stream it would
const fake = path.join(tmp, "claude.mjs");
fs.writeFileSync(fake, `#!/usr/bin/env node
import fs from "node:fs";
const args = process.argv.slice(2);
// asked only for its version (the service's status): answer and touch nothing
if (args.includes("--version")) { console.log("0.0.0 (stand-in)"); process.exit(0); }
const prompt = args[args.indexOf("-p") + 1];
const resume = args.includes("--resume") ? args[args.indexOf("--resume") + 1] : null;
fs.appendFileSync(process.env.FAKE_CALLS, JSON.stringify({ cwd: process.cwd(), resume, args: args.filter((a, i) => i !== args.indexOf("-p") + 1), first: prompt.slice(0, 60) }) + "\\n");
const say = (o) => console.log(JSON.stringify(o));
say({ type: "system", subtype: "init", session_id: "sess-1" });
say({ type: "assistant", message: { content: [{ type: "text", text: "Looking at the request." }, { type: "tool_use", name: "Edit", input: { file_path: "README.md" } }] } });
if (/PROTECTED/.test(prompt)) fs.writeFileSync("deploy/keep.txt", "changed\\n");
else if (/BREAK/.test(prompt)) fs.writeFileSync("bad", "1\\n");
else if (/FIXIT/.test(prompt)) fs.rmSync("bad", { force: true }), fs.appendFileSync("README.md", "fixed\\n");
else if (/QUESTION/.test(prompt)) {}
else if (/CRASH/.test(prompt)) { console.error("no key"); process.exit(3); }
else fs.appendFileSync("README.md", "changed by the agent\\n");
say({ type: "result", result: "Summary: done.", session_id: "sess-1", total_cost_usd: 0.5, is_error: false });
`);
fs.chmodSync(fake, 0o755);
const calls = path.join(tmp, "calls.jsonl");
fs.writeFileSync(calls, "");

const PORT = 18700 + Math.floor(Math.random() * 500);
const child = spawn("node", [path.join(ROOT, "agent", "server.mjs")], {
  env: { ...process.env, AGENT_PORT: String(PORT), AGENT_TOKEN: "tok", AGENT_WORK: work, AGENT_SOURCE: path.join(src, ".git"), AGENT_DEPS: path.join(tmp, "none"), CLAUDE_BIN: fake, FAKE_CALLS: calls, AGENT_SKIP_CHECKS: "" },
  stdio: ["ignore", "pipe", "inherit"],
});
const call = async (p, body, token = "tok") => {
  const res = await fetch(`http://127.0.0.1:${PORT}${p}`, { method: body ? "POST" : "GET", headers: { "x-agent-token": token, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, ...(await res.json()) };
};
const until = async (id, statuses, ms = 20000) => {
  const end = Date.now() + ms;
  for (;;) {
    const r = await call(`/runs/${id}`);
    if (statuses.includes(r.run.status)) return r;
    assert.ok(Date.now() < end, `request ${id} is still ${r.run.status}, not ${statuses}`);
    await new Promise((s) => setTimeout(s, 150));
  }
};
// the deployer's part: answer the newest job as done (or failed)
const deployer = (ok = true, message = "done") => {
  const jobs = fs.readdirSync(path.join(work, "queue")).filter((f) => f.endsWith(".json"));
  assert.equal(jobs.length, 1, "one job waits for the deployer");
  const job = JSON.parse(fs.readFileSync(path.join(work, "queue", jobs[0]), "utf8"));
  fs.writeFileSync(path.join(work, "queue", "done", jobs[0]), JSON.stringify({ id: job.id, action: job.action, ok, message }));
  fs.rmSync(path.join(work, "queue", jobs[0]));
  return job;
};

try {
  await new Promise((resolve) => child.stdout.once("data", resolve));
  // ---- only the token opens it
  assert.equal((await call("/runs", null, "wrong")).status, 401);
  assert.equal((await fetch(`http://127.0.0.1:${PORT}/health`)).status, 200);
  assert.equal((await call("/runs", { text: "x" })).status, 400, "a request needs words");

  // ---- a change: a branch, the checks, a commit, ready to preview
  const made = await call("/runs", { text: "Add a line to the README", page: "DMRC Bid · step “Bid inputs”", user: "Asha" });
  assert.equal(made.status, 201);
  const id = made.run.id;
  assert.equal((await call("/runs", { text: "a second request meanwhile" })).status, 409, "one request at a time");
  const done = await until(id, ["ready"]);
  assert.deepEqual(done.run.files, ["README.md"]);
  assert.deepEqual([done.run.checks.ran, done.run.checks.failed.length], [1, 0]);
  assert.equal(done.run.summary, "Summary: done.");
  assert.equal(done.run.costUsd, 0.5);
  assert.ok(done.log.some((l) => l.includes("Looking at the request.")) && done.log.some((l) => l.includes("· Edit: README.md")), "the box shows what the agent does");
  const tree = path.join(work, "runs", id, "tree");
  assert.equal(git(tree, "rev-parse", "HEAD"), done.run.commit);
  assert.equal(git(tree, "rev-parse", "--abbrev-ref", "HEAD"), `agent/${id}`);
  assert.match(git(tree, "log", "-1", "--format=%s%n%b"), new RegExp(`Agent request ${id}: Add a line to the README[\\s\\S]*Asked by Asha on DMRC Bid`));
  assert.equal(fs.readFileSync(path.join(src, "README.md"), "utf8"), "live\n", "the live checkout is untouched");
  const first = JSON.parse(fs.readFileSync(calls, "utf8").split("\n")[0]);
  assert.equal(fs.realpathSync(first.cwd), fs.realpathSync(tree), "Claude Code works in the request's own copy");
  assert.ok(first.args.includes("stream-json") && first.args.includes("acceptEdits") && first.args.includes("--allowedTools") && !first.args.includes("bypassPermissions"));
  assert.ok(first.first.startsWith("You are working on a client's own copy of TenderOS 2"));

  // ---- the order the box allows: preview, then apply; undo only the last applied
  assert.equal((await call(`/runs/${id}/action`, { action: "apply" })).status, 409, "nothing is applied before it was previewed");
  assert.equal((await call(`/runs/${id}/action`, { action: "preview" })).run.status, "preview_building");
  assert.equal((await call("/runs", { text: "while the preview builds" })).status, 409);
  let job = deployer(false, "docker build failed");
  assert.deepEqual([job.action, job.commit, job.branch], ["preview", done.run.commit, `agent/${id}`]);
  const back = await until(id, ["ready"]);
  assert.equal(back.run.deploy.ok, false, "a failed preview leaves the change ready, with the reason");
  await call(`/runs/${id}/action`, { action: "preview" });
  deployer();
  await until(id, ["previewing"]);
  assert.equal((await call(`/runs/${id}/action`, { action: "apply" })).run.status, "applying");
  deployer(true, "applied");
  const applied = await until(id, ["applied"]);
  assert.ok(applied.run.appliedAt);
  assert.ok(!fs.existsSync(tree), "the working copy goes once the change is applied");

  // ---- a protected file: nothing to preview
  const p = (await call("/runs", { text: "PROTECTED change the deployment" })).run.id;
  const prot = await until(p, ["failed"]);
  assert.match(prot.run.error, /may not change \(deploy\/keep\.txt\)/);
  assert.equal((await call(`/runs/${p}/action`, { action: "preview" })).status, 409);
  assert.equal((await call(`/runs/${p}/action`, { action: "discard" })).status, 200);
  deployer();

  // ---- a failing check, then a follow-up on the same request that fixes it
  const b = (await call("/runs", { text: "BREAK it" })).run.id;
  const broken = await until(b, ["checks_failed"]);
  assert.equal(broken.run.checks.failed[0].check, "check_ok.mjs");
  assert.match(broken.run.checks.failed[0].output, /bad is there/);
  assert.equal((await call(`/runs/${b}/action`, { action: "preview" })).status, 409, "no preview of a change whose checks fail");
  assert.equal((await call(`/runs/${b}/message`, { text: "FIXIT please" })).status, 200);
  const fixed = await until(b, ["ready"]);
  assert.deepEqual(fixed.run.files, ["README.md"]);
  assert.equal(fixed.run.messages.length, 2);
  const lastCall = JSON.parse(fs.readFileSync(calls, "utf8").trim().split("\n").pop());
  assert.equal(lastCall.resume, "sess-1", "the follow-up resumes the same Claude Code session");
  assert.equal(lastCall.first, "FIXIT please", "and sends the follow-up as typed");
  assert.equal(fixed.run.costUsd, 1, "the cost adds up over the follow-ups");

  // ---- undo: only the change applied last
  assert.equal((await call(`/runs/${b}/action`, { action: "undo" })).status, 409);
  assert.equal((await call(`/runs/${id}/action`, { action: "undo" })).run.status, "undoing");
  deployer(true, "back");
  await until(id, ["undone"]);
  await call(`/runs/${b}/action`, { action: "discard" });
  deployer();
  await until(b, ["discarded"]);

  // ---- a question changes nothing; a crash is reported
  const q = (await call("/runs", { text: "QUESTION what does the DMRC tab do?" })).run.id;
  const answered = await until(q, ["answered"]);
  assert.deepEqual(answered.run.files, []);
  const c = (await call("/runs", { text: "CRASH now" })).run.id;
  const crashed = await until(c, ["failed"]);
  assert.match(crashed.run.error, /stopped without a result \(exit 3\): no key/);

  // ---- diagnostics: what the box shows of the service, without the key itself
  const d = await call("/diagnostics");
  const by = Object.fromEntries(d.checks.map((c) => [c.name, c]));
  assert.equal(by["Claude Code signs in with"].ok, false, "neither a subscription token nor a key in this run");
  assert.equal(by.Model.detail, "Claude Code's default");
  assert.equal(by["The application's code"].ok, true);
  assert.match(by["The application's code"].detail, /^main at [0-9a-f]{7,}: live/);
  assert.equal(by["Work directory"].ok, true);
  assert.equal(by["Deployer (preview, apply, undo)"].ok, false, "no deployer in this run: the box says so");
  fs.writeFileSync(path.join(work, "deployer.heartbeat"), String(Math.floor(Date.now() / 1000)));
  fs.writeFileSync(path.join(work, "deployer.log"), "line one\nline two\n");
  const d2 = await call("/diagnostics");
  assert.equal(d2.checks.find((c) => c.name.startsWith("Deployer")).ok, true);
  assert.deepEqual(d2.deployLog, ["line one", "line two"]);
  assert.equal((await call("/diagnostics", null, "wrong")).status, 401);

  const list = await call("/runs");
  assert.equal(list.runs.length, 5);
  assert.equal(list.busy, null);
  console.log("ok: agent service: a request to a checked commit on its own branch; protected files, failing checks, questions and crashes; follow-ups; preview, apply, undo and discard in order; the token");
} finally {
  child.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
