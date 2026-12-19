// Comments on any section of any page (docs/COMMENTS.md): a signed-in user clicks a section or an
// element with "Send a comment" on, writes what should change, and the comment is kept here and
// emailed, through Resend, to the people who maintain this installation. A comment may carry a
// picture (the part of the page with the circle the user drew, docs/HELP.md); the email ends with
// a prompt for Claude Code that makes the change in the repository. Server-only.
//
//   RESEND_API_KEY   the Resend API key; without it comments are kept but not emailed
//   COMMENTS_TO      who receives them (one address, or several separated by commas)
//   COMMENTS_FROM    the sender, on a domain verified in Resend (default: Resend's test sender,
//                    which delivers only to the Resend account's own address)
//   COMMENTS_REPO    the repository the prompt names (default Ergplan/tenderos2-client)
import { query } from "./db";
import { HttpError } from "./httpError";

const str = (v, max) => String(v ?? "").slice(0, max);
const RESEND_URL = "https://api.resend.com/emails";
const MAX_IMAGE = 4_200_000; // characters of the data URL: about 3 MB of picture

export function commentsMail() {
  const to = String(process.env.COMMENTS_TO || "").split(",").map((s) => s.trim()).filter((s) => s.includes("@"));
  return { key: process.env.RESEND_API_KEY || "", to, from: process.env.COMMENTS_FROM || "TenderOS comments <onboarding@resend.dev>" };
}

/** Where each tab's code lives, for the prompt. */
const TAB_CODE = {
  tenderBid: "web/src/bid", rtc: "web/src/rtc", seciRtc: "web/src/seci (shared steps in web/src/bid)", bessTender: "web/src/bess", cfd: "web/src/cfd", cfdOwnSolar: "web/src/cfd",
  fdrex: "web/src/fdrex (shared steps in web/src/bid)", peak: "web/src/peak (shared steps in web/src/bid)", dmrc: "web/src/dmrc (shared steps in web/src/bid)", whatIf: "web/src/whatif",
  newTenders: "web/src/market", recentTenders: "web/src/market", teamSetup: "web/src/team", changeRequests: "web/src/feedback",
};
const REPO = () => process.env.COMMENTS_REPO || "Ergplan/tenderos2-client";
const elementLine = (e) => `${e.kind || "element"} “${e.label}”${e.value ? ` (shows: ${e.value})` : ""}${e.testId ? `, data-testid="${e.testId}"` : ""}`;
const whereOf = (c) => [c.tab_label || c.tab, c.step_label && `step “${c.step_label}”`, c.section_title && `section ${c.section_index ? `${c.section_index} ` : ""}“${c.section_title}”`].filter(Boolean).join(" › ");

/**
 * The prompt for Claude Code that a comment becomes: paste it in a session on the repository and
 * the change is made there. It carries the place (tab, step, section, element, what was circled),
 * the user's words, and how to work. No name or address of the user: it ends up in a commit.
 */
