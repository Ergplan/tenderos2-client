// "Do it for me" (docs/HELP.md): one step of the assistant's task.
//   POST /api/help/agent   any signed-in user: { messages, tab, tabLabel, taskId } → { taskId, content, stop }
// The browser carries out the tool calls in content on the page and posts again with their results.
import { currentUserWithAccess, handler, HttpError } from "@/lib/auth";
import { agentStep } from "@/lib/helpAgent";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export const POST = handler(async (req) => {
  const user = await currentUserWithAccess();
  if (!user) throw new HttpError(401, "Sign in required.");
  const body = (await req.json().catch(() => ({}))) || {};
  return Response.json(await agentStep(user, body));
});
