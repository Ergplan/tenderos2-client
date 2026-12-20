// The help bot's answers (docs/HELP.md).
//   POST /api/help   any signed-in user: { question, tab, tabLabel, history, faqId, skipFaq } → { id, source, answer, related, options }
//                    or { feedback: { id, helpful } }: whether that answer helped
//   GET  /api/help   administrators: the latest questions, with where each answer came from
import { currentUserWithAccess, handler, HttpError, mayUse } from "@/lib/auth";
import { answerQuestion, listQuestions, rateAnswer } from "@/lib/help";

export const dynamic = "force-dynamic";

export const POST = handler(async (req) => {
  const user = await currentUserWithAccess();
  if (!user) throw new HttpError(401, "Sign in required.");
  if (!mayUse(user, "helpAsk")) throw new HttpError(403, "The help bot's answers are not part of your licence. Ask your administrator.");
  const body = (await req.json().catch(() => ({}))) || {};
  if (body.feedback) return Response.json(await rateAnswer(user, body.feedback));
  return Response.json(await answerQuestion(user, body));
});

export const GET = handler(async () => {
  const user = await currentUserWithAccess();
  if (!user) throw new HttpError(401, "Sign in required.");
  if (user.role !== "admin") throw new HttpError(403, "Administrator access required.");
  return Response.json(await listQuestions());
});