export function claudeCodePrompt(c, { hasImage = false } = {}) {
  const circled = Array.isArray(c.circled) ? c.circled.filter((e) => e?.label) : [];
  const single = c.element_label ? { kind: c.element_kind, label: c.element_label, value: c.element_value, testId: c.element_key } : null;
  const lines = [
    `You are working in the TenderOS client repository (${REPO()}, branch main). A user of the installation sent comment #${c.seq} from inside the application. Do what it asks.`,
    "",
    `Comment #${c.seq}, on ${whereOf(c) || "a page"}:`,
    '"""',
    String(c.comment || "").trim(),
    '"""',
    "",
    "Where it is on screen",
    c.tab || c.tab_label ? `- Tab: ${c.tab_label || c.tab}${c.tab ? ` (id ${c.tab})` : ""}${TAB_CODE[c.tab] ? `; code in ${TAB_CODE[c.tab]}` : ""}` : null,
    c.step_label || c.step ? `- Step: ${c.step_label || c.step}${c.step ? ` (id ${c.step})` : ""}` : null,
    c.section_title ? `- Section: ${c.section_index ? `${c.section_index} ` : ""}${c.section_title}` : null,
    single ? `- Element: ${elementLine(single)}` : null,
    circled.length > 1 ? `- The user drew a circle round: ${circled.map(elementLine).join("; ")}` : null,
    c.boxes?.length ? `- Boxes in that section: ${c.boxes.join("; ")}` : null,
    c.page_url ? `- Page: ${String(c.page_url).replace(/^https?:\/\/[^/]+/, "") || "/"}` : null,
    hasImage ? `- Picture: comment-${c.seq}.jpg (attached to the email) shows that part of the page as the user saw it, with the line they drew in red. Look at it first.` : null,
    "",
    "How to work",
    "1. Read docs/dev/DEV-MANUAL.md (the repository map and the conventions). Find the place: search web/src for the data-testid, else for the section's title.",
    "2. If the comment is a question, or it is not clear what should change, change nothing: answer it, or say what has to be asked.",
    "3. Make the smallest change that does what the comment asks and keep everything else as it is. A number on screen stays a formula in the Excel model (web/lib/liveModel.js) when the model changes.",
    "4. Run the checks for the area (node tools/check_*.mjs; pytest tests/engine when the engine changed) and `npm run build` in web/. Add or extend a check where one applies.",
    "5. Update the document that describes the area (docs/).",
    `6. Commit as "Comment #${c.seq}: <what changed>" and push to main. No secrets, no client names and no user names in the commit.`,
    "7. Reply with what changed, and the command that updates the installation: cd /opt/tenderos && sudo bash deploy/update.sh",
  ];
  return lines.filter((l) => l !== null).join("\n");
}

/** The picture a comment carries, as an email attachment: { filename, content (base64) } or null. */
export function imageAttachment(c) {
  const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(c.image || ""));
  return m ? { filename: `comment-${c.seq}.${m[1] === "png" ? "png" : "jpg"}`, content: m[2] } : null;
}

/** The email of one comment: where it was made, on what, what it says, and the prompt for Claude Code. */
export function commentEmail(c, { site = "" } = {}) {
  const where = whereOf(c);
  const on = c.element_label ? `${c.element_kind || "element"} “${c.element_label}”${c.element_value ? ` (shows: ${c.element_value})` : ""}` : "";
  const circled = Array.isArray(c.circled) ? c.circled.filter((e) => e?.label) : [];
  const shot = imageAttachment(c);
  const prompt = claudeCodePrompt(c, { hasImage: Boolean(shot) });
  const subject = `TenderOS comment #${c.seq}: ${where || "a page"}`.slice(0, 180);
  const text = [
    `Comment #${c.seq} from ${c.by_name || c.by_email}${c.by_email && c.by_name ? ` <${c.by_email}>` : ""}`,
    site ? `Installation: ${site}` : null,
    `Where: ${where || "–"}`,
    on ? `On: ${on}` : null,
    c.element_key ? `Element id: ${c.element_key}` : null,
    circled.length > 1 ? `Circled: ${circled.map((e) => `${e.kind || "element"} “${e.label}”`).join("; ")}` : null,
    shot ? `Picture: ${shot.filename} (attached), the part of the page with the line the user drew` : null,
    c.page_url ? `Page: ${c.page_url}` : null,
    "",
    c.comment,
    ...(c.boxes?.length ? ["", `Boxes in that section: ${c.boxes.join("; ")}`] : []),
    "",
    "===== Prompt for Claude Code: paste what follows in a session on the repository" + (shot ? ", with the picture" : "") + " =====",
    "",
    prompt,
  ].filter((l) => l !== null).join("\n");
  const attachments = [...(shot ? [shot] : []), { filename: `comment-${c.seq}-prompt.md`, content: Buffer.from(prompt, "utf8").toString("base64") }];
  return { subject, text, attachments };
}

