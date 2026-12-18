// DMRC ORE/01: the Tender & documents step. The RfS (and the two parts of it that are separate
// documents and have not been provided), the dates of the Bid Information Sheet, how the bid goes,
// the bid formats of Section 9 with their pages (the Bid forms step fills them), and the points to raise with DMRC. It reads
// ./pack.js. Class names are those of the Peak Solar step (../peak/DocumentsStep.jsx).
import React from "react";
import { CalendarDays, FileText, MessageCircleQuestion } from "lucide-react";
import { Section } from "../rtc/ui";
import { PACK, docById, pageHref } from "./pack.js";
import { cite } from "./terms.js";
import "../cfd/pack.css";

const fmtDate = (iso) => (iso ? iso.split("-").reverse().join(".") : "–");
// a quote that itself quotes (“CPP portal”) reads with single marks inside the outer ones
const inner = (text) => String(text).replace(/[“"]([^”"]*)[”"]/g, "‘$1’");
const today = () => new Date().toISOString().slice(0, 10);

/** A quote with a link to its page in the PDF. */
export function QuoteLink({ quote }) {
  const doc = docById[quote.doc];
  return (
    <span className="seci-quote-link">
      <q>{inner(quote.quote)}</q>{" "}
      <a className="seci-link" href={pageHref(quote)} target="_blank" rel="noreferrer">{doc.title}, p. {quote.page}</a>
    </span>
  );
}

/** Step: the tender's documents, the dates, how the bid goes, the formats and the points to raise. */
export default function DocumentsStep() {
  const now = today();
  const deadline = PACK.schedule.find((s) => s.id === "onlineDeadline");
  const closed = deadline?.date && deadline.date < now;
  return (
    <>
      <Section index="1" title="Documents" note={`${PACK.issuer} · Contract Package ${PACK.rfsNo} · RfS dated ${fmtDate(PACK.rfsDate)} · CPP portal`}>
        <div className="seci-docs" data-testid="dmrc-docs">
          {PACK.documents.map((d) => (
            <article key={d.id} className={`seci-doc ${d.file ? "" : "missing"}`} data-testid={`dmrc-doc-${d.id}`}>
              <header>
                <strong><FileText size={13} /> {d.title}</strong>
                <span className={`seci-badge ${d.file ? "unchanged" : "missing"}`}>{d.file ? d.kind : "not provided"}</span>
              </header>
              <small>{d.ref}{d.date ? ` · ${fmtDate(d.date)}` : ""}{d.pages ? ` · ${d.pages} pages` : ""}</small>
              <p>{d.summary}</p>
              {d.note && <p><em>{d.note}</em></p>}
              {d.file && <a href={`${PACK.folder}${d.file}`} target="_blank" rel="noreferrer">Open the PDF</a>}
            </article>
          ))}
        </div>
        <p className="rtc-note">
          No addendum, corrigendum or clarification has been provided for this RfS; the tab is updated when one is.
          Where the documents differ the PPA prevails, then the LoA, then the pre- and post-bid proceedings, then the RfS ({cite("precedence")}).
        </p>
      </Section>

      <Section index="1.1" title="Dates and how the bid goes" note="From the Bid Information Sheet (RfS p. 3 to 8) to the Contract Bank Guarantee">
        {closed && (
          <p className="alert" data-testid="dmrc-deadline-passed">
            The RfS's bid submission deadline, {fmtDate(deadline.date)} at {deadline.time}, has passed. Check the CPP portal for a corrigendum extending the dates before relying on them: none has been provided here.
          </p>
        )}
        <ol className="seci-process" data-testid="dmrc-schedule">
          {PACK.schedule.map((s) => (
            <li key={s.id} data-testid={`dmrc-date-${s.id}`}>
              <strong><CalendarDays size={12} /> {s.label}</strong>
              <span>
                <b>{s.date ? `${fmtDate(s.date)}${s.time ? `, ${s.time}` : ""}` : "Not announced"}</b>{" "}
                {s.date && s.id !== "istsDate" && <><span className={`seci-badge ${s.date < now ? "replaced" : "unchanged"}`}>{s.date < now ? "Passed" : "Upcoming"}</span>{" "}</>}
                {s.note}
              </span>
              {s.source && <QuoteLink quote={s.source} />}
            </li>
          ))}
        </ol>
        <ol className="seci-process" data-testid="dmrc-process">
          {PACK.bidProcess.map((p, i) => (
            <li key={i}>
              <strong>{p.step}</strong>
              <span>{p.detail}</span>
              {p.sources.slice(0, 1).map((q, j) => <QuoteLink key={j} quote={q} />)}
            </li>
          ))}
        </ol>
      </Section>

      <Section index="1.2" title="Bid formats" note="Section 9 of the RfS (p. 119 to 197): what goes in the technical package, the financial package and after the award">
        <table className="win-table" data-testid="dmrc-formats">
          <thead><tr><th>Format</th><th>What it is</th><th>Package</th><th>Applies when</th><th>Page</th></tr></thead>
          <tbody>
            {PACK.formats.map((f) => (
              <tr key={f.no} className={f.pack ? "" : "win-alt"}>
                <td>{f.no}</td>
                <td>{f.title}</td>
                <td>{f.pack || "–"}</td>
                <td>{f.pack ? f.when || "Every bid" : "–"}</td>
                <td><a className="seci-link" href={`${PACK.folder}RfS.pdf#page=${f.page}`} target="_blank" rel="noreferrer">p. {f.page}</a></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="rtc-note">
          The financial bid itself is the BOQ of Section 8, an Excel sheet on the portal. Annexures C, D and E (p. 216 to 223) are filled after the award: the installation report, the monthly progress report and the checklist for signing the PPA.
          The Bid forms step fills them from the bid and your particulars, as letters in the RfS's wording.
        </p>
      </Section>

      <Section index="1.3" title="Points to raise with DMRC" note="Where the RfS conflicts, is unclear, or leaves something open; each with the page to cite">
        <ul className="seci-queries" data-testid="dmrc-queries">
          {PACK.queries.map((q, i) => <li key={i}><MessageCircleQuestion size={13} /> <span>{q}</span></li>)}
        </ul>
      </Section>
    </>
  );
}
