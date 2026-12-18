// DMRC ORE/01: the Bid conditions step. Every condition of the RfS (./terms.js), quoted word for word
// with its clause and a link to its page. Class names and test ids are those of the Peak Solar step
// (../peak/ConditionsStep.jsx), whose layout this follows; no amendment has been issued, so there is
// no "as issued" history to show.
import React, { useState } from "react";
import { FileSearch, TriangleAlert } from "lucide-react";
import AssignButton from "../team/AssignButton";
import { Section } from "../rtc/ui";
import { TERMS, docById } from "./terms.js";
import { PACK } from "./pack.js";
import "../cfd/pack.css";

// the groups in reading order: the scheme, who may bid, the auction, the money, then the plant, its supply and what it is paid
const ORDER = ["Scheme and bid", "Eligibility", "Auction", "Bid security and charges", "Dates", "Plant", "Energy supply", "Tariff and payment", "Penalties and security"];
const place = (g) => (ORDER.includes(g) ? ORDER.indexOf(g) : ORDER.length);

/** A term's citation: clause and page, linked to the PDF page. */
export function TermCite({ term }) {
  const doc = docById[term.doc];
  const text = `${doc.short} ${term.clause}, p. ${term.page}`;
  return (
    <span className="cfd-cond-cite" title={doc.title}>
      <FileSearch size={10} />
      <a href={`${PACK.folder}${doc.file}#page=${term.page}`} target="_blank" rel="noreferrer">{text}</a>
    </span>
  );
}

/** Step: every bid condition of the RfS, with its quote and page. */
export default function ConditionsStep() {
  const [only, setOnly] = useState("all");
  const groups = [...new Set(TERMS.map((t) => t.group))].sort((a, b) => place(a) - place(b));
  const flagged = TERMS.filter((t) => t.status === "conflict").length;
  return (
    <Section index="2" title="Bid conditions" note="The RfS as issued on 19.11.2026; the PPA is a separate document and is not included"
      actions={(
        <div className="cfd-cond-filter" role="tablist">
          {[["all", "All"], ...groups.map((g) => [g, g])].map(([id, label]) => (
            <button key={id} type="button" className={only === id ? "active" : ""} onClick={() => setOnly(id)} data-testid={`dmrc-cond-filter-${id.replace(/\W+/g, "-").toLowerCase()}`}>{label}</button>
          ))}
        </div>
      )}>
      <p className="rtc-note" data-testid="dmrc-cond-summary">
        {TERMS.length} conditions in {groups.length} groups, {flagged} flagged. Each is quoted word for word from the RfS, with its clause and a link to its page.
        The PPA prevails over the RfS where they differ, and it has not been provided: read these with it once it is.
      </p>
      {groups.filter((g) => only === "all" || only === g).map((g) => {
        const terms = TERMS.filter((t) => t.group === g);
        return (
          <div key={g}>
            <div className="seci-group-title">{g} · {terms.length}</div>
            <div className="seci-conds">
              {terms.map((t) => (
                <div key={t.id} className={`seci-cond ${t.status || ""}`} data-testid={`dmrc-term-${t.id}`}>
                  <strong>{t.label}</strong>
                  <div className="seci-cond-body">
                    <b>{t.display}</b>
                    {t.status === "conflict" && <span className="seci-flag"><TriangleAlert size={12} /> {t.flag}</span>}
                    <span className="seci-quote-link"><q>{t.quote}</q> <TermCite term={t} /></span>
                    <AssignButton target={{ kind: "condition", key: `condition.${t.id}`, label: t.label, context: { quote: t.quote, page: t.page, value: t.display } }} />
                  </div>
                  <span className={`seci-badge ${t.status === "conflict" ? "conflict" : "unchanged"}`}>{t.status === "conflict" ? t.badge || "Check" : "As issued"}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </Section>
  );
}
