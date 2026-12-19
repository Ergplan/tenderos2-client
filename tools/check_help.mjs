// Checks for the help bot (docs/HELP.md): the prebuilt questions and answers are well formed; a
// typed question finds its prebuilt answer (each entry's own phrasings, and a reworded question per
// entry from tools/help_cases.json) and a question the set does not cover finds none; the request
// the model gets when no prebuilt answer fits, and what becomes of its reply; the Claude Code
// prompt and the picture in a comment's email. No network and no database: both are stand-ins.
// Run from the repository root:   node tools/check_help.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const load = (p, names, scope = {}) => {
  const src = read(p).replace(/^import .*$/gm, "").replace(/export default /g, "").replace(/export /g, "");
  return new Function(...Object.keys(scope), `${src}; return { ${names.join(", ")} };`)(...Object.values(scope));
};

const { FAQ, SUGGESTED } = load("web/src/help/faq.js", ["FAQ", "SUGGESTED"]);
const { APP_GUIDE } = load("web/src/help/guide.js", ["APP_GUIDE"]);
const { buildIndex, findAnswer, rank, stems, THRESHOLD } = load("web/src/help/match.js", ["buildIndex", "findAnswer", "rank", "stems", "THRESHOLD"]);
const { TAB_CATALOG } = load("web/lib/tabs.js", ["TAB_CATALOG"]);
const cases = JSON.parse(read("tools/help_cases.json"));

// ---- the prebuilt set is well formed
const tabIds = new Set(TAB_CATALOG.map((t) => t.id));
const ids = new Set();
assert.ok(FAQ.length >= 60, `at least 60 prebuilt answers (${FAQ.length})`);
for (const f of FAQ) {
  assert.match(f.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, f.id);
  assert.ok(!ids.has(f.id), `one entry per id: ${f.id}`);
  ids.add(f.id);
  assert.ok(Array.isArray(f.q) && f.q.length >= 3, `${f.id}: three phrasings or more`);
  assert.ok(typeof f.a === "string" && f.a.trim().length >= 20, `${f.id}: an answer`);
  for (const t of f.tabs || []) assert.ok(tabIds.has(t), `${f.id}: tab ${t}`);
  // nothing that must not be shown to a user: addresses, machines, keys
  assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}|\b\d{1,3}(\.\d{1,3}){3}\b|sk-ant-|re_[A-Za-z0-9]{8}/.test(`${f.a} ${f.q.join(" ")}`), `${f.id}: no address, machine or key`);
}
for (const [tab, list] of Object.entries(SUGGESTED)) {
  assert.ok(tab === "general" || tabIds.has(tab), `suggested for a tab that exists: ${tab}`);
  for (const id of list) assert.ok(ids.has(id), `suggested ${tab}: ${id}`);
}
assert.ok(SUGGESTED.general?.length >= 3, "general suggestions");
assert.ok(APP_GUIDE.split(/\s+/).length >= 1200, "the guide the model answers from");
assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}|\b\d{1,3}(\.\d{1,3}){3}\b|sk-ant-/.test(APP_GUIDE), "the guide: no address, machine or key");

// ---- matching
assert.deepEqual([...stems("How do I download the Excel workbook?")].sort(), ["download", "excel"]);
assert.deepEqual([...stems("exporting the spreadsheet")].sort(), ["download", "excel"]);
const index = buildIndex(FAQ);
// each entry's own phrasings find it
let own = 0;
let ownMiss = [];
for (const f of FAQ) {
  for (const q of f.q) {
    own += 1;
    const hit = findAnswer(index, q, { tab: f.tabs?.[0] || "" });
    if (hit?.entry.id !== f.id) ownMiss.push(`${f.id}: “${q}” → ${hit?.entry.id || "none"}`);
  }
}
assert.ok(ownMiss.length <= own * 0.03, `an entry's own phrasing finds it (${ownMiss.length} of ${own} do not):\n${ownMiss.join("\n")}`);

