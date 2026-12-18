// Tender to Bid: model state, the inputs the bidder must give, the HiGHS sizing request and the
// financial-model inputs. Every constraint comes from the tender (see tenderMap.js: tenderTerms);
// every plant parameter and cost comes from the bidder. Nothing is filled in for the bidder:
// sizing is refused until each source switched on has all of its inputs.
import * as E from "../rtc/engine.js";
import { DSM_DEFAULTS, dsmLines } from "../dsm/dsm.js";

export const BIOMASS_COLOR = "#c08552";
export const HYDRO_COLOR = "#3fa7d6";
export const THERMAL_COLOR = "#8d8d99";

/** The supply sources a bidder can bring, in display order. green: counts as renewable. */
export const SOURCES = [
  { id: "solar", title: "Solar", green: true },
  { id: "wind", title: "Wind", green: true },
  { id: "hydro", title: "Hydro", green: true },
  { id: "biomass", title: "Biomass", green: true },
  { id: "thermal", title: "Thermal (non-RE)", green: false },
  { id: "bess", title: "Battery storage", green: null },
];
export const SOURCE_IDS = SOURCES.map((s) => s.id);

const pct = true;
/**
 * The inputs each source needs. key: field in state.src[id]; pct: entered in %, stored as a
 * fraction; options: a choice; optional: may stay empty. Capacity (fixed MW, or the most the
 * optimizer may build) is asked for every source separately.
 */
export const SOURCE_FIELDS = {
  solar: [
    { key: "cuf", label: "CUF (AC)", unit: "%", pct, min: 5, max: 45, step: 0.1, group: "Operation", hint: "Annual energy ÷ (MWac × 8,760 h)" },
    { key: "dcAc", label: "DC:AC ratio", unit: "MWp/MWac", min: 1, max: 2.5, step: 0.05, group: "Operation", hint: "MWp = MWac × DC:AC; also shapes the typical profile (clipping)" },
    { key: "degradation", label: "Annual degradation", unit: "%/yr", pct, min: 0, max: 3, step: 0.05, group: "Operation" },
    { key: "capex", label: "Capex per MWac", unit: "₹ cr/MWac", min: 0, step: 0.05, group: "Cost", hint: "The whole plant per MW of AC capacity; per MWp it is this ÷ DC:AC" },
    { key: "om", label: "O&M per MWac", unit: "₹ lakh/MWac/yr", min: 0, step: 0.1, group: "Cost" },
  ],
  wind: [
    { key: "cuf", label: "CUF", unit: "%", pct, min: 10, max: 60, step: 0.1, group: "Operation" },
    { key: "capex", label: "Capex", unit: "₹ cr/MW", min: 0, step: 0.05, group: "Cost" },
    { key: "om", label: "O&M", unit: "₹ lakh/MW/yr", min: 0, step: 0.1, group: "Cost" },
  ],
  hydro: [
    { key: "cuf", label: "Annual CUF", unit: "%", pct, min: 1, max: 100, step: 0.5, group: "Operation", hint: "Energy available over the year" },
    { key: "availability", label: "Availability", unit: "%", pct, min: 1, max: 100, step: 1, group: "Operation", hint: "Highest hourly output" },
    { key: "capex", label: "Capex", unit: "₹ cr/MW", min: 0, step: 0.1, group: "Cost", hint: "0 when the power is bought under contract" },
    { key: "fixed", label: "Fixed cost / capacity charge", unit: "₹ lakh/MW/yr", min: 0, step: 1, group: "Cost" },
    { key: "energy", label: "Energy cost", unit: "₹/kWh", min: 0, step: 0.05, group: "Cost" },
    { key: "escalation", label: "Cost escalation", unit: "%/yr", pct, min: 0, max: 15, step: 0.25, group: "Cost" },
  ],
  biomass: [
    { key: "availability", label: "Availability", unit: "%", pct, min: 1, max: 100, step: 1, group: "Operation", hint: "Highest hourly output" },
    { key: "cuf", label: "CUF (fuel-limited)", unit: "%", pct, min: 1, max: 100, step: 1, group: "Operation", hint: "Most energy per year" },
    { key: "minLoad", label: "Minimum stable load", unit: "%", pct, min: 0, max: 100, step: 5, group: "Operation", hint: "Technical minimum: the plant runs all year at least this much" },
    { key: "ramp", label: "Ramp rate", unit: "%/min", pct, min: 0.05, max: 10, step: 0.05, group: "Operation", hint: "Most the output may change per minute, % of capacity (IEGC 2023: at least 1%/min for thermal units)" },
    { key: "capex", label: "Capex", unit: "₹ cr/MW", min: 0, step: 0.1, group: "Cost" },
    { key: "om", label: "O&M", unit: "₹ lakh/MW/yr", min: 0, step: 1, group: "Cost" },
    { key: "fuel", label: "Fuel cost", unit: "₹/kWh", min: 0, step: 0.05, group: "Cost", hint: "per kWh generated" },
    { key: "fuelEscalation", label: "Fuel escalation", unit: "%/yr", pct, min: 0, max: 15, step: 0.25, group: "Cost" },
  ],
  thermal: [
    { key: "availability", label: "Availability", unit: "%", pct, min: 1, max: 100, step: 1, group: "Operation", hint: "Highest hourly output" },
    { key: "cuf", label: "Maximum CUF", unit: "%", pct, min: 1, max: 100, step: 1, group: "Operation", hint: "Most energy per year" },
    { key: "minLoad", label: "Technical minimum", unit: "%", pct, min: 0, max: 100, step: 5, group: "Operation", hint: "Lowest output, all year (IEGC 2023: 55% for thermal units)" },
    { key: "ramp", label: "Ramp rate", unit: "%/min", pct, min: 0.05, max: 10, step: 0.05, group: "Operation", hint: "Most the output may change per minute, % of capacity (IEGC 2023: at least 1%/min)" },
    { key: "capex", label: "Capex", unit: "₹ cr/MW", min: 0, step: 0.1, group: "Cost", hint: "0 when the power is bought under contract" },
    { key: "fixed", label: "Fixed / capacity charge", unit: "₹ lakh/MW/yr", min: 0, step: 1, group: "Cost" },
    { key: "energy", label: "Energy (variable) charge", unit: "₹/kWh", min: 0, step: 0.05, group: "Cost" },
    { key: "rec", label: "REC cost", unit: "₹/kWh", min: 0, step: 0.01, group: "Cost", hint: "RECs for every non-RE kWh, so supply stays 100% green" },
    { key: "escalation", label: "Cost escalation", unit: "%/yr", pct, min: 0, max: 15, step: 0.25, group: "Cost" },
  ],
  bess: [
    { key: "duration", label: "Discharge duration", options: [["4", "4 hours"], ["2", "2 hours"], ["free", "Optimizer chooses (1–8 h)"]], group: "Operation" },
    { key: "rte", label: "Round-trip efficiency", unit: "%", pct, min: 50, max: 100, step: 0.5, group: "Operation" },
    { key: "minSoc", label: "Minimum state of charge", unit: "%", pct, min: 0, max: 50, step: 1, group: "Operation" },
    { key: "maxSoc", label: "Maximum state of charge", unit: "%", pct, min: 50, max: 100, step: 1, group: "Operation" },
    { key: "degradation", label: "Capacity fade", unit: "%/yr", pct, min: 0, max: 10, step: 0.25, group: "Operation" },
    { key: "augmentation", label: "Augmentation", options: [["annual", "Every year"], ["none", "None"]], group: "Operation" },
    { key: "capex", label: "Capex", unit: "₹ cr/MWh", min: 0, step: 0.05, group: "Cost" },
    { key: "om", label: "O&M", unit: "₹ lakh/MWh/yr", min: 0, step: 0.1, group: "Cost" },
  ],
};

