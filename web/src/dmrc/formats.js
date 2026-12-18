// DMRC ORE/01: the RfS's bid formats (Section 9; the data is in ./formatsData.js) filled from the
// bid: which formats this bid needs, where each blank's value comes from, how much is filled and
// whether the bidder has reviewed it since the last change. Modelled on the Peak Solar file
// (../peak/formats.js), whose exports it keeps. Plain JavaScript, checked in Node by
// tools/check_dmrc_forms.mjs.
//
// A blank's value comes from one of three places:
//   model:  the bid itself (the sized solar and battery, the tender security, the PBG and the CBG,
//           how the tender security is paid, the RfS's number, date and title);
//   shared: a particular asked once and used in every format (bidder, address, signatory...);
//   own:    a blank only this format has (state.forms["<format>.<key>"]).
//
// What this RfS's formats need: the tender security is a bank guarantee (Format 9.2), an FDR
// (9.2A), or a transfer, draft or cheque, which brings the refund account of Format 9.17
// (`applies` emd-bg / emd-fdr / emd-refund); a JV / Consortium with an FDR or a bank guarantee
// adds Format 9.2B (emd-consortium); a bidding company's power of attorney is 9.3A and a
// consortium's 9.3B, with the Consortium Agreement (9.5); and Format 9.19 comes after the award.
import { RFS, TENDER } from "./terms.js";
import { FORM_FIELDS, bidOf } from "./forms.js";
import { rupeesInWords } from "../seci/letters/index.js";
import { EMD_ROUTES, FORMATS, RFS_FILE } from "./formatsData.js";

export { FORMATS, RFS_FILE };

const fmtDate = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join(".") : iso || "");
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const rs = (v) => (isNum(v) ? `INR ${Math.round(v).toLocaleString("en-IN")}` : "");
const mw = (v) => (isNum(v) ? String(Math.round(v)) : "");

export const formatById = (id) => FORMATS.find((f) => f.id === id) || null;

/** Values the bid already holds, by the `maps` names the formats use. */
export function modelValues(state) {
  const f = state.forms || {};
  const b = bidOf(state);
  const day = isNum(f.solarDayMw) ? f.solarDayMw : null;
  return {
    solarMw: mw(b.solarMw),
    // the solar the formats declare as for charging the battery: the sized solar less the part declared for daytime power
    solarChargeMw: b.solarMw !== null && day !== null && day >= 0 && day <= b.solarMw + 1e-9 ? mw(b.solarMw - day) : "",
    bessMw: mw(b.bessMw),
    bessMwh: mw(b.bessMwh),
    emdAmount: rs(b.emdRs),
    pbgAmount: rs(b.pbgRs),
    cbgAmount: rs(b.cbgRs), // 1 year x AGEO x the tariff to quote
    // how the tender security is paid, as the three ways of Format 9.1's para 2
    emdRoute: f.emdForm === "bg" ? EMD_ROUTES[0] : f.emdForm === "transfer" ? EMD_ROUTES[1] : f.emdForm === "fdr" || f.emdForm === "draft" ? EMD_ROUTES[2] : "",
    emdInstrument: f.emdForm === "bg" ? "Bank Guarantee" : f.emdForm === "fdr" ? "FDR" : "",
    rfsNo: RFS.number,
    rfsDate: RFS.date,
    title: RFS.title,
  };
}
const MODEL = new Set(["solarMw", "solarChargeMw", "bessMw", "bessMwh", "emdAmount", "pbgAmount", "cbgAmount", "emdRoute", "emdInstrument", "rfsNo", "rfsDate", "title"]);
/** Shared particulars a format blank maps to (state.forms keys); `date` is the letters' date. */
const SHARED = { date: "letterDate" };
/** The amounts a format spells out: the figure's particular, by the words' blank. */
const WORDS_OF = { netWorthWords: "netWorthCr", turnoverWords: "turnoverCr", pbditWords: "pbditCr" };

/**
 * Whether a blank applies to this bid: a blank marked `when` is left out of a bid it does not
 * concern (a consortium's blanks for a single company, the bank's name when the tender security is
 * not a bank guarantee, the affiliate's columns when none is used), and a blank that maps to a
 * particular asked only on one route (the turnover, PBDIT or line-of-credit figure) is left out
 * when another route is chosen. The words of an amount follow its figure.
 */
export function fieldApplies(state, field) {
  const f = state.forms || {};
  if (field.when === "consortium") return f.bidderType === "consortium";
  if (field.when === "company") return f.bidderType !== "consortium";
  if (field.when === "emd-bg") return f.emdForm === "bg";
  if (field.when === "affiliate") return f.affiliateUsed === "yes";
  const maps = field.maps || WORDS_OF[field.key] || null;
  if (maps && !MODEL.has(maps)) {
    const shared = FORM_FIELDS.find((x) => x.key === (SHARED[maps] || maps));
    if (shared?.when && !shared.when(f, state)) return false;
  }
  return true;
}

export const NOT_APPLICABLE = "Not applicable to this bid";

