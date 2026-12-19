// The key assumptions of the bid on the open tab, in one place (docs/HELP.md): what the help bot
// shows when asked for them. The bid tabs that share the bid steps (Tender to Bid, SECI RTC tender,
// FDRE-X Bid, Peak Solar Bid, DMRC Bid) keep their inputs in this browser; this reads them and
// lists what is built, each source's operation and cost inputs, the financing, the project costs,
// the tab's own choices and the last sizing. Pure but for readState: the Node check shares it.
import { FINANCE_FIELDS, SIZE_KEY, SOURCES, SOURCE_FIELDS } from "../bid/model.js";
import { EXCESS, settingsOf } from "../dmrc/bidTerms.js";
import { LOAD_CASES, NIGHT_PLANS } from "../dmrc/load.js";

/** Where each tab keeps its bid in the browser. */
export const BID_STORAGE = { tenderBid: "fdre.bid.v4", seciRtc: "tenderos.seci.v1", fdrex: "tenderos.fdrex.bid.v2", peak: "tenderos.peak.bid.v1", dmrc: "tenderos.dmrc.bid.v1" };

const nf = (v, d = 2) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: d }).format(v);
const has = (v) => v !== null && v !== undefined && v !== "" && !(typeof v === "number" && !Number.isFinite(v));

/** One input as a row: its label, its value with the unit (or "not entered"), and whether it is a benchmark. */
function row(field, value, filled) {
  if (!has(value)) return { label: field.label, value: "not entered", missing: true };
  let shown;
  if (field.options) shown = (field.options.find(([k]) => String(k) === String(value)) || [null, String(value)])[1];
  else if (typeof value === "number") shown = `${nf(field.pct ? value * 100 : value, field.pct ? 2 : 3)}${field.unit ? ` ${field.unit}` : ""}`;
  else shown = String(value);
  return { label: field.label, value: shown, ...(filled ? { note: "benchmark" } : {}) };
}

/** The key assumptions of a bid state: { groups: [{ title, rows: [{ label, value, note, missing }] }], missing, sized }. */
export function keyAssumptions(state, tab = "") {
  if (!state || typeof state !== "object" || !state.src || !state.fin) return null;
  const groups = [];
  const on = SOURCES.filter((s) => state.sources?.[s.id]);
  groups.push({
    title: "What is built",
    rows: on.length ? on.map((s) => {
      const c = state.src[s.id]?.capacity || {};
      const value = c.mode === "fixed" ? (has(c.mw) ? `fixed at ${nf(c.mw, 1)} MW` : "fixed, MW not entered") : has(c.mw) ? `sized by the optimiser, up to ${nf(c.mw, 1)} MW` : "sized by the optimiser";
      return { label: s.title, value, ...(c.mode === "fixed" && !has(c.mw) ? { missing: true } : {}) };
    }) : [{ label: "Sources", value: "none switched on", missing: true }],
  });
  for (const s of on) {
    groups.push({ title: s.title, rows: SOURCE_FIELDS[s.id].map((f) => row(f, state.src[s.id]?.[f.key], state.filled?.[`${s.id}.${f.key}`])) });
  }
  groups.push({ title: "Financing", rows: FINANCE_FIELDS.filter((f) => f.section === "fin").map((f) => row(f, state.fin?.[f.key], state.filled?.[`fin.${f.key}`])) });
  groups.push({ title: "Project costs", rows: FINANCE_FIELDS.filter((f) => f.section === "costs").map((f) => row(f, state.costs?.[f.key], state.filled?.[`costs.${f.key}`])) });
  if (tab === "dmrc") {
    const s = settingsOf(state.dmrc);
    groups.push({
      title: "DMRC choices",
      rows: [
        { label: "Load in the solar hours", value: LOAD_CASES[s.loadCase].label },
        { label: "The battery's hours", value: NIGHT_PLANS[s.nightPlan].label },
        { label: "Energy DMRC does not take", value: EXCESS[s.excess]?.label || s.excess },
        { label: "Shortfall", value: s.shortfall === "hard" ? "always supplied in full" : "penalty priced in" },
        { label: "GST on the shortfall penalty", value: s.gstOnPenalty ? "counted" : "not counted" },
        { label: "Bank guarantees' commission", value: s.bgCommission ? `${nf(s.bgRatePct, 2)} % a year, carried in the project` : "not carried" },
        { label: "Locations", value: s.split ? `two, ${nf(s.splitShare * 100, 0)} % at the first` : "one" },
      ],
    });
  }
  const lp = state.lp;
  const sized = Boolean(lp?.sizes);
  if (sized) {
    const rows = on.filter((s) => s.id !== "bess" && lp.sizes[SIZE_KEY[s.id]] > 0).map((s) => ({ label: s.title, value: `${nf(lp.sizes[SIZE_KEY[s.id]], 1)} MW` }));
    if (state.sources?.bess && has(lp.sizes.bessMw)) rows.push({ label: "Battery", value: `${nf(lp.sizes.bessMw, 1)} MW / ${nf(lp.sizes.bessMwh || 0, 0)} MWh` });
    if (has(lp.tariff)) rows.push({ label: "Sizing tariff", value: `₹${nf(lp.tariff, 3)}/kWh` });
    if (has(state.quoteTariff)) rows.push({ label: "Tariff you will quote", value: `₹${nf(state.quoteTariff, 3)}/kWh` });
    groups.push({ title: "Last sizing", rows });
  }
  const missing = groups.reduce((n, g) => n + g.rows.filter((r) => r.missing).length, 0);
  return { groups, missing, sized };
}

/** The bid the tab keeps in this browser, or null (no bid tab, nothing kept yet, storage blocked). */
export function readState(tab) {
  const key = BID_STORAGE[tab];
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

/** The assumptions as plain text, for a comment or the clipboard. */
export function assumptionsText(a) {
  return a.groups.map((g) => `${g.title}\n${g.rows.map((r) => `- ${r.label}: ${r.value}${r.note ? ` (${r.note})` : ""}`).join("\n")}`).join("\n\n");
}
