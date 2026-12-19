// Comments on any section of any page (docs/COMMENTS.md): a signed-in user clicks a section or an
// element with "Send a comment" on, writes what should change, and the comment is kept here and
// emailed, through Resend, to the people who maintain this installation. Server-only.
//
//   RESEND_API_KEY   the Resend API key; without it comments are kept but not emailed
//   COMMENTS_TO      who receives them (one address, or several separated by commas)
//   COMMENTS_FROM    the sender, on a domain verified in Resend (default: Resend's test sender,
//                    which delivers only to the Resend account's own address)
import { query } from "./db";
import { HttpError } from "./httpError";

const str = (v, max) => String(v ?? "").slice(0, max);
const RESEND_URL = "https://api.resend.com/emails";

export function commentsMail() {
  const to = String(process.env.COMMENTS_TO || "").split(",").map((s) => s.trim()).filter((s) => s.includes("@"));
  return { key: process.env.RESEND_API_KEY || "", to, from: process.env.COMMENTS_FROM || "TenderOS comments <onboarding@resend.dev>" };
}

/** The email of one comment: where it was made, on what, and what it says. */
export function commentEmail(c, { site = "" } = {}) {
  const where = [c.tab_label || c.tab, c.step_label && `step “${c.step_label}”`, c.section_title && `section ${c.section_index ? `${c.section_index} ` : ""}“${c.section_title}”`].filter(Boolean).join(" › ");
  const on = c.element_label ? `${c.element_kind || "element"} “${c.element_label}”${c.element_value ? ` (shows: ${c.element_value})` : ""}` : "";
  const subject = `TenderOS comment #${c.seq}: ${where || "a page"}`.slice(0, 180);
  const text = [
    `Comment #${c.seq} from ${c.by_name || c.by_email}${c.by_email && c.by_name ? ` <${c.by_email}>` : ""}`,
    site ? `Installation: ${site}` : null,
    `Where: ${where || "–"}`,
    on ? `On: ${on}` : null,
    c.element_key ? `Element id: ${c.element_key}` : null,
    c.page_url ? `Page: ${c.page_url}` : null,
    "",
    c.comment,
    ...(c.boxes?.length ? ["", `Boxes in that section: ${c.boxes.join("; ")}`] : []),
  ].filter((l) => l !== null).join("\n");
  return { subject, text };
}

/** Send one email through Resend; never throws. Returns { sent, error }. */
export async function sendViaResend({ subject, text, replyTo = "" }, fetchImpl = fetch) {
  const m = commentsMail();
  if (!m.key) return { sent: false, error: "RESEND_API_KEY is not set" };
  if (!m.to.length) return { sent: false, error: "COMMENTS_TO is not set" };
  try {
    const res = await fetchImpl(RESEND_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${m.key}`, "content-type": "application/json" },
      body: JSON.stringify({ from: m.from, to: m.to, subject, text, ...(replyTo.includes("@") ? { reply_to: replyTo } : {}) }),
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
  const { rows } = await query(
    `INSERT INTO comments (user_id, by_name, by_email, org, tab, tab_label, step, step_label, section_key, section_index, section_title, boxes, page_url,
       element_kind, element_label, element_value, element_key, comment)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15, $16, $17, $18) RETURNING *`,
    [user.id, str(user.name, 120), str(user.email, 200), str(user.org, 120), str(body.tab, 40), str(body.tabLabel, 80), str(body.step, 60), str(body.stepLabel, 120),
      str(body.sectionKey, 200), str(body.sectionIndex, 20), str(body.sectionTitle, 200), JSON.stringify(boxes), str(body.pageUrl, 500),
      str(el.kind, 20), str(el.label, 200), str(el.value, 200), str(el.testId, 120), comment],
  );
  const row = rows[0];
  const mail = await sendViaResend({ ...commentEmail(row, { site }), replyTo: row.by_email });
  await query("UPDATE comments SET emailed_at = $2, email_error = $3 WHERE id = $1", [row.id, mail.sent ? new Date().toISOString() : null, mail.sent ? "" : str(mail.error, 400)]);
  return { id: row.id, seq: row.seq, emailed: mail.sent, emailError: mail.sent ? "" : mail.error };
}

/** The latest comments, for an administrator: what was said, where, and whether the email went. */
export async function listComments({ limit = 100 } = {}) {
  const { rows } = await query(
    `SELECT id, seq, by_name, by_email, tab_label, step_label, section_title, element_label, comment, page_url, created_at, emailed_at, email_error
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