// a reworded question finds its entry; a question outside the set finds nothing
const worded = cases.filter((c) => c.id);
const outside = cases.filter((c) => !c.id);
assert.ok(worded.length >= 60 && outside.length >= 15, "the cases: a reworded question for most entries, and questions outside the set");
for (const c of worded) assert.ok(ids.has(c.id), `case for an entry that exists: ${c.id}`);
const tabOf = (id) => FAQ.find((f) => f.id === id)?.tabs?.[0] || "";
let right = 0;
const wrong = [];
const missed = [];
for (const c of worded) {
  const hit = findAnswer(index, c.ask, { tab: tabOf(c.id) });
  if (hit?.entry.id === c.id) right += 1;
  else if (hit) wrong.push(`“${c.ask}” → ${hit.entry.id} (${hit.score}), wanted ${c.id}`);
  else missed.push(`“${c.ask}” (${c.id}; best ${rank(index, c.ask)[0]?.entry.id || "none"} ${rank(index, c.ask)[0]?.score ?? 0})`);
}
const stray = outside.map((c) => ({ c, hit: findAnswer(index, c.ask) })).filter((x) => x.hit).map((x) => `“${x.c.ask}” → ${x.hit.entry.id} (${x.hit.score})`);
if (process.argv.includes("--report")) {
  console.log(`reworded: ${right} of ${worded.length} found, ${wrong.length} wrong, ${missed.length} left to the model; outside: ${stray.length} of ${outside.length} answered; threshold ${THRESHOLD}`);
  for (const l of [...wrong.map((w) => `WRONG ${w}`), ...stray.map((w) => `STRAY ${w}`), ...missed.map((w) => `MISS  ${w}`)]) console.log(l);
}
// a wrong prebuilt answer is worse than none (none goes to the model), so the bars differ
assert.ok(wrong.length <= worded.length * 0.04, `a reworded question does not get another entry's answer (${wrong.length}):\n${wrong.join("\n")}`);
assert.ok(right >= worded.length * 0.6, `most reworded questions find their prebuilt answer (${right} of ${worded.length})`);
assert.ok(stray.length <= outside.length * 0.05, `a question outside the set gets no prebuilt answer (${stray.length} do):\n${stray.join("\n")}`);

// ---- the model, when no prebuilt answer fits
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
class APIError extends Error { constructor(status, message) { super(message); this.status = status; } }
const Anthropic = Object.assign(function Anthropic() {}, { APIError });
const logged = [];
let claudeToday = 0;
const query = async (sql, params) => {
  if (/count\(\*\)/.test(sql)) return { rows: [{ n: claudeToday }] };
  if (/INSERT INTO help_questions/.test(sql)) { logged.push(params); return { rows: [] }; }
  return { rows: [] };
};
const help = load("web/lib/help.js", ["helpSystem", "askClaude", "answerQuestion", "HELP_MODEL"], { Anthropic, query, HttpError, getSecret: async () => "", FAQ, APP_GUIDE, buildIndex, findAnswer });
delete process.env.HELP_MODEL;
delete process.env.HELP_DAILY_LIMIT;
delete process.env.HELP_ANTHROPIC_API_KEY;
const sys = help.helpSystem();
assert.equal(sys, help.helpSystem(), "the system text is the same every time, so it is cached");
assert.ok(sys.includes(APP_GUIDE.trim()) && sys.includes(FAQ[0].a) && sys.includes("NO_ANSWER"));
const calls = [];
const stub = (reply) => ({ messages: { create: async (req) => { calls.push(req); if (reply instanceof Error) throw reply; return reply; } } });
const said = (text, extra = {}) => ({ model: "served-model", stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text }], usage: { input_tokens: 12, output_tokens: 34, cache_read_input_tokens: 5000 }, ...extra });
const user = { id: "u1", email: "asha@client.example" };
const OUTSIDE = "what colour is the sky on mars zzqx";

// a prebuilt answer: no call to the model, and it is logged as such
let out = await help.answerQuestion(user, { question: FAQ[0].q[0], tab: FAQ[0].tabs?.[0] || "" }, { client: stub(said("never")) });
assert.equal(out.source, "faq");
assert.equal(out.answer, FAQ[0].a);
assert.equal(calls.length, 0);
assert.equal(logged.at(-1)[4], "faq");
assert.equal(logged.at(-1)[5], FAQ[0].id);

// no prebuilt answer: the model is asked, with the cached system text, the tab and the earlier turns
out = await help.answerQuestion(user, { question: OUTSIDE, tab: "dmrc", tabLabel: "DMRC Bid", history: [{ who: "bot", text: "dropped: a conversation starts with the user" }, { who: "you", text: "earlier question" }, { who: "bot", text: "earlier answer" }] }, { client: stub(said("Open the DMRC Bid tab.")) });
assert.deepEqual(out, { source: "claude", answer: "Open the DMRC Bid tab.", related: [] });
const req = calls.at(-1);
assert.equal(req.model, "claude-opus-5-5");
assert.deepEqual(req.output_config, { effort: "low" });
assert.deepEqual(req.system, [{ type: "text", text: sys, cache_control: { type: "ephemeral" } }]);
assert.deepEqual(req.messages, [{ role: "user", content: "earlier question" }, { role: "assistant", content: "earlier answer" }, { role: "user", content: `(I am on the DMRC Bid tab.)\n${OUTSIDE}` }]);
assert.ok(!("temperature" in req) && !("thinking" in req));
assert.deepEqual(logged.at(-1).slice(4, 6), ["claude", ""]);
assert.deepEqual(logged.at(-1).slice(8, 12), ["served-model", 12, 34, 5000]);
process.env.HELP_MODEL = "another-model";
await help.answerQuestion(user, { question: OUTSIDE }, { client: stub(said("x")) });
assert.equal(calls.at(-1).model, "another-model");
delete process.env.HELP_MODEL;