/** Financing and project costs the bidder must give before sizing (they set the tariff). */
export const FINANCE_FIELDS = [
  { section: "fin", key: "targetEquityIrr", label: "Target equity IRR", unit: "%", pct, min: 0, max: 40, step: 0.25 },
  { section: "fin", key: "debtFraction", label: "Debt share", unit: "%", pct, min: 0, max: 95, step: 1 },
  { section: "fin", key: "interestRate", label: "Interest rate", unit: "%", pct, min: 0, max: 25, step: 0.05 },
  { section: "fin", key: "tenorYears", label: "Loan tenor", unit: "years", min: 1, max: 25, step: 1 },
  { section: "fin", key: "taxRate", label: "Corporate tax", unit: "%", pct, min: 0, max: 50, step: 0.01 },
  { section: "fin", key: "omEscalation", label: "O&M escalation", unit: "%/yr", pct, min: 0, max: 15, step: 0.25 },
  { section: "fin", key: "insurancePct", label: "Insurance", unit: "% of hard cost/yr", pct, min: 0, max: 3, step: 0.05 },
  { section: "fin", key: "tariffEscalation", label: "Tariff escalation", unit: "%/yr", pct, min: 0, max: 10, step: 0.1, hint: "0 for a fixed tariff" },
  { section: "costs", key: "preopPct", label: "Pre-operative & IDC", unit: "% of hard cost", pct, min: 0, max: 30, step: 0.5 },
  { section: "costs", key: "evacuationCr", label: "Transmission / evacuation", unit: "₹ cr", min: 0, step: 5, hint: "Lump sum" },
];

/**
 * The losses on the way to the 220 kV billing meter, as on the Round the clock tab
 * (rtc/engine.js LOSS_STAGES and rtc/LossChain.jsx): each technology's stages to the 33 kV main bus
 * bar with the point where its CUF (the battery: its round-trip efficiency) is measured, then the
 * 33/220 kV power transformer and the 220 kV line, shared. The stages before the measuring point
 * are already in the CUF; the ones after it are applied. The SECI tab starts with solar measured
 * at the inverter output, wind at the turbine terminals and the battery's round trip at the PCS, so
 * each technology's own transformer (inverter-duty, WTG step-up, MV) and the 33 kV cables count.
 * Tender to Bid has none (state.losses null).
 */
export function defaultLosses() {
  const d = E.DEFAULT_RTC_INPUTS;
  return {
    solarLoss: { ...d.solarLoss }, solarFileAt: 2,
    windLoss: { ...d.windLoss }, windFileAt: 0,
    bessLoss: { ...d.bessLoss }, bessRteAt: 1,
    trafoLossPct: d.trafoLossPct, lineLossPct: d.lineLossPct,
  };
}

/** The bid's losses as factors: solar and wind to the bus, the battery's round trip at the bus, bus to meter. */
export function lossFactorsOf(state, rte = state.src?.bess?.rte ?? E.DEFAULT_BESS.rte) {
  const l = state.losses;
  if (!l) return { solar: 1, wind: 1, rteBus: rte, meter: 1, trafo: 0, line: 0 };
  return { ...E.lossFactors(l, rte), trafo: l.trafoLossPct || 0, line: l.lineLossPct || 0 };
}

/**
 * The sizing's hourly year 1 with what reaches the meter at the meter: the LP dispatches at the
 * 33 kV bus (the contract referred back to it); the contract, direct supply, battery discharge and
 * sales are shown at the meter, generation and charging at the bus, and the transformer and line
 * losses between them as their own series.
 */
export function hourlyAtMeter(hourly, poi) {
  if (!hourly || hourly.atMeter || !(poi > 0 && poi < 1)) return hourly;
  const m = (a) => (Array.isArray(a) ? a.map((v) => v * poi) : a);
  const loss = hourly.direct.map((d, t) => (d + (hourly.discharge?.[t] || 0) + (hourly.export?.[t] || 0)) * (1 - poi));
  return { ...hourly, demand: m(hourly.demand), direct: m(hourly.direct), discharge: m(hourly.discharge), export: m(hourly.export), evacLoss: loss, atMeter: poi };
}

/** Upper limit the optimizer uses when "up to" is left empty, as a multiple of the contracted capacity. */
export const AUTO_MAX = { solar: 12, wind: 6, hydro: 1, biomass: 1, thermal: 0.49, bess: 4 };

/**
 * Indian industry benchmarks for a first round ("Fill up for me please"): CERC tariff-order
 * norms and 2025–26 market prices. They are the bidder's inputs, never the tender's: each value
 * filled from here is marked as a benchmark until the bidder changes it.
 */
export const BENCHMARK_NOTE = "Industry benchmark (CERC norms, 2025–26 market prices), not from the tender";
export const BENCHMARKS = {
  solar: { cuf: 0.25, dcAc: 1.4, degradation: 0.005, capex: 4.0, om: 4 },
  wind: { cuf: 0.33, capex: 6.5, om: 9 },
  hydro: { cuf: 0.45, availability: 1, capex: 0, fixed: 150, energy: 1.2, escalation: 0.02 },
  // biomass and thermal: technical minimum 55% and ramp 1%/min, the IEGC 2023 norms for thermal (steam) units
  biomass: { availability: 0.9, cuf: 0.8, minLoad: 0.55, ramp: 0.01, capex: 7, om: 40, fuel: 4.5, fuelEscalation: 0.05 },
  thermal: { availability: 0.85, cuf: 0.85, minLoad: 0.55, ramp: 0.01, capex: 0, fixed: 150, energy: 3, rec: 0.15, escalation: 0.03 },
  bess: { duration: "4", rte: 0.87, minSoc: 0.05, maxSoc: 0.95, degradation: 0.02, augmentation: "annual", capex: 1.2, om: 1.2 },
  fin: { targetEquityIrr: 0.14, debtFraction: 0.7, interestRate: 0.09, tenorYears: 15, taxRate: 0.2517, omEscalation: 0.05, insurancePct: 0.003, tariffEscalation: 0 },
  costs: { preopPct: 0.05, evacuationCr: 0 },
};
// a first round: the tender's 1,500 MW, with solar, biomass and battery sized by the optimizer
export const DEFAULT_ON = ["solar", "biomass", "bess"];
export const DEFAULT_BID_MW = 1500;

const blankSource = (id) => ({
  capacity: { mode: "optimise", mw: null }, // "fixed": exactly mw; "optimise": 0 to mw (empty: AUTO_MAX)
  ...Object.fromEntries(SOURCE_FIELDS[id].map((f) => [f.key, null])),
  ...(id === "hydro" ? { monthlyCuf: null } : {}),
});

const FIN_REQUIRED = Object.fromEntries(FINANCE_FIELDS.filter((f) => f.section === "fin").map((f) => [f.key, null]));

