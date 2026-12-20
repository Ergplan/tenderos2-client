// Comments on any section of any page (docs/COMMENTS.md).
//   POST /api/comments            any signed-in user: keep the comment and email it (Resend)
//   GET  /api/comments            administrators: the latest comments and whether each email went
//   POST /api/comments?resend=1   administrators: send again the ones whose email did not go
import { currentUserWithAccess, handler, HttpError, mayUse } from "@/lib/auth";
import { addComment, commentsMail, listComments, resendFailed } from "@/lib/comments";
import { logEvent } from "@/lib/activity";

export const dynamic = "force-dynamic";
const siteOf = (req) => process.env.APP_URL || req.headers.get("x-forwarded-host") || req.headers.get("host") || "";

export const POST = handler(async (req) => {
  const user = await currentUserWithAccess();
  if (!user) throw new HttpError(401, "Sign in required.");
  if (new URL(req.url).searchParams.get("resend")) {
    if (user.role !== "admin") throw new HttpError(403, "Administrator access required.");
    return Response.json(await resendFailed({ site: siteOf(req) }));
  }
  if (!mayUse(user, "comments")) throw new HttpError(403, "Comments are not part of your licence. Ask your administrator.");
  const body = (await req.json().catch(() => ({}))) || {};
  const out = await addComment(user, body, { site: siteOf(req) });
  await logEvent({ user, kind: "comment", detail: { seq: out.seq, tab: String(body.tab || "").slice(0, 40), emailed: out.emailed }, req });
  // the sender is told it was recorded either way; why an email did not go is the administrator's to see
  return Response.json({ item: { id: out.id, seq: out.seq, emailed: out.emailed } }, { status: 201 });
});

export const GET = handler(async () => {
  const user = await currentUserWithAccess();
  if (!user) throw new HttpError(401, "Sign in required.");
  if (user.role !== "admin") throw new HttpError(403, "Administrator access required.");
  const m = commentsMail();
  return Response.json({ items: await listComments(), mail: { key: Boolean(m.key), to: m.to.length, from: m.from } });
});