// the model has no answer, declines, or fails: the user is offered to send the question on
for (const reply of [said("NO_ANSWER"), said("", { stop_reason: "refusal", content: [] }), new APIError(529, "overloaded")]) {
  out = await help.answerQuestion(user, { question: OUTSIDE }, { client: stub(reply) });
  assert.equal(out.source, "none");
  assert.match(out.answer, /Send it to the TenderOS team/);
  assert.equal(logged.at(-1)[4], "none");
}
assert.match(logged.at(-1)[12], /^529: overloaded/);
// the day's limit: the model is not asked again
claudeToday = 30;
const before = calls.length;
out = await help.answerQuestion(user, { question: OUTSIDE }, { client: stub(said("x")) });
assert.equal(out.source, "none");
assert.equal(calls.length, before);
assert.equal(logged.at(-1)[12], "daily limit");
claudeToday = 0;
// no key: only the prebuilt answers
out = await help.answerQuestion(user, { question: OUTSIDE });
assert.equal(out.source, "none");
assert.equal(logged.at(-1)[12], "no key");
await assert.rejects(help.answerQuestion(user, { question: " " }), /Type the question/);

// ---- a comment's email: the Claude Code prompt and the picture
const comments = load("web/lib/comments.js", ["commentEmail", "claudeCodePrompt", "imageAttachment", "sendViaResend"], { query, HttpError });
delete process.env.COMMENTS_REPO;
const row = {
  seq: 12, by_name: "Asha Rao", by_email: "asha@client.example", tab: "dmrc", tab_label: "DMRC Bid", step: "inputs", step_label: "Bid inputs", section_index: "3.2", section_title: "The battery's hours",
  element_kind: "", element_label: "", element_value: "", element_key: "", page_url: "https://site.example/?tab=dmrc", comment: "These two should be one box.", boxes: ["Hour"],
  circled: [{ kind: "box", label: "Solar, MW", value: "400", testId: "dmrc-solar-mw" }, { kind: "stat", label: "Tariff", value: "₹6.11", testId: "" }], image: "data:image/jpeg;base64,QUJD",
};
const prompt = comments.claudeCodePrompt(row, { hasImage: true });
for (const part of ["Ergplan/tenderos2-client, branch main", "comment #12", '"""\nThese two should be one box.\n"""', "- Tab: DMRC Bid (id dmrc); code in web/src/dmrc", "- Step: Bid inputs (id inputs)", "- Section: 3.2 The battery's hours",
  '- The user drew a circle round: box “Solar, MW” (shows: 400), data-testid="dmrc-solar-mw"; stat “Tariff” (shows: ₹6.11)', "- Page: /?tab=dmrc", "comment-12.jpg", 'Commit as "Comment #12: <what changed>" and push to main', "sudo bash deploy/update.sh"]) {
  assert.ok(prompt.includes(part), part);
}
assert.ok(!/Asha|client\.example|site\.example/.test(prompt), "the prompt names no user and no installation: it ends up in a commit");
const one = comments.claudeCodePrompt({ ...row, circled: [], image: "", element_kind: "button", element_label: "Run the optimiser", element_key: "bid-optimise" });
assert.ok(one.includes('- Element: button “Run the optimiser”, data-testid="bid-optimise"') && !one.includes("Picture:") && !one.includes("drew a circle"));
process.env.COMMENTS_REPO = "Someone/else";
assert.ok(comments.claudeCodePrompt(row).includes("(Someone/else, branch main)"));
delete process.env.COMMENTS_REPO;

assert.deepEqual(comments.imageAttachment(row), { filename: "comment-12.jpg", content: "QUJD" });
assert.equal(comments.imageAttachment({ seq: 1, image: "data:text/html;base64,QUJD" }), null);
assert.equal(comments.imageAttachment({ seq: 1, image: "" }), null);
const mail = comments.commentEmail(row, { site: "site.example" });
assert.ok(mail.text.includes("Circled: box “Solar, MW”; stat “Tariff”") && mail.text.includes("Picture: comment-12.jpg (attached)"));
assert.ok(mail.text.includes("===== Prompt for Claude Code: paste what follows in a session on the repository, with the picture =====") && mail.text.endsWith(prompt));
assert.deepEqual(mail.attachments.map((a) => a.filename), ["comment-12.jpg", "comment-12-prompt.md"]);
assert.equal(Buffer.from(mail.attachments[1].content, "base64").toString("utf8"), prompt);
// Resend gets the attachments
process.env.RESEND_API_KEY = "re_test";
process.env.COMMENTS_TO = "team@maintainer.example";
let sent = null;
const res = await comments.sendViaResend({ ...mail, replyTo: row.by_email }, async (url, init) => { sent = JSON.parse(init.body); return { ok: true, json: async () => ({}) }; });
assert.deepEqual(res, { sent: true, error: "" });
assert.deepEqual(sent.attachments, mail.attachments);
assert.equal(sent.reply_to, "asha@client.example");

console.log(`help bot checks passed: ${FAQ.length} prebuilt answers; ${right} of ${worded.length} reworded questions found, ${wrong.length} wrong, ${missed.length} left to the model; ${outside.length} outside questions unanswered`);
