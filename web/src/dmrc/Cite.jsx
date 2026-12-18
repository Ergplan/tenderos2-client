import React from "react";
import { FileSearch } from "lucide-react";
import { docById, termById } from "./terms.js";

/** A chip naming the clause and page of a term, with its quote (and any others given) on hover. */
export default function Cite({ id, compact = false, also = [] }) {
  const t = termById[id];
  if (!t) return null;
  const doc = docById[t.doc];
  const quotes = [t, ...also.map((a) => termById[a]).filter(Boolean)].map((x) => `“${x.quote}”`).join("\n…\n");
  return (
    <span className="bid-src cfd-cite" title={`${doc.title}, ${t.clause}, page ${t.page}:\n${quotes}`}>
      <FileSearch size={10} /> {doc.short} {compact ? "" : `${t.clause} · `}p. {t.page}
    </span>
  );
}