export function defaultBidState() {
  return {
    version: 4,
    step: "tender",
    tender: null, // { name, mode, seedKey, result }
    accepted: {}, // tender proposal id -> true/false (a value the page does not prove is used only when ticked)
    bid: { baseMw: DEFAULT_BID_MW, greenshoe: false }, // the bidder's answers on the Bid capacity step
    sources: Object.fromEntries(SOURCE_IDS.map((id) => [id, DEFAULT_ON.includes(id)])),
    filled: {}, // "<source>.<field>" (or "fin.<key>") -> true while the value is a benchmark
    losses: null, // the losses on the way to the billing meter (defaultLosses); none in Tender to Bid
    src: Object.fromEntries(SOURCE_IDS.map((id) => [id, blankSource(id)])),
    solarUpload: null,
    windUpload: null,
    solarMonthScale: new Array(12).fill(1),
    windMonthScale: new Array(12).fill(1),
    // financing: the terms asked for before sizing are empty; the rest are shown and editable on Financials
    fin: { ...E.DEFAULT_FINANCE, ...FIN_REQUIRED, sellSurplus: false },
    costs: { preopPct: null, evacuationCr: null, constructionMonths: 0, drawdown: "linear", drawOrder: "proRata" },
    dsm: { ...DSM_DEFAULTS }, // deviation settlement (CERC DSM) norms and the forecast-error assumption
    // sale of what the tender lets the supplier sell (asked only when it allows a sale)
    market: { sell: null, source: "GDAM", escalation: 0, flatPrice: null },
    // solar and wind on separate sites, each with its own battery that charges from its own site
    // only; HiGHS decides how much battery goes on each site
    // sites.split: separate sites, each with its own pooling station (33/220 kV transformer and
    // 220 kV line); one site shares the pooling station in state.losses
    sites: { split: false, solarSite: { trafoLossPct: E.DEFAULT_RTC_INPUTS.trafoLossPct, lineLossPct: E.DEFAULT_RTC_INPUTS.lineLossPct }, windSite: { trafoLossPct: E.DEFAULT_RTC_INPUTS.trafoLossPct, lineLossPct: E.DEFAULT_RTC_INPUTS.lineLossPct } },
    tariffLocked: false,
    quoteTariff: null, // the tariff the bidder will quote, checked against the target IRR on Financials
    locks: {},
    lp: null, // last sizing (without the hourly dispatch)
    prebid: { bidder: "", edits: {}, off: {} }, // pre-bid queries: the bidder's edits and the ones left out
  };
}

export function mergeBidState(saved) {
  const base = defaultBidState();
  if (!saved || saved.version !== 4) return base;
  const merged = { ...base, ...saved };
  for (const k of ["bid", "sources", "fin", "costs", "market", "sites", "locks", "accepted", "filled", "prebid", "dsm"]) merged[k] = { ...base[k], ...(saved[k] || {}) };
  for (const k of ["solarSite", "windSite"]) merged.sites[k] = { ...base.sites[k], ...(saved.sites?.[k] || {}) };
  merged.src = Object.fromEntries(SOURCE_IDS.map((id) => [id, { ...base.src[id], ...(saved.src?.[id] || {}), capacity: { ...base.src[id].capacity, ...(saved.src?.[id]?.capacity || {}) } }]));
  if (!STEP_IDS.includes(merged.step)) merged.step = "tender";
  return merged;
}

export const STEP_IDS = ["tender", "dates", "capacity", "sources", "size", "finance"];

// ---------------------------------------------------------------- what is missing

const isNum = (v) => typeof v === "number" && Number.isFinite(v);

/** The contracted capacity to size for: the bid plus the greenshoe when the bidder plans for it. */
export function plantMw(state, terms) {
  const base = state.bid.baseMw;
  if (!isNum(base) || base <= 0) return null;
  return base + (state.bid.greenshoe && isNum(terms?.greenshoeMw) ? terms.greenshoeMw : 0);
}

/** Answers missing on the Bid capacity step (these stop the sizing). */
export function capacityIssues(state, terms) {
  const out = [];
  if (!isNum(state.bid.baseMw) || state.bid.baseMw <= 0) out.push("Enter the capacity you bid");
  if (isNum(terms?.greenshoeMw) && state.bid.greenshoe === null) out.push("Say whether to plan for the greenshoe capacity");
  return out;
}

/** A bid capacity the tender does not allow: the sizing still runs, the conditions table marks it not met. */
export function capacityWarnings(state, terms) {
  const out = [];
  const bid = state.bid.baseMw;
  if (isNum(bid) && isNum(terms?.baseMw) && terms.partAllowed === false && bid !== terms.baseMw) {
    out.push(`The tender allows no part capacity: a compliant bid is ${terms.baseMw} MW`);
  }
  if (isNum(bid) && isNum(terms?.baseMw) && bid > terms.baseMw) out.push(`The bid is above the tender's ${terms.baseMw} MW`);
  if (isNum(bid) && isNum(terms?.maxBidMw) && bid > terms.maxBidMw) out.push(`The bid is above the most one bidder may offer, ${terms.maxBidMw} MW`);
  if (isNum(bid) && isNum(terms?.minBidMw) && bid < terms.minBidMw) out.push(`The bid is below the least one bidder may offer, ${terms.minBidMw} MW`);
  return out;
}

/** The pages the capacity limits are printed on, for messages ("p. 12"). */
export function capacityPages(terms) {
  const pages = ["part", "capacity", "maxBid", "minBid"].map((id) => terms?.provenance?.[id]?.page).filter((p) => isNum(p));
  return [...new Set(pages)].sort((a, b) => a - b);
}

/** The bid a new tender opens with: the whole capacity when no part is allowed, else the
 * largest one bidder may offer (capped at the tender's capacity), else the capacity. */
export function defaultBidMw(terms) {
  if (isNum(terms?.baseMw) && terms.partAllowed === false) return terms.baseMw;
  if (isNum(terms?.maxBidMw)) return isNum(terms?.baseMw) ? Math.min(terms.baseMw, terms.maxBidMw) : terms.maxBidMw;
  return isNum(terms?.baseMw) ? terms.baseMw : DEFAULT_BID_MW;
}

/** The MW limit used for a source: the fixed capacity, the "up to" entered, or AUTO_MAX × contracted. */
export function capacityLimit(state, terms, id) {
  const c = state.src[id].capacity;
  if (isNum(c.mw) && c.mw > 0) return c.mw;
  if (c.mode !== "optimise") return null;
  const p = plantMw(state, terms);
  if (!p) return null;
  const auto = Math.round(AUTO_MAX[id] * p);
  const min = id === "solar" ? solarMinMw(state, terms) || 0 : 0;
  return Math.max(auto, Math.round(min * 2));
}

/** The smallest solar the tender requires (MW), or null. */
export function solarMinMw(state, terms) {
  const p = plantMw(state, terms);
  return isNum(terms?.solarMultiple) && p ? Math.round(terms.solarMultiple * p) : null;
}

/** Missing or invalid inputs of one source, as messages. */
export function sourceIssues(state, id, terms) {
  const s = state.src[id];
  const out = [];
  const title = SOURCES.find((x) => x.id === id).title;
  if (!s.capacity.mode) out.push(`${title}: choose fixed capacity or let the optimizer size it`);
  else if (s.capacity.mode === "fixed" && (!isNum(s.capacity.mw) || s.capacity.mw <= 0)) out.push(`${title}: enter the capacity`);
  for (const f of SOURCE_FIELDS[id]) {
    if (f.profileOnly && (id === "solar" ? state.solarUpload : state.windUpload)) continue;
    const v = s[f.key];
    if (f.options ? !v : !isNum(v)) out.push(`${title}: ${f.label.toLowerCase()}`);
  }
  if (id === "solar") {
    const min = solarMinMw(state, terms);
    if (min && isNum(s.capacity.mw) && s.capacity.mw < min) out.push(`Solar: the tender requires at least ${min} MW (${terms.solarMultiple} × contracted capacity)`);
  }
  if (["biomass", "thermal"].includes(id) && isNum(s.minLoad) && isNum(s.availability) && s.minLoad > s.availability) out.push(`${title}: minimum load above availability`);
  if (id === "bess" && isNum(s.minSoc) && isNum(s.maxSoc) && s.minSoc >= s.maxSoc) out.push("Battery: minimum state of charge must be below the maximum");
  return out;
}

/** Everything that stops the sizing, as messages (empty when it can run). */
/**
 * The pooling stations: the share of the 33 kV bus energy that reaches the 220 kV billing meter
 * from each site. One site: the shared transformer and line in state.losses for both. Separate
 * sites: each site's own transformer and line (state.sites.solarSite / windSite). The sizing
 * dispatches at one bus with one evacuation factor (the wind site's); the solar site's energy is
 * scaled by the ratio of the two on the way in, so each site's energy carries its own losses.
 */
