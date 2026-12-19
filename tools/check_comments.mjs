// Checks for comments on any section (web/lib/comments.js, docs/COMMENTS.md): the email a comment
// becomes (who, where, on what, the words), and the call to Resend: the key, the recipients, the
// sender and the reply-to; what comes back when the key or the recipient is missing, when Resend
// refuses, and when it cannot be reached. No network: Resend is a stand-in. The database part is
// not checked here.
// Run from the repository root:   node tools/check_comments.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// web/lib/comments.js imports the database and Next's error type: take its pure functions by source
const src = readFileSync(new URL("../web/lib/comments.js", import.meta.url), "utf8")
  .replace(/^import .*$/gm, "")
  .replace(/export /g, "");
const { commentsMail, commentEmail, sendViaResend } = new Function(`${src}; return { commentsMail, commentEmail, sendViaResend };`)();

const row = {
  seq: 7, by_name: "Asha Rao", by_email: "asha@client.example", tab: "dmrc", tab_label: "DMRC Bid", step_label: "Bid inputs",
  section_index: "3.2", section_title: "The battery's hours", element_kind: "choice", element_label: "150 MW × 4 h, then 85 MW × 1 h", element_value: "selected",
  element_key: "dmrc-nightplan-evening", page_url: "https://site.example/", comment: "Please add a 140 MW × 4 h option.", boxes: ["Hour", "Sized for, MW"],
};
const mail = commentEmail(row, { site: "site.example" });
assert.equal(mail.subject, "TenderOS comment #7: DMRC Bid › step “Bid inputs” › section 3.2 “The battery's hours”");
for (const part of ["Comment #7 from Asha Rao <asha@client.example>", "Installation: site.example", "Where: DMRC Bid › step “Bid inputs” › section 3.2 “The battery's hours”",
  "On: choice “150 MW × 4 h, then 85 MW × 1 h” (shows: selected)", "Element id: dmrc-nightplan-evening", "Page: https://site.example/", "Please add a 140 MW × 4 h option.", "Boxes in that section: Hour; Sized for, MW"]) {
  assert.ok(mail.text.includes(part), part);
}
// a comment on a bare page still makes a readable email
const bare = commentEmail({ seq: 8, by_email: "x@y.example", comment: "Hello", boxes: [] });
assert.equal(bare.subject, "TenderOS comment #8: a page");
assert.ok(bare.text.startsWith("Comment #8 from x@y.example\nWhere: –\n\nHello"));

const env = (o) => { for (const k of ["RESEND_API_KEY", "COMMENTS_TO", "COMMENTS_FROM"]) delete process.env[k]; Object.assign(process.env, o); };

// ---- nothing set: kept, not sent, and it says why
env({});
assert.deepEqual(await sendViaResend(mail), { sent: false, error: "RESEND_API_KEY is not set" });
env({ RESEND_API_KEY: "re_test" });
assert.deepEqual(await sendViaResend(mail), { sent: false, error: "COMMENTS_TO is not set" });

// ---- the call Resend gets
env({ RESEND_API_KEY: "re_test", COMMENTS_TO: " one@maintainer.example , two@maintainer.example, not-an-address " });
assert.deepEqual(commentsMail().to, ["one@maintainer.example", "two@maintainer.example"]);
assert.equal(commentsMail().from, "TenderOS comments <onboarding@resend.dev>", "Resend's test sender until a domain is verified");
let seen = null;
const ok = async (url, init) => { seen = { url, init }; return { ok: true, status: 200, json: async () => ({ id: "x" }) }; };
assert.deepEqual(await sendViaResend({ ...mail, replyTo: row.by_email }, ok), { sent: true, error: "" });
assert.equal(seen.url, "https://api.resend.com/emails");
assert.equal(seen.init.method, "POST");
assert.equal(seen.init.headers.authorization, "Bearer re_test");
const sent = JSON.parse(seen.init.body);
assert.deepEqual(sent.to, ["one@maintainer.example", "two@maintainer.example"]);
assert.equal(sent.reply_to, "asha@client.example", "a reply goes to the person who commented");
assert.equal(sent.subject, mail.subject);
assert.equal(sent.text, mail.text);
env({ RESEND_API_KEY: "re_test", COMMENTS_TO: "one@maintainer.example", COMMENTS_FROM: "TenderOS <comments@client.example>" });
await sendViaResend(mail, ok);
assert.equal(JSON.parse(seen.init.body).from, "TenderOS <comments@client.example>");
assert.equal(JSON.parse(seen.init.body).reply_to, undefined);

// ---- Resend refuses, or cannot be reached: the reason is kept, nothing throws
const refused = async () => ({ ok: false, status: 403, json: async () => ({ message: "You can only send testing emails to your own email address" }) });
assert.deepEqual(await sendViaResend(mail, refused), { sent: false, error: "Resend answered 403: You can only send testing emails to your own email address" });
const down = async () => { throw new Error("getaddrinfo ENOTFOUND api.resend.com"); };
assert.deepEqual(await sendViaResend(mail, down), { sent: false, error: "Resend could not be reached: getaddrinfo ENOTFOUND api.resend.com" });

// ---- the wiring: every signed-in user, the settings reach the web app, the agent box is off by default
const main = readFileSync(new URL("../web/src/main.jsx", import.meta.url), "utf8");
const api = readFileSync(new URL("../web/src/help/api.js", import.meta.url), "utf8");
assert.ok(api.includes('post("/api/comments"') && main.includes('import { COMMENTS, sentNotice } from "./help/api"') && main.includes("requests={COMMENTS}"), "the comment mode sends to /api/comments");
const route = readFileSync(new URL("../web/app/api/comments/route.js", import.meta.url), "utf8");
assert.ok(/POST = handler\(async \(req\) => \{\s+const user = await currentUserWithAccess\(\);\s+if \(!user\) throw new HttpError\(401/.test(route), "any signed-in user may comment");
const compose = readFileSync(new URL("../docker-compose.yml", import.meta.url), "utf8");
for (const k of ["RESEND_API_KEY", "COMMENTS_TO", "COMMENTS_FROM"]) assert.ok(compose.includes(`${k}: \${${k}:-}`), `${k} reaches the web app`);
const agentRoute = readFileSync(new URL("../web/app/api/agent/[...path]/route.js", import.meta.url), "utf8");
assert.ok(agentRoute.includes('process.env.AGENT_BOX === "1"'), "the agent box is off unless asked for");
const migration = readFileSync(new URL("../web/db/migrations/024_comments.sql", import.meta.url), "utf8");
for (const col of ["comment       text NOT NULL", "emailed_at", "email_error", "element_key", "section_title"]) assert.ok(migration.includes(col), col);

console.log("ok: comments: the email of a comment, the Resend call and its failures, the wiring");