/** Send one email through Resend; never throws. Returns { sent, error }. */
export async function sendViaResend({ subject, text, replyTo = "", attachments = [] }, fetchImpl = fetch) {
  const m = commentsMail();
  if (!m.key) return { sent: false, error: "RESEND_API_KEY is not set" };
  if (!m.to.length) return { sent: false, error: "COMMENTS_TO is not set" };
  try {
    const res = await fetchImpl(RESEND_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${m.key}`, "content-type": "application/json" },
      body: JSON.stringify({ from: m.from, to: m.to, subject, text, ...(replyTo.includes("@") ? { reply_to: replyTo } : {}), ...(attachments.length ? { attachments } : {}) }),
    });
    if (res.ok) return { sent: true, error: "" };
    const body = await res.json().catch(() => ({}));
    return { sent: false, error: `Resend answered ${res.status}: ${str(body.message || body.error || body.name || "", 300)}` };
  } catch (err) {
    return { sent: false, error: `Resend could not be reached: ${err.message}` };
  }
}

/** Keep a comment and email it. body: what the feedback mode knows of the place (as a change request). */
export async function addComment(user, body, { site = "" } = {}) {
  const comment = str(body.comment, 6000).trim();
  if (!comment) throw new HttpError(400, "Write the comment.");
  const boxes = (Array.isArray(body.boxes) ? body.boxes : []).map((b) => str(b, 120).trim()).filter(Boolean).slice(0, 40);
  const el = body.element && typeof body.element === "object" ? body.element : {};
  const circled = (Array.isArray(body.circled) ? body.circled : []).filter((e) => e && typeof e === "object" && e.label)
    .map((e) => ({ kind: str(e.kind, 20), label: str(e.label, 200), value: str(e.value, 200), testId: str(e.testId, 120) })).slice(0, 8);
  // the picture: a JPEG or PNG data URL, up to about 3 MB; anything else is dropped, the comment is kept
  const image = typeof body.image === "string" && body.image.length <= MAX_IMAGE && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(body.image) ? body.image : "";
  const via = ["click", "draw", "bot", "question"].includes(body.via) ? body.via : "click";
  const { rows } = await query(
    `INSERT INTO comments (user_id, by_name, by_email, org, tab, tab_label, step, step_label, section_key, section_index, section_title, boxes, page_url,
       element_kind, element_label, element_value, element_key, comment, circled, image, via)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15, $16, $17, $18, $19::jsonb, $20, $21) RETURNING *`,
    [user.id, str(user.name, 120), str(user.email, 200), str(user.org, 120), str(body.tab, 40), str(body.tabLabel, 80), str(body.step, 60), str(body.stepLabel, 120),
      str(body.sectionKey, 200), str(body.sectionIndex, 20), str(body.sectionTitle, 200), JSON.stringify(boxes), str(body.pageUrl, 500),
      str(el.kind, 20), str(el.label, 200), str(el.value, 200), str(el.testId, 120), comment, JSON.stringify(circled), image, via],
  );
  const row = rows[0];
  const mail = await sendViaResend({ ...commentEmail(row, { site }), replyTo: row.by_email });
  await query("UPDATE comments SET emailed_at = $2, email_error = $3 WHERE id = $1", [row.id, mail.sent ? new Date().toISOString() : null, mail.sent ? "" : str(mail.error, 400)]);
  return { id: row.id, seq: row.seq, emailed: mail.sent, emailError: mail.sent ? "" : mail.error };
}

/** The latest comments, for an administrator: what was said, where, and whether the email went. */
export async function listComments({ limit = 100 } = {}) {
  const { rows } = await query(
    `SELECT id, seq, by_name, by_email, tab_label, step_label, section_title, element_label, comment, page_url, via, (image <> '') AS has_image, created_at, emailed_at, email_error
     FROM comments ORDER BY created_at DESC LIMIT $1`, [Math.min(500, Math.max(1, limit))]);
  return rows;
}

/** Send again the comments whose email did not go (after the key or the address was put right). */
export async function resendFailed({ site = "" } = {}) {
  const { rows } = await query("SELECT * FROM comments WHERE emailed_at IS NULL ORDER BY created_at LIMIT 50");
  let sent = 0;
  let error = "";
  for (const row of rows) {
    const mail = await sendViaResend({ ...commentEmail(row, { site }), replyTo: row.by_email });
    if (!mail.sent) { error = mail.error; break; }
    await query("UPDATE comments SET emailed_at = now(), email_error = '' WHERE id = $1", [row.id]);
    sent += 1;
  }
  return { waiting: rows.length, sent, error };
}