export function siteFactors(state) {
  const lf = lossFactorsOf(state);
  const shared = (1 - lf.trafo) * (1 - lf.line);
  if (!splitSitesOn(state)) return { split: false, solar: shared, wind: shared, common: shared, trafo: lf.trafo, line: lf.line, solarSite: null, windSite: null };
  const site = (k) => {
    const x = state.sites?.[k] || {};
    const trafo = x.trafoLossPct ?? lf.trafo;
    const line = x.lineLossPct ?? lf.line;
    return { trafo, line, poi: (1 - trafo) * (1 - line) };
  };
  const a = site("solarSite");
  const b = site("windSite");
  return { split: true, solar: a.poi, wind: b.poi, common: b.poi, trafo: b.trafo, line: b.line, solarSite: a, windSite: b };
}

/** Separate sites apply when the bid has solar, wind and a battery. */
export function splitSitesOn(state) {
  return Boolean(state.sites?.split && state.sources.solar && state.sources.wind && state.sources.bess);
}

export function missingInputs(state, terms) {
  const out = [...capacityIssues(state, terms)];
  const on = SOURCE_IDS.filter((id) => state.sources[id]);
  if (!on.some((id) => id !== "bess")) out.push("Switch on at least one generating source");
  for (const id of SOURCE_IDS) {
    if (terms?.mandatory?.[id] && !state.sources[id]) out.push(`${SOURCES.find((x) => x.id === id).title} is required by the tender`);
  }
  for (const id of on) out.push(...sourceIssues(state, id, terms));
  for (const f of FINANCE_FIELDS) if (!isNum(state[f.section][f.key])) out.push(`Financing: ${f.label.toLowerCase()}`);
  if (terms?.sale && terms.sale !== "not_allowed" && state.market.sell === null) out.push("Say whether to sell in the market what the tender allows");
  if (state.market.sell && state.market.source === "flat" && !isNum(state.market.flatPrice)) out.push("Market: enter the flat sale price");
  if (!terms?.rules?.length) out.push("The tender sets no supply floor to size for");
  return out;
}

// ---------------------------------------------------------------- hours and profiles

export function peakHours(peak) {
  const n = Math.max(1, Math.min(24, Math.round(peak.hours || 0)));
  const start = ((Math.round(peak.start || 0) % 24) + 24) % 24;
  return Array.from({ length: n }, (_, k) => (start + k) % 24);
}

export function peakMask(peak) {
  // hour by hour when the plan picks its own hours each day (SECI: the costliest hours)
  if (peak?.mask?.length === E.HOURS) return Uint8Array.from(peak.mask);
  const hours = new Set(peakHours(peak));
  const mask = new Uint8Array(E.HOURS);
  for (let t = 0; t < E.HOURS; t += 1) if (hours.has(E.HOUR_OF_DAY[t])) mask[t] = 1;
  return mask;
}

/** Hours of the day a peak floor measured over "any" hours applies to: the tender's windows, or all. */
export function anyHours(peak) {
  const windows = peak?.windows || [];
  if (!windows.length) return Array.from({ length: 24 }, (_, h) => h);
  const out = new Set();
  for (const w of windows) {
    const a = Number(String(w.start).slice(0, 2));
    const b = Number(String(w.end).slice(0, 2));
    for (let h = a; h !== b; h = (h + 1) % 24) out.add(h);
  }
  return [...out].sort((x, y) => x - y);
}

export function anyMask(peak) {
  const hours = new Set(anyHours(peak));
  const mask = new Uint8Array(E.HOURS);
  for (let t = 0; t < E.HOURS; t += 1) if (hours.has(E.HOUR_OF_DAY[t])) mask[t] = 1;
  return mask;
}

export function peakLabel(peak) {
  const hrs = peakHours(peak);
  const end = (hrs[hrs.length - 1] + 1) % 24;
  return `${String(hrs[0]).padStart(2, "0")}:00–${String(end).padStart(2, "0")}:00`;
}

/** A capacity-factor series scaled so its mean is the bidder's CUF (no hour above 1). */
export function scaleToCuf(cf, cuf) {
  let out = Float64Array.from(cf);
  for (let k = 0; k < 60; k += 1) {
    const mean = out.reduce((a, b) => a + b, 0) / out.length;
    if (mean <= 0) break;
    const f = cuf / mean;
    if (Math.abs(f - 1) < 1e-9) break;
    out = out.map((v) => Math.min(1, v * f));
  }
  return out;
}

/** Hourly solar and wind capacity factors: the chosen profile's shape at the bidder's CUF. */
export function resourceProfiles(state) {
  const { solar, wind } = state.src;
  const flat = () => new Float64Array(E.HOURS);
  const solarShape = state.solarUpload ? Float64Array.from(state.solarUpload.values) : (isNum(solar.cuf) ? E.synthSolarCf({ targetCuf: solar.cuf, dcAc: solar.dcAc || 1 }) : flat());
  const windShape = state.windUpload ? Float64Array.from(state.windUpload.values) : (isNum(wind.cuf) ? E.synthWindCf({ targetCuf: wind.cuf }) : flat());
  let solarCf = isNum(solar.cuf) ? scaleToCuf(E.applyMonthlyScale(solarShape, state.solarMonthScale), solar.cuf) : flat();
  // a second solar location (DMRC ORE/01: at most two, each 40% to 60% of the capacity): its own CUF
  // and its own weather (a typical profile with other cloudy days), blended by the capacity at each
  const second = solarSecondOf(state);
  if (second && isNum(solar.cuf)) {
    const shape2 = E.synthSolarCf({ targetCuf: second.cuf, dcAc: solar.dcAc || 1, seed: SECOND_SITE_SEED });
    const cf2 = scaleToCuf(E.applyMonthlyScale(shape2, state.solarMonthScale), second.cuf);
    solarCf = solarCf.map((v, t) => second.share * v + (1 - second.share) * cf2[t]);
  }
  return {
    solarCf,
    windCf: isNum(wind.cuf) ? scaleToCuf(E.applyMonthlyScale(windShape, state.windMonthScale), wind.cuf) : flat(),
  };
}

const SECOND_SITE_SEED = 29; // the second location's weather: another draw of the typical year than the first's (seed 11)

/** The second solar location of a bid, or null: { share (of the capacity at the first location), cuf (the second's) }. */
export function solarSecondOf(state) {
  const s = state.solarSecond;
  if (!s?.on || !isNum(s.share) || !(s.share > 0 && s.share < 1)) return null;
  const cuf = isNum(s.cuf) && s.cuf > 0 ? s.cuf : state.src?.solar?.cuf;
  return isNum(cuf) ? { share: s.share, cuf } : null;
}

/** The solar CUF of the whole plant: the first location's, or the two locations' by their shares. */
export function blendedSolarCuf(state) {
  const cuf = state.src?.solar?.cuf;
  const second = solarSecondOf(state);
  return second && isNum(cuf) ? second.share * cuf + (1 - second.share) * second.cuf : cuf;
}

// ---------------------------------------------------------------- IEX market prices

export const MARKET_URL = "/market/iex_hourly_prices.json";
export const MARKETS = ["GDAM", "DAM", "RTM"];
let pricesPromise = null;

/** The hourly IEX price year (Rs/MWh per market), fetched once per page load. */
export function loadMarketPrices() {
  if (!pricesPromise) {
    pricesPromise = fetch(MARKET_URL, { credentials: "same-origin" })
      .then((r) => {
        if (!r.ok) throw new Error(`market prices unavailable (${r.status})`);
        return r.json();
      })
      .catch((err) => {
        pricesPromise = null;
        throw err;
      });
  }
  return pricesPromise;
}

// the same year in 15-minute blocks (tools/build_iex_prices.py), loaded only for the 15-minute dispatch
export const MARKET15_URL = "/market/iex_15min_prices.json";
let prices15Promise = null;