/** Where a blank's value comes from: { source: "model"|"shared"|"own"|"na", key, value }. */
export function blankValue(state, format, field) {
  const f = state.forms || {};
  if (!fieldApplies(state, field)) return { source: "na", key: `${format.id}.${field.key}`, value: NOT_APPLICABLE };
  if (field.maps && MODEL.has(field.maps)) return { source: "model", key: field.maps, value: modelValues(state)[field.maps] };
  if (field.maps) {
    const key = SHARED[field.maps] || field.maps;
    const v = f[key];
    const options = FORM_FIELDS.find((x) => x.key === key)?.options;
    let shown = v === undefined || v === null ? "" : options ? options.find(([k]) => k === v)?.[1] || String(v) : /date|Deadline/i.test(key) ? fmtDate(v) : String(v);
    if (field.inline) shown = shown.split("\n").map((l) => l.trim()).filter(Boolean).join(", ");
    return { source: "shared", key, value: shown };
  }
  const key = `${format.id}.${field.key}`;
  const v = f[key];
  // an amount in words follows its figure in the particulars (the words prevail on a mismatch)
  const figure = WORDS_OF[field.key];
  if (figure && (v === undefined || v === null || v === "") && Number(f[figure]) > 0) {
    return { source: "model", key, value: `Rupees ${rupeesInWords(Number(f[figure]) * 1e7)} only` };
  }
  return { source: "own", key, value: v === undefined || v === null ? "" : field.kind === "date" ? fmtDate(v) : String(v) };
}

/**
 * Whether this bid needs the format: "yes", "no", "later" (after the award) or "choose" (how the
 * tender security is paid is still to pick).
 */
export function applies(state, format) {
  const f = state.forms || {};
  const a = format.applies;
  const consortium = f.bidderType === "consortium";
  if (a === "always") return "yes";
  if (a === "consortium") return consortium ? "yes" : "no";
  if (a === "company") return consortium ? "no" : "yes";
  if (a === "after-award") return "later";
  if (a === "emd-bg") return !f.emdForm ? "choose" : f.emdForm === "bg" ? "yes" : "no";
  if (a === "emd-fdr") return !f.emdForm ? "choose" : f.emdForm === "fdr" ? "yes" : "no";
  // paid by transfer, draft or cheque: the account it is refunded to (Format 9.17)
  if (a === "emd-refund") return !f.emdForm ? "choose" : f.emdForm === "transfer" || f.emdForm === "draft" ? "yes" : "no";
  // a JV / Consortium whose FDR or bank guarantee is in a member's name (Format 9.2B)
  if (a === "emd-consortium") return !consortium ? "no" : !f.emdForm ? "choose" : f.emdForm === "bg" || f.emdForm === "fdr" ? "yes" : "no";
  return "yes";
}

/** A fingerprint of a format's filled values, so a review is known to be out of date after an edit. */
export function formatPrint(state, format) {
  const vals = format.fields.map((x) => blankValue(state, format, x).value);
  const att = (format.attachments || []).map((_, i) => (state.forms?.[`${format.id}.att.${i}`] ? 1 : 0));
  const edits = state.letters?.[format.id] || {};
  let h = 0;
  for (const ch of JSON.stringify([vals, att, edits])) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return String(h);
}

/**
 * The state of one format: { applies, filled, total, missing (labels), attached, attachments,
 * notes, reviewed: null | "current" | "changed" }. Table blanks are optional (a schedule may be
 * attached).
 */
export function formatStatus(state, format) {
  const needed = format.fields.filter((x) => x.kind !== "table" && fieldApplies(state, x));
  const missing = needed.filter((x) => !blankValue(state, format, x).value).map((x) => x.label);
  const att = format.attachments || [];
  const review = state.formsReview?.[format.id] || null;
  return {
    applies: applies(state, format),
    filled: needed.length - missing.length,
    total: needed.length,
    missing,
    attached: att.filter((_, i) => state.forms?.[`${format.id}.att.${i}`]).length,
    attachments: att.length,
    notes: (format.notes || []).length,
    reviewed: !review ? null : review.print === formatPrint(state, format) ? "current" : "changed",
    reviewedAt: review?.at || null,
  };
}

/** The formats in the order to work through them, grouped as they are submitted. */
export function formatGroups(state) {
  const groups = [
    { id: "technical", title: "Technical package", list: [] },
    { id: "financial", title: "Financial package", list: [] },
    { id: "later", title: "After the award", list: [] },
    { id: "na", title: "Not needed for this bid", list: [] },
  ];
  for (const f of FORMATS) {
    const a = applies(state, f);
    const g = a === "no" ? "na" : a === "later" ? "later" : /financial/i.test(f.envelope) ? "financial" : "technical";
    groups.find((x) => x.id === g).list.push(f);
  }
  return groups.filter((g) => g.list.length);
}

/** Totals for the step header and the checks: formats needed, complete, reviewed. */
export function formatsSummary(state) {
  const needed = FORMATS.filter((f) => ["yes", "choose"].includes(applies(state, f)));
  const st = needed.map((f) => formatStatus(state, f));
  return {
    needed: needed.length,
    complete: st.filter((s) => s.applies === "yes" && s.missing.length === 0).length,
    reviewed: st.filter((s) => s.reviewed === "current").length,
    blanksLeft: st.reduce((a, s) => a + s.missing.length, 0),
  };
}

/** How a format is named on screen and in the files: "Format 9.1". */
export const formatName = (id) => `Format ${id}`;

export { TENDER, fmtDate };
