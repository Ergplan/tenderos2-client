// What the help bot calls (docs/HELP.md): /api/comments keeps a comment and emails it; /api/help
// answers a question from the prebuilt answers, or with the Claude API when none fits.
const post = async (url, body, fallback) => {
  const res = await fetch(url, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${fallback} (${res.status}).`);
  return data;
};

/** Where a comment goes: kept, and emailed to the people who maintain this installation. */
export const COMMENTS = {
  raise: async (body) => (await post("/api/comments", body, "The comment could not be sent")).item,
};

/** Ask a question: { source: "faq" | "claude" | "none", answer, related: [{ id, q }] }. */
export const ask = (body) => post("/api/help", body, "The question could not be answered");

export const sentNotice = (item) => (item.emailed ? `Comment #${item.seq} sent to the TenderOS team. Thank you.` : `Comment #${item.seq} recorded. Thank you.`);