/** The IEX price year in 35,040 15-minute blocks (Rs/MWh per market), fetched once when first needed. */
export function loadMarketPrices15() {
  if (!prices15Promise) {
    prices15Promise = fetch(MARKET15_URL, { credentials: "same-origin" })
      .then((r) => {
        if (!r.ok) throw new Error(`15-minute market prices unavailable (${r.status})`);
        return r.json();
      })
      .catch((err) => {
        prices15Promise = null;
        throw err;
      });
  }
  return prices15Promise;
}

/**
 * The 15-minute dispatch request with the exchange's own 15-minute prices (Rs/kWh) for the market
 * the surplus is sold on and the market power is bought from; without them the engine uses each
 * hour's price in its four blocks.
 */
export function withPrices15(request, state, terms, prices15) {
  const blocks = (market) => prices15?.markets?.[market]?.blocksRsPerMwh || null;
  const out = { ...request, payload: { ...request.payload, ctx: { ...request.payload.ctx } } };
  const sale = state.market?.sell && state.market.source !== "flat" ? blocks(state.market.source) : null;
  if (sale && out.payload.ctx.surplusPrice) out.payload.ctx.surplusPrice15 = sale.map((v) => Math.round(v) / 1000);
  const buy = out.payload.purchase && terms?.purchase?.market ? blocks(terms.purchase.market) : null;
  if (buy) out.payload.purchase = { ...out.payload.purchase, prices15: buy.map((v) => Math.round(v) / 1000) };
  return out;
}

/** The chosen market's 8,760 hourly prices in Rs/kWh, or null for a flat price. */
export function marketSeries(state, prices) {
  const m = prices?.markets?.[state.market?.source];
  return m ? m.hourlyRsPerMwh.map((v) => v / 1000) : null;
}

export function marketLabel(state, prices) {
  const src = state.market?.source;
  if (!src || src === "flat") return `flat ₹${state.market.flatPrice}/kWh`;
  const m = prices?.markets?.[src];
  return m ? `IEX ${src} (avg ₹${(m.meanRsPerMwh / 1000).toFixed(2)}/kWh)` : `IEX ${src}`;
}

// ---------------------------------------------------------------- model inputs

const SIZE_KEY = { solar: "solarMw", wind: "windMw", hydro: "hydroMw", biomass: "biomassMw", thermal: "thermalMw", bess: "bessMw" };

/** The bidder's inputs in the engine's terms: costs, finance, battery, biomass, plants and size ranges. */
/** An ISO date from a tender date (string or timestamp); null when it is not one. */
function isoDate(v) {
  if (v === null || v === undefined || v === "") return null;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : null;
}

export function modelInputs(state, terms) {
  const { src, sources } = state;
  const on = (id) => Boolean(sources[id]);
  const s = src;
  const costs = {
    solarCrPerMw: on("solar") ? s.solar.capex : 0,
    windCrPerMw: on("wind") ? s.wind.capex : 0,
    bessCrPerMwh: on("bess") ? s.bess.capex : 0,
    bessPcsCrPerMw: 0,
    biomassCrPerMw: on("biomass") ? s.biomass.capex : 0,
    evacuationCr: state.costs.evacuationCr || 0,
    preopPct: state.costs.preopPct || 0,
    // the construction schedule (0 months: the IDC is inside the pre-operative share)
    constructionMonths: state.costs.constructionMonths || 0,
    drawdown: state.costs.drawdown || "linear",
    drawOrder: state.costs.drawOrder || "proRata",
    // the finance team's inputs (docs/dev/FINANCE-V3-SPEC.md): hard-cost phasing, the module share for the sensitivities
    phasing: state.costs.phasing || null,
    moduleSharePct: state.costs.moduleSharePct ?? 0.45,
    // charges the tender levies on the sized plant (SECI-FDRE-X: Success Charges on the Installed
    // Capacity, with GST), added to the project cost once the plant is sized
    otherCapexCr: typeof terms?.otherCapexCr === "function" && state.lp?.sizes ? terms.otherCapexCr(state.lp.sizes, plantMw(state, terms)) : 0,
    plants: ["hydro", "thermal"].filter(on).map((id) => ({
      id,
      capexCrPerMw: s[id].capex,
      fixedLakhPerMw: s[id].fixed,
      energyRsPerKwh: s[id].energy,
      recRsPerKwh: id === "thermal" ? s.thermal.rec : 0,
      escalation: s[id].escalation,
    })),
  };
  const selling = Boolean(state.market?.sell) && Boolean(terms?.sale) && terms.sale !== "not_allowed";
  const fin = {
    ...state.fin,
    // the timeline: the bidder's COD, else the tender's supply start date
    codDate: state.fin.codDate || isoDate(terms?.supplyStart),
    years: terms?.years || state.fin.years,
    sellSurplus: selling,
    surplusPrice: selling && state.market.source === "flat" ? state.market.flatPrice || 0 : 0,
    solarOmLakhPerMw: on("solar") ? s.solar.om : 0,
    windOmLakhPerMw: on("wind") ? s.wind.om : 0,
    bessOmLakhPerMwh: on("bess") ? s.bess.om : 0,
    biomassOmLakhPerMw: on("biomass") ? s.biomass.om : 0,
    biomassFuelRsPerKwh: on("biomass") ? s.biomass.fuel : 0,
    biomassFuelEscalation: on("biomass") ? s.biomass.fuelEscalation : 0,
    solarDegradation: on("solar") ? s.solar.degradation : 0,
    // time-block floors with a penalty (SECI RTC-TM: 1.5 x tariff on the energy short)
    // (SECI-FDRE-X: a monthly reconciliation, the energy short beyond the free tolerance at 1.5 x tariff)
    blockPenaltyMultiple: Math.max(0, ...(terms?.rules || []).filter((r) => (r.basis === "block" || r.basis === "monthly") && r.penaltyMultiple != null).map((r) => r.penaltyMultiple)),
    // SECI-FDRE-X: the Payment Security Mechanism, a discount in Rs/kWh on every bill (0 when not taken)
    psmRsPerKwh: terms?.psmRsPerKwh || 0,
    // SECI Peak Solar: Viability Gap Funding for the battery, a capital grant in instalments (null: none)
    // (a tender without a VGF rule keeps a grant entered on the bid's finance, as the workbook checks do)
    vgf: typeof terms?.vgf === "function" ? (state.lp?.sizes ? terms.vgf(state.lp.sizes) : null) : (state.fin?.vgf?.totalCr > 0 ? state.fin.vgf : null),
    windDegradation: 0,
  };
  // yearly costs the tender itself brings (DMRC ORE/01: the Contract Bank Guarantee's commission), as
  // lines of the model's other fixed cost beside the bidder's own; the sizing LP reads the one figure
  const tenderLines = typeof terms?.fixedCostLines === "function" ? (terms.fixedCostLines(state) || []).filter((l) => l.crPerYear > 0) : [];
  if (tenderLines.length) {
    const own = (state.fin.otherFixedLines || []).filter((l) => (l.crPerYear || 0) > 0);
    const base = own.length ? own : (state.fin.otherFixedCr > 0 ? [{ label: "Other fixed cost", crPerYear: state.fin.otherFixedCr, escalation: null }] : []);
    fin.otherFixedLines = [...base, ...tenderLines];
    fin.otherFixedCr = (state.fin.otherFixedCr || 0) + tenderLines.reduce((a, l) => a + l.crPerYear, 0);
  }
  const duration = s.bess.duration === "free" ? null : Number(s.bess.duration) || null;
  const bess = {
    ...E.DEFAULT_BESS,
    // the round trip seen from the 33 kV bus, after the battery's own losses beyond its quoted point
    rte: lossFactorsOf(state, s.bess.rte ?? E.DEFAULT_BESS.rte).rteBus,
    minSoc: s.bess.minSoc ?? 0,
    maxSoc: s.bess.maxSoc ?? 1,
    initSoc: Math.min(s.bess.maxSoc ?? 1, Math.max(s.bess.minSoc ?? 0, 0.5)),
    annualDegradation: on("bess") ? s.bess.degradation || 0 : 0,
    augmentation: s.bess.augmentation || "none",
    augmentationYears: Array.isArray(s.bess.augmentationYears) ? s.bess.augmentationYears : undefined,
    costDeclinePct: 0,
    durationH: duration,
  };
  const p = plantMw(state, terms) || 1;
  const limit = (id) => capacityLimit(state, terms, id);
  const range = (id) => {
    const c = s[id].capacity;
    const mw = limit(id);
    if (!on(id) || !isNum(mw)) return { locked: true, value: 0 };
    let min = 0;
    if (id === "solar") min = Math.min(mw, solarMinMw(state, terms) || 0);
    return c.mode === "fixed" ? { locked: true, value: mw } : { locked: false, value: mw, min, max: mw };
  };
  const vars = {
    solarMw: range("solar"),
    windMw: range("wind"),
    bessMw: range("bess"),
    bessMwh: on("bess") && isNum(limit("bess"))
      ? (s.bess.capacity.mode === "fixed" && duration ? { locked: true, value: limit("bess") * duration } : { locked: false, value: 0, min: 0, max: limit("bess") * (duration || 8) })
      : { locked: true, value: 0 },
  };
  if (on("biomass")) vars.biomassMw = range("biomass");
  for (const id of ["hydro", "thermal"]) if (on(id)) vars[`${id}Mw`] = range(id);
  // ramp rate per minute → the most the output may change from one hour to the next
  const perHour = (ramp) => (isNum(ramp) ? Math.min(1, ramp * 60) : undefined);
  const biomass = on("biomass") ? { availability: s.biomass.availability, maxPlf: s.biomass.cuf, minLoad: s.biomass.minLoad || 0, rampPerHour: perHour(s.biomass.ramp) } : null;
  const plants = ["hydro", "thermal"].filter(on).map((id) => ({
    id,
    green: id === "hydro",
    availability: s[id].availability,
    minLoad: id === "thermal" ? s.thermal.minLoad || 0 : 0,
    ...(id === "thermal" && isNum(s.thermal.ramp) ? { rampPerHour: perHour(s.thermal.ramp) } : {}),
    cuf: s[id].cuf,
    ...(id === "hydro" && Array.isArray(s.hydro.monthlyCuf) && s.hydro.monthlyCuf.every(isNum) ? { cuf: null, monthlyCuf: s.hydro.monthlyCuf } : {}),
    capexCrPerMw: s[id].capex,
    fixedLakhPerMw: s[id].fixed,
    energyRsPerKwh: s[id].energy,
    recRsPerKwh: id === "thermal" ? s.thermal.rec : 0,
    escalation: s[id].escalation,
  }));
  return { costs, fin, bess, vars, biomass, plants, plantMw: p };
}

