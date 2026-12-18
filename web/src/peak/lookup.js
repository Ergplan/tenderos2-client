// The Peak Solar tender for the bid agent: conditions by id or by words (./terms.js), each with its
// document, clause, page and quote. No amendment has been issued, so amendmentChanges returns none.
// Plain JavaScript (no JSX), used in the browser and in Node.
import { PACK } from "./pack.js";
import { TERMS, docById } from "./terms.js";

const words = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9%.]+/g, " ").split(" ").filter((w) => w.length > 2);
const termOut = (t) => ({ id: t.id, group: t.group, condition: t.label, rule: t.display, status: t.status || "in force", ...(t.flag ? { flag: t.flag } : {}), document: docById[t.doc]?.title || t.doc, clause: t.clause, page: t.page, quote: t.quote });

/** Terms matching a query (an exact id, or words scored over label, rule, clause and quote). */
export function tenderLookup(query, limit = 6) {
  const q = String(query || "").trim();
  const exact = TERMS.find((t) => t.id === q);
  if (exact) return [termOut(exact)];
  const qw = words(q);
  if (!qw.length) return [];
  const scored = TERMS.map((t) => {
    const hay = `${t.label} ${t.display} ${t.clause} ${t.group}`.toLowerCase();
    const quote = String(t.quote || "").toLowerCase();
    let score = 0;
    for (const w of qw) { if (hay.includes(w)) score += 3; if (quote.includes(w)) score += 1; }
    return { t, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.t.page - b.t.page);
  return scored.slice(0, limit).map((x) => termOut(x.t));
}

/** What the amendments changed: none has been issued for this RfS yet. */
export function amendmentChanges() {
  return PACK.documents.filter((d) => d.kind === "amendment").map((d) => ({ amendment: d.title, date: d.date, summary: d.summary, changes: [] }));
}