// ---------------------------------------------------------------- HiGHS request

const round = (arr, d) => Array.from(arr, (v) => Math.round(v * 10 ** d) / 10 ** d);

// the sizing's hour-by-hour dispatch of its modelled years (rtc_lp.solve returnDispatch), kept beside
// the sizing result it belongs to and not in the saved bid (about 0.4 MB); the workbook's dispatch
// sheets are written from it, and a bid opened from a save (no dispatch) gets the yearly values
const DISPATCH = new WeakMap();
export const dispatchFor = (lp) => (lp && typeof lp === "object" && DISPATCH.get(lp)) || null;
export function keepDispatch(lp, dispatch) {
  if (lp && typeof lp === "object" && dispatch) DISPATCH.set(lp, dispatch);
}

/**
 * What the next sizing starts from (rtc_lp.solve's seed): a sized design's tariff, sizes and energy
 * by year, per contracted MW so it scales to another bid size. Kept in the state as sizingSeed
 * when a sizing finishes; inputs changing do not clear it.
 */
export function sizingSeedOf(lp, plant) {
  const life = lp?.lifetime || [];
  if (!life.length || !(plant > 0) || !lp.sizes) return null;
  const per = (v) => (Number.isFinite(v) ? v / plant : 0);
  return {
    from: "your last sizing",
    tariff: lp.tariff,
    perMw: Object.fromEntries(Object.entries(lp.sizes).filter(([, v]) => Number.isFinite(v)).map(([k, v]) => [k, per(v)])),
    deliveredPerMw: life.map((y) => per(y.deliveredMwh)),
    exportPerMw: life.map((y) => per(y.exportMwh)),
  };
}

/** The seed for a sizing of `plant` MW over `years`: the last sizing, else the tender's typical design; null when neither fits. */
export function seedFor(state, terms, plant, years) {
  const s = state.sizingSeed || terms.typicalSeed?.(years) || null;
  if (!s || !(plant > 0) || s.deliveredPerMw?.length !== years) return null;
  const keys = ["solarMw", "windMw", "bessMw", "bessMwh"];
  if (!keys.every((k) => Number.isFinite(s.perMw?.[k]))) return null;
  return {
    from: s.from,
    tariff: Math.round(s.tariff * 100) / 100,
    sizes: Object.fromEntries(Object.entries(s.perMw).map(([k, v]) => [k, v * plant])),
    deliveredMwh: s.deliveredPerMw.map((v) => v * plant),
    exportMwh: (s.exportPerMw || s.deliveredPerMw.map(() => 0)).map((v) => v * plant),
  };
}

/** ₹/kWh: the stand-in market price when the buyer takes every sale at its share of the tariff (never paid: the share is always the lower). */
export const BUYER_ONLY_PRICE = 1000;

export function lpPayload(state, terms, { solarCf, windCf }, prices = null) {
  const m = modelInputs(state, terms);
  const rules = terms.rules || [];
  const selling = Boolean(state.market.sell) && Boolean(terms.sale) && terms.sale !== "not_allowed";
  // the profiles at the 33 kV bus: the CUF less the stages after its measuring point
  const lf = lossFactorsOf(state);
  // the pooling stations (siteFactors): separate sites carry their own transformer and line
  // losses; the solar site's energy is scaled by its factor against the wind site's, which the
  // dispatch applies to everything
  const sf = siteFactors(state);
  const solarScale = sf.split && sf.common > 0 ? sf.solar / sf.common : 1;
  const payload = {
    ctx: {
      // round-the-clock supply at the contracted capacity (at the meter); SECI-FDRE-X: only in the hours
      // the buyer takes (terms.supplyMask); DMRC ORE/01: the buyer's own load, hour by hour in MW (terms.demand)
      demand: terms.demand?.length === E.HOURS ? Array.from(terms.demand)
        : terms.supplyMask ? Array.from(terms.supplyMask, (v) => (v ? m.plantMw : 0)) : new Array(E.HOURS).fill(m.plantMw),
      solarCf: round(Array.from(solarCf, (v) => v * lf.solar * solarScale), 6),
      windCf: round(Array.from(windCf, (v) => v * lf.wind), 6),
      plantMw: m.plantMw,
      lossPct: 0,
      trafoLossPct: sf.trafo, // 33/220 kV power transformer (separate sites: the wind site's)
      lineLossPct: sf.line, // 220 kV line to the GSS billing meter
      sellSurplus: selling,
      extraExportMw: 0,
    },
    bess: m.bess,
    costs: { ...m.costs },
    fin: { ...m.fin, demandGrowth: 0, sellSurplus: selling, surplusPrice: selling && state.market.source === "flat" ? state.market.flatPrice : 0 },
    dfrTarget: rules.find((r) => r.hours === "all")?.target ?? 0,
    dfrBasis: "annual",
    vars: m.vars,
    compliance: rules.map(({ id, label, basis, hours, target, penaltyMultiple, max, excessTariffShare, tolerance }) => ({ id, label, basis, hours, target,
      ...(penaltyMultiple != null ? { penaltyMultiple } : {}), ...(max != null ? { max } : {}), ...(excessTariffShare != null ? { excessTariffShare } : {}),
      ...(tolerance != null ? { tolerance } : {}) })),
    returnLifetime: true,
    returnHourly: true,
    returnDispatch: true, // every modelled year hour by hour, for the workbook's dispatch sheets
    tariffGuess: state.lp?.tariff || 5.5,
    timeLimitS: 1200, // HiGHS budget for all Dinkelbach iterations together
  };
  delete payload.costs.plants;
  // start from the last sizing (or the tender's typical design), scaled to this bid: about half the time
  const seed = seedFor(state, terms, m.plantMw, m.fin.years || 25);
  if (seed) {
    payload.seed = seed;
    payload.tariffGuess = seed.tariff;
  }
  if (m.biomass) payload.biomass = m.biomass;
  if (m.plants.length) payload.plants = m.plants;
  // the tender's least green share applies once a non-RE source supplies
  if (m.plants.some((pl) => !pl.green)) payload.greenShareMin = terms.greenMin ?? 0;
  // DMRC ORE/01: the buyer has the first right to every sale at a share of the tariff
  // (terms.saleTariffShare): a sale earns the lower of that and the market's price. When the bid
  // plans on the buyer taking all of it (terms.saleToBuyerOnly) no market is priced: a market price
  // far above any tariff makes the buyer's share the lower in every hour
  if (selling && terms.saleTariffShare != null) payload.saleTariffShare = terms.saleTariffShare;
  if (selling && terms.saleTariffShare != null && terms.saleToBuyerOnly) payload.fin.surplusPrice = BUYER_ONLY_PRICE;
  const series = selling && !(terms.saleTariffShare != null && terms.saleToBuyerOnly) ? marketSeries(state, prices) : null;
  if (series) {
    payload.ctx.surplusPrice = series.map((v) => Math.round(v * 1000) / 1000);
    payload.fin.surplusEscalation = state.market.escalation || 0;
  }
  if (selling) {
    payload.ppaFirst = true; // supply the PPA before selling anything
    if (terms.sale === "mandated_solar") {
      payload.exportSources = "solar";
      // the mandated solar sells over its own interconnection: only its output limits the sale
      payload.ctx.extraExportMw = m.vars.solarMw.locked ? m.vars.solarMw.value : m.vars.solarMw.max;
    }
  }
  if (splitSitesOn(state)) payload.sites = { split: true };
  // SECI-FDRE-X: power bought from the green market or a bilateral agreement within a share of the
  // year's energy, at the hourly price of terms.purchase.market plus charges
  const buy = terms.purchase;
  const buyPrices = buy?.enabled ? prices?.markets?.[buy.market]?.hourlyRsPerMwh : null;
  if (buy?.enabled && buyPrices) {
    payload.purchase = { maxShare: buy.maxShare, prices: buyPrices.map((v) => Math.round(v) / 1000), chargesRsPerKwh: buy.chargesRsPerKwh || 0, escalation: state.market.escalation || 0 };
  }
  // the hours a sale is allowed in (SECI-FDRE-X: connectivity for the non-solar hours only)
  if (selling && terms.saleMask) payload.saleMask = Array.from(terms.saleMask);
  // SECI-FDRE-X (RfS 8.1.f): a sale while the day's supply is short is a breach, so the optimizer
  // sells only on days it meets in full, and values those sales at the market price
  if (selling && terms.saleOnMetDays) payload.saleOnMetDays = true;
  if (rules.some((r) => r.hours === "peak" || r.hours === "offpeak" || r.hours === "remaining")) payload.peakMask = Array.from(peakMask(terms.peak));
  else if (rules.some((r) => r.hours === "any") && terms.peak?.windows?.length) payload.peakMask = Array.from(anyMask(terms.peak));
  // SECI FDRE-RTC-V (Amendment-03): the Solar Hours, whose floor, cap and excess differ
  if (rules.some((r) => r.hours === "solar" || r.hours === "remaining")) payload.solarMask = Array.from(terms.solar.mask);
  return payload;
}

/** Start the 15-minute dispatch of the sized plant for every PPA year (an engine job). */
export function dispatch15Request(payload, lp) {
  const { returnHourly, returnLifetime, returnDispatch, tariffGuess, timeLimitS, seed, ...rest } = payload;
  const sizes = Object.fromEntries(Object.entries(lp.sizes || {}).map(([k, v]) => [k, Math.max(0, Number(v) || 0)]));
  // the days the sizing met in full, which alone sell (SECI-FDRE-X): the 15-minute dispatch starts from them
  if (rest.saleOnMetDays && Array.isArray(lp.saleDayMask)) rest.saleDayMask = { years: lp.years, masks: lp.saleDayMask };
  return { payload: rest, sizes, tariff: lp.tariff };
}

/** POST the request and read the NDJSON stream (log lines, progress, result). */
export async function runSizing(payload, { onLog, onProgress, signal } = {}) {
  const res = await fetch("/api/rtc/lp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok || !res.body) {
    let msg = `engine returned ${res.status}`;
    try {
      const j = await res.json();
      msg = j.error || j.detail || msg;
    } catch { /* not JSON */ }
    throw new Error(msg);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let result = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const raw = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!raw) continue;
      const ev = JSON.parse(raw);
      if (ev.type === "log") onLog?.(ev);
      else if (ev.type === "progress") onProgress?.(ev);
      else if (ev.type === "result") result = ev.result;
      else if (ev.type === "error") throw new Error(ev.error);
    }
  }
  if (!result) throw new Error("The engine closed the connection before the sizing finished.");
  return result;
}

// ---------------------------------------------------------------- results

/** Sizes the optimizer left at the top of their range: it would have built more. */
export function sizesAtMax(lp, state, terms) {
  return SOURCE_IDS.filter((id) => {
    const c = state.src[id].capacity;
    const size = lp?.sizes?.[SIZE_KEY[id]];
    const mw = capacityLimit(state, terms, id);
    return state.sources[id] && c.mode === "optimise" && isNum(mw) && size !== undefined && size >= mw - 0.5;
  });
}

/** Fill every empty input with the industry benchmark (values already entered are kept). */
export function fillBenchmarks(state, terms) {
  const filled = { ...(state.filled || {}) };
  // a tender's own benchmark where it has one (terms.benchmarks: SECI-FDRE-X's battery price and debt terms)
  const bench = (section, key) => terms?.benchmarks?.[section]?.[key] ?? BENCHMARKS[section][key];
  const take = (path, current, value) => {
    if (current !== null && current !== undefined && current !== "") return current;
    filled[path] = true;
    return value;
  };
  const src = Object.fromEntries(SOURCE_IDS.map((id) => {
    const s = state.src[id];
    const next = { ...s, capacity: { ...s.capacity, mode: s.capacity.mode || "optimise" } };
    for (const f of SOURCE_FIELDS[id]) next[f.key] = take(`${id}.${f.key}`, s[f.key], bench(id, f.key));
    return [id, next];
  }));
  const fin = { ...state.fin };
  const costs = { ...state.costs };
  for (const f of FINANCE_FIELDS) {
    const target = f.section === "fin" ? fin : costs;
    target[f.key] = take(`${f.section}.${f.key}`, target[f.key], bench(f.section, f.key));
  }
  const market = { ...state.market };
  // market sale is left off: switch it on to sell what the tender allows
  if (terms?.sale && terms.sale !== "not_allowed" && market.sell === null) {
    market.sell = false;
    filled["market.sell"] = true;
  }
  return { ...state, src, fin, costs, market, filled, lp: null };
}

/** Year-by-year operations for runFinancialModel, from the LP's lifetime energy. */
/** The DSM settings and sources of a bid state, for opsFromLp. */
export const dsmFor = (state) => ({ settings: state.dsm || DSM_DEFAULTS, sources: state.sources });

/**
 * What the financial model needs of a finished 15-minute dispatch (the engine job's years): each
 * PPA year's energy at the meter and its money. Kept on the bid as state.lp.d15.years.
 */
export function d15YearsOf(years) {
  const num = (v) => (Number.isFinite(v) ? v : 0);
  return (years || []).filter((y) => Number.isInteger(y?.year)).sort((a, b) => a.year - b.year).map((y) => {
    const rules = y.rules || [];
    // the energy that is penalised: beyond the monthly tolerance, and short of a priced time-block floor
    const blockShort = rules.filter((r) => r.basis === "block" && r.penaltyMultiple != null).reduce((a, r) => a + num(r.shortfallMu), 0);
    const monthly = rules.filter((r) => r.tolerance != null && Number.isFinite(r.achieved));
    return {
      year: y.year,
      demandMu: num(y.demandMu),
      deliveredMu: num(y.deliveredMu),
      soldMu: Math.max(0, num(y.soldMu) - num(y.toBuyerMu)), // to the market
      toBuyerMu: num(y.toBuyerMu),
      soldRevenueCr: Number.isFinite(y.soldRevenueCr) ? y.soldRevenueCr : null,
      boughtMu: num(y.boughtMu),
      boughtCostCr: num(y.boughtCostCr),
      penalisedMu: num(y.penalisedMu) + blockShort,
      worstMonth: monthly.length ? Math.min(...monthly.map((r) => r.achieved)) : null,
      allMet: Boolean(y.allMet),
      solarMu: num(y.solarMu),
      curtailedMu: num(y.curtailedMu),
      chargedMu: num(y.chargedMu),
      dischargedMu: num(y.dischargedMu),
    };
  });
}

/**
 * Whether a bid's sizing carries a finished 15-minute dispatch the financial model can run on:
 * every PPA year of the sizing, with the sale's revenue when the sale is at market prices.
 */
export function hasD15(lp) {
  const years = lp?.d15?.years;
  if (!Array.isArray(years) || !years.length || years.length < (lp.lifetime?.length || 1)) return false;
  return !lp.market || years.every((y) => y.soldRevenueCr !== null && y.soldRevenueCr !== undefined);
}
/** The financial model takes its energy from the 15-minute dispatch: a finished run, unless switched off (lp.d15.use). */
export const usesD15 = (lp) => hasD15(lp) && lp.d15.use !== false;

export function opsFromLp(lp, fin, bess, dsm = null) {
  const years = fin.years || 25;
  const life = lp.lifetime || [];
  // the 15-minute dispatch of every PPA year, when it was run and is kept on the bid: the year's
  // supply, sale, bought power and penalised shortfall are then its figures, not the hourly sizing's
  const d15 = usesD15(lp) ? lp.d15.years : null;
  // dsm: { settings, sources } → the DSM unit-charge line of every year (the charge itself is
  // worked out in the financial model from the year's tariff); none when not given
  const dsmYears = dsm ? dsmLines({ dsm: dsm.settings, sources: dsm.sources, years }) : null;
  const reps = [...(lp.perYear || [])].sort((a, b) => a.year - b.year);
  const repFor = (y) => reps.filter((r) => r.year <= y).pop() || reps[0] || {};
  return Array.from({ length: years }, (_, i) => {
    const y = i + 1;
    const hourly = life[Math.min(i, life.length - 1)] || {};
    const q = d15 ? d15[Math.min(i, d15.length - 1)] : null;
    // the year's energy and money: the 15-minute dispatch's, else the hourly sizing's
    const row = q ? {
      ...hourly,
      demandMwh: q.demandMu * 1000, deliveredMwh: q.deliveredMu * 1000, exportMwh: q.soldMu * 1000, buyerExcessMwh: q.toBuyerMu * 1000,
      blockShortfallMwh: q.penalisedMu * 1000, purchaseCostCr: q.boughtCostCr,
      ...(q.soldRevenueCr !== null && q.soldRevenueCr !== undefined ? { exportRevenueCr: q.soldRevenueCr } : {}),
    } : hourly;
    const f = E.yearFactors(y, fin, bess);
    const demandMWh = row.demandMwh || 0;
    const deliveredMWh = row.deliveredMwh || 0;
    return {
      year: y,
      ...f,
      demandMWh,
      deliveredMWh,
      dfr: demandMWh > 0 ? deliveredMWh / demandMWh : 1,
      minMonthlyDfr: (q ? q.worstMonth : null) ?? repFor(y).minMonthlyDfr ?? NaN,
      excessMWh: row.exportMwh || 0, // sold in the market
      // Amendment-03: the Solar Hours excess the buyer takes at a share of the tariff (its first right)
      buyerExcessMWh: row.buyerExcessMwh || 0,
      buyerExcessShare: lp.buyerExcessShare || 0,
      curtailMWh: NaN,
      biomassMWh: row.biomassMwh || 0,
      hydroMWh: row.hydroMwh || 0,
      thermalMWh: row.thermalMwh || 0,
      blockShortfallMWh: row.blockShortfallMwh || 0, // short of the time-block floors (SECI RTC-TM), or beyond the monthly tolerance (SECI-FDRE-X)
      // SECI-FDRE-X: power bought from the green market or a bilateral agreement, and the PSM discount on the energy delivered
      chargingCostCr: row.purchaseCostCr || 0,
      pxFeesCr: (fin.psmRsPerKwh || 0) * deliveredMWh * 1e-4,
      // CERC deviation settlement: the year's charge given outright, or its line in the tariff
      ...(row.dsmChargeCr !== undefined ? { dsmChargeCr: row.dsmChargeCr } : dsmYears ? dsmYears[i] : {}),
      // surplus sale revenue at the hourly market price, when the sizing used one
      ...(lp.market && row.exportRevenueCr !== undefined ? { surplusRevenueCr: row.exportRevenueCr } : {}),
    };
  });
}

const GEN_KEYS = ["solar", "wind", "hydro", "biomass", "thermal"];

/** Where year-1 energy came from: direct delivery split by each hour's generation shares. */
export function energyMix(hourly) {
  const out = { solar: 0, wind: 0, hydro: 0, biomass: 0, thermal: 0, battery: 0, export: 0, curtail: 0, unmet: 0, demand: 0, exportRevenueCr: 0 };
  if (!hourly) return out;
  for (let t = 0; t < hourly.direct.length; t += 1) {
    const gen = GEN_KEYS.map((k) => hourly[k]?.[t] || 0);
    const g = gen.reduce((a, b) => a + b, 0);
    const d = hourly.direct[t];
    if (g > 0) GEN_KEYS.forEach((k, i) => { out[k] += (d * gen[i]) / g; });
    out.battery += hourly.discharge[t];
    out.export += hourly.export[t];
    // a sale in an hour the buyer has the first right to earns at most its share of the tariff (Amendment-03)
    const cap = hourly.saleCap?.[t];
    if (hourly.price) out.exportRevenueCr += hourly.export[t] * (cap != null ? Math.min(hourly.price[t], cap) : hourly.price[t]) * 1e-4;
    out.curtail += hourly.curtail[t];
    out.demand += hourly.demand[t];
    out.unmet += Math.max(0, hourly.demand[t] - d - hourly.discharge[t]);
  }
  return out;
}

export function capexBySource(sizes, costs) {
  const pre = 1 + (costs.preopPct || 0);
  const plant = (id) => (sizes[`${id}Mw`] || 0) * ((costs.plants || []).find((p) => p.id === id)?.capexCrPerMw || 0) * pre;
  return {
    solar: (sizes.solarMw || 0) * costs.solarCrPerMw * pre,
    wind: (sizes.windMw || 0) * costs.windCrPerMw * pre,
    hydro: plant("hydro"),
    biomass: (sizes.biomassMw || 0) * (costs.biomassCrPerMw || 0) * pre,
    thermal: plant("thermal"),
    bess: ((sizes.bessMwh || 0) * costs.bessCrPerMwh + (sizes.bessMw || 0) * (costs.bessPcsCrPerMw || 0)) * pre,
  };
}

export { SIZE_KEY };
