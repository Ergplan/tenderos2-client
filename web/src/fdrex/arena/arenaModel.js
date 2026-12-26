// The FDRE-X Arena: agents ("riders") that each take one site and one scenario, size the plant with
// HiGHS against the tender's rules, and then try to bring the tariff down through a ladder of
// tariff bands, from the dearest band to the cheapest. A band is "reached" when the plant earns the
// hurdle equity IRR, and the lowest annual DSCR stays at or above the hurdle DSCR, at a tariff
// inside it. When the user lets them, the riders may change the financing (more debt, a longer
// loan, a lower rate, within the limits set here) to reach a band; every such plan is re-sized by
// HiGHS before it counts. Nothing here is estimated: every tariff, IRR and DSCR comes from the
// sizing (engine/sizing/rtc_lp.py) and the financial model (web/src/rtc/engine.js
// runFinancialModel), as on the Size and Financial model steps.
//
// The stretch of a plan says how far its assumptions sit from the Base case towards the most
// favourable values the Arena allows (the Aggressive scenario's prices, the financing limits):
// 0 is Base, 100 is everything at its most favourable; below 0 a plan reaches the band with costs
// above Base (more margin). Among the plans that reach a band, the most feasible is the one with
// the least stretch.
//
// Plain JavaScript: used in the browser by ArenaStep.jsx and in Node by tools/check_fdrex_arena.mjs.
import * as E from "../../rtc/engine.js";
import { dsmFor, fillBenchmarks, lpPayload, missingInputs, modelInputs, opsFromLp, resourceProfiles } from "../../bid/model.js";

export const ARENA_STORAGE_KEY = "tenderos.fdrex.arena.v1";

// ---------------------------------------------------------------- the four questions

export const QUESTIONS = [
  {
    id: "reader", title: "Who will read the results?",
    options: [
      { id: "bidManager", label: "Bid manager", detail: "Per tariff band: can it be reached, at which site, with what plant, the tariff to quote and how much the assumptions are stretched, in plain words." },
      { id: "cfo", label: "CFO / finance head", detail: "The same, with the equity and project IRR, the lowest and average DSCR, debt and equity, project cost, each financing change and the stretch by assumption." },
    ],
  },
  {
    id: "hurdles", title: "Whose hurdles decide what is feasible?",
    options: [
      { id: "market", label: "Market norms (TenderOS)", detail: "Equity IRR 12% (what the recent winning tariffs imply; an estimate) and a lowest annual DSCR of 1.10 (the lenders' floor the Financial model checks)." },
      { id: "own", label: "Our own hurdles", detail: "Enter your equity IRR and lowest DSCR below." },
    ],
  },
  {
    id: "profiles", title: "Do you have your sites' generation profiles?",
    options: [
      { id: "builtin", label: "Not yet: use TenderOS's profiles", detail: "Three sites from the built-in library: Beed (PVsyst solar, measured wind), Ghatnandur wind, and a typical shape at the CUF you enter. Names and CUFs can be changed." },
      { id: "own", label: "Yes: our sites' profiles", detail: "Pick each site's solar and wind profile from your library. Upload a new one on the Design step (Hourly profile › Upload, then Save to library) and it appears here." },
    ],
  },
  {
    id: "levers", title: "What may the agents change?",
    options: [
      { id: "design", label: "Plant design only", detail: "Each rider sizes solar, wind and storage with HiGHS on its scenario's prices and financing. One HiGHS run per site and scenario." },
      { id: "financing", label: "Plant design and financing", detail: "Also more debt, a longer loan or a lower rate, within the limits below, to reach a cheaper band; each such plan re-sized by HiGHS. Up to one more run per band." },
    ],
  },
];

export const MARKET_HURDLES = { equityIrr: 0.12, minDscr: 1.1 };

// ---------------------------------------------------------------- scenarios, sites, bands

/** The market views a rider can take: equipment prices and the lending terms it starts from. */
export const DEFAULT_SCENARIOS = [
  { id: "conservative", name: "Conservative", color: "#7aa2ff", bess: 1.0, solar: 4.4, wind: 7.2, windCufUplift: 0, debtFraction: 0.7, interestRate: 0.095, tenorYears: 15,
    basis: "Base with equipment 10–25% dearer and the older lending terms (70% for 15 years at 9.5%)." },
  { id: "base", name: "Base", color: "#4fd1c5", bess: 0.8, solar: 4.0, wind: 6.5, windCufUplift: 0, debtFraction: 0.75, interestRate: 0.09, tenorYears: 18,
    basis: "The tab's own benchmarks: battery ₹0.80 cr/MWh (CTUIL benchmark, October 2026), solar and wind at CERC-norm prices, IREDA's debt norms (75% for 18 years at 9%)." },
  { id: "market", name: "Market", color: "#f5b83d", bess: 0.8, solar: 3.8, wind: 7.0, windCufUplift: 0.04, debtFraction: 0.75, interestRate: 0.085, tenorYears: 18,
    basis: "What the recent winners imply (the Market check's bridge): new-generation wind turbines (4 points more CUF at ₹7.0 cr/MW) and debt at 8.5%. Estimates." },
  { id: "aggressive", name: "Aggressive", color: "#ff6b8b", bess: 0.65, solar: 3.5, wind: 6.8, windCufUplift: 0.04, debtFraction: 0.8, interestRate: 0.0825, tenorYears: 20,
    basis: "A stress case: equipment 10–20% under Market and the best lending terms. Not yet observed in a tender." },
];
export const SCENARIO_FIELDS = [
  { key: "bess", label: "Battery capex", unit: "₹ cr/MWh", step: 0.01, cost: true },
  { key: "solar", label: "Solar capex", unit: "₹ cr/MWac", step: 0.05, cost: true },
  { key: "wind", label: "Wind capex", unit: "₹ cr/MW", step: 0.05, cost: true },
  { key: "windCufUplift", label: "Wind CUF above the site's", unit: "points", pct: true, step: 0.005 },
  { key: "debtFraction", label: "Debt share", unit: "%", pct: true, step: 0.01, fin: true },
  { key: "interestRate", label: "Interest rate", unit: "%", pct: true, step: 0.0025, fin: true },
  { key: "tenorYears", label: "Loan tenor", unit: "years", step: 1, fin: true },
];

/** The fields that matter to this arena: no wind price or CUF where the tender permits no wind (arena.noWind). */
export const scenarioFields = (arena) => (arena?.noWind ? SCENARIO_FIELDS.filter((f) => !f.key.startsWith("wind")) : SCENARIO_FIELDS);

/** How far the agents may take the financing (when allowed): the lenders' outer terms. */
export const DEFAULT_LIMITS = { debtFraction: 0.8, tenorYears: 20, interestRate: 0.08 };

/** A site: its name and, for solar and wind, a library profile (seedKey or id) or a typical shape, at a CUF. */
export const BUILTIN_SITES = [
  { id: "A", name: "Beed, Maharashtra",
    solar: { source: "library", seedKey: "solar:pvsyst:beed-300mwac-fixed-tilt", name: "Beed 300 MWac fixed tilt (PVsyst)", cuf: 0.2832 },
    wind: { source: "library", seedKey: "wind:wrpc:cluster-validated", name: "Beed wind cluster (validated average)", cuf: 0.3078 } },
  { id: "B", name: "Ghatnandur wind + typical solar",
    solar: { source: "typical", name: "Typical Indian solar shape", cuf: 0.27 },
    wind: { source: "library", seedKey: "wind:wrpc:2898", name: "RSRPL_GHTND_klm_W (Ghatnandur, Beed)", cuf: 0.3178 } },
  { id: "C", name: "High-wind site (assumed)",
    solar: { source: "typical", name: "Typical Indian solar shape", cuf: 0.26 },
    wind: { source: "typical", name: "Typical Indian wind shape", cuf: 0.36 } },
];

/**
 * A tender without wind (SECI Peak Solar, arena.noWind): the built-in sites differ only in their
 * solar, and they are named for it (Beed keeps its name; the other two by their solar CUF).
 */
export function builtinSites(noWind = false) {
  return BUILTIN_SITES.map((s) => ({ ...s, ...(noWind && s.id !== "A" ? { name: `Typical solar, ${Math.round(s.solar.cuf * 100)}% CUF` } : {}), solar: { ...s.solar }, wind: { ...s.wind } }));
}

/** The words of the setup for a tender without wind: the questions' and scenarios' texts without the wind. */
export function noWindWords(text) {
  return String(text || "")
    .replace("Beed (PVsyst solar, measured wind), Ghatnandur wind, and a typical shape at the CUF you enter", "Beed (PVsyst solar) and a typical solar shape at two CUFs you enter")
    .replace("each site's solar and wind profile", "each site's solar profile")
    .replace("solar, wind and storage", "solar and the battery")
    .replace("solar and wind at CERC-norm prices", "solar at CERC-norm prices")
    .replace("new-generation wind turbines (4 points more CUF at ₹7.0 cr/MW) and debt at 8.5%", "solar at ₹3.8 cr/MWac and debt at 8.5%");
}

/** The setup questions as this arena shows them. */
export const questionsFor = (arena) => (arena?.noWind ? QUESTIONS.map((q) => ({ ...q, options: q.options.map((o) => ({ ...o, detail: noWindWords(o.detail) })) })) : QUESTIONS);

export const DEFAULT_BANDS = { from: 5.75, step: 0.25, count: 5 };

/** The bands, dearest first: the order a rider meets them. */
export function bandsOf(b = DEFAULT_BANDS) {
  const n = Math.max(1, Math.min(8, Math.round(b.count || 5)));
  const step = Math.max(0.05, Number(b.step) || 0.25);
  const from = Number(b.from) || 5.75;
  const out = [];
  for (let k = n - 1; k >= 0; k -= 1) {
    const lo = Math.round((from + k * step) * 100) / 100;
    out.push({ id: `b${k}`, lo, hi: Math.round((lo + step) * 100) / 100 });
  }
  return out;
}
export const bandLabel = (b) => `₹${b.lo.toFixed(2)}–${b.hi.toFixed(2)}`;

export function defaultArena() {
  return {
    version: 1,
    answers: { reader: null, hurdles: null, profiles: null, levers: null },
    hurdles: { ...MARKET_HURDLES },
    sites: BUILTIN_SITES.map((s) => ({ ...s, solar: { ...s.solar }, wind: { ...s.wind } })),
    scenarios: DEFAULT_SCENARIOS.map((s) => ({ ...s, on: true })),
    bands: { ...DEFAULT_BANDS },
    limits: { ...DEFAULT_LIMITS },
    analystDaysPerRun: 2,
    // "riders": one rider per site and scenario; "agentic": the agents a screen picks (agentic.js)
    mode: "riders",
    agentic: { picks: { site: {}, design: {}, prices: {}, finance: {} }, screen: null, calibration: null },
    race: null,
  };
}

export function mergeArena(saved) {
  const base = defaultArena();
  if (!saved || saved.version !== 1) return base;
  return {
    ...base, ...saved,
    answers: { ...base.answers, ...(saved.answers || {}) },
    hurdles: { ...base.hurdles, ...(saved.hurdles || {}) },
    bands: { ...base.bands, ...(saved.bands || {}) },
    limits: { ...base.limits, ...(saved.limits || {}) },
    agentic: { ...base.agentic, ...(saved.agentic || {}), picks: { ...base.agentic.picks, ...(saved.agentic?.picks || {}) } },
    sites: Array.isArray(saved.sites) && saved.sites.length ? saved.sites : base.sites,
    scenarios: Array.isArray(saved.scenarios) && saved.scenarios.length ? saved.scenarios : base.scenarios,
  };
}

export const hurdlesOf = (arena) => (arena.answers.hurdles === "own" ? arena.hurdles : MARKET_HURDLES);
export const financingAllowed = (arena) => arena.answers.levers === "financing";

/** What still stops the race: unanswered questions and inputs out of range. */
export function arenaIssues(arena) {
  const out = [];
  // agentic bidding asks no question about the levers: the financing is one of each agent's picks
  for (const q of QUESTIONS) if (!arena.answers[q.id] && !(arena.mode === "agentic" && q.id === "levers")) out.push(`Answer: ${q.title}`);
  const h = hurdlesOf(arena);
  if (!(h.equityIrr > 0.03 && h.equityIrr < 0.4)) out.push("The equity IRR hurdle must be between 3% and 40%");
  if (!(h.minDscr >= 1 && h.minDscr <= 3)) out.push("The DSCR hurdle must be between 1.00 and 3.00");
  const sites = arena.sites.filter((s) => s.on !== false);
  if (!sites.length) out.push("Keep at least one site");
  for (const s of sites) {
    for (const k of arena.noWind ? ["solar"] : ["solar", "wind"]) {
      const p = s[k];
      if (!(p?.cuf > 0.05 && p.cuf < 0.7)) out.push(`${s.name}: ${k} CUF between 5% and 70%`);
      if (p?.source === "library" && !p.id && !p.seedKey) out.push(`${s.name}: pick a ${k} profile`);
    }
  }
  if (!arena.scenarios.some((s) => s.on)) out.push("Keep at least one scenario");
  if (financingAllowed(arena) && arena.mode !== "agentic") {
    const L = arena.limits;
    if (!(L.debtFraction > 0.5 && L.debtFraction <= 0.9)) out.push("The debt share limit must be 50–90%");
    if (!(L.tenorYears >= 10 && L.tenorYears <= 24)) out.push("The tenor limit must be 10–24 years");
    if (!(L.interestRate >= 0.05 && L.interestRate <= 0.12)) out.push("The interest floor must be 5–12%");
  }
  return out;
}

// ---------------------------------------------------------------- a rider's bid

/** The bid a rider sizes: the tab's bid (benchmarks where empty) on this site and scenario, at the hurdle IRR. */
export function riderState(bid, terms, site, scenario, hurdles, profiles = {}, fin = null) {
  const s = fillBenchmarks(bid, terms);
  const optimise = { mode: "optimise", mw: null };
  // a tender that permits no wind (Peak Solar) races solar and storage only
  // an agent's design (agentic.js) may leave out the solar or the wind
  const windOn = terms?.permitted?.wind !== false && scenario.design !== "sb";
  const solarOn = scenario.design !== "wb";
  const src = {
    ...s.src,
    solar: { ...s.src.solar, capacity: solarOn ? optimise : { mode: "fixed", mw: 0 }, cuf: site.solar.cuf, capex: scenario.solar },
    wind: windOn ? { ...s.src.wind, capacity: optimise, cuf: Math.min(0.65, site.wind.cuf + (scenario.windCufUplift || 0)), capex: scenario.wind } : { ...s.src.wind, capacity: { mode: "fixed", mw: 0 } },
    bess: { ...s.src.bess, capacity: optimise, capex: scenario.bess },
  };
  const upload = (p, values) => (values ? { id: p.id || p.seedKey, source: "library", name: p.name, values } : null);
  return {
    ...s,
    sources: { ...s.sources, solar: solarOn, wind: windOn, bess: true, hydro: false, biomass: false, thermal: false },
    src,
    solarUpload: solarOn && site.solar.source === "library" ? upload(site.solar, profiles.solar) : null,
    windUpload: windOn && site.wind?.source === "library" ? upload(site.wind, profiles.wind) : null,
    solarMonthScale: new Array(12).fill(1),
    windMonthScale: new Array(12).fill(1),
    sites: { ...s.sites, split: false },
    fin: {
      ...s.fin,
      debtFraction: fin?.debtFraction ?? scenario.debtFraction,
      interestRate: fin?.interestRate ?? scenario.interestRate,
      tenorYears: fin?.tenorYears ?? scenario.tenorYears,
      targetEquityIrr: hurdles.equityIrr,
    },
    lp: null,
  };
}

/** The sizing request of a rider's bid, as the Size step sends it (null profiles: a typical shape). */
export function riderPayload(state, terms, prices) {
  const missing = missingInputs(state, terms);
  if (missing.length) throw new Error(`The bid cannot be sized: ${missing.slice(0, 3).join("; ")}`);
  const market = (state.market.sell && state.market.source !== "flat") || terms?.purchase?.enabled ? prices : null;
  return lpPayload(state, terms, resourceProfiles(state), market);
}

/** The sizing's result as the Size step keeps it. */
export function lpOf(result, state, payload) {
  const { hourly, log, dispatch, ...summary } = result || {};
  const used = payload?.ctx?.surplusPrice ? state.market.source : null;
  return { ...summary, market: used, flatPrice: used ? null : (payload?.ctx?.sellSurplus ? payload.fin.surplusPrice : null) };
}

// ---------------------------------------------------------------- the financial model

function modelAt(state, terms, lp, fin) {
  // the sized plant goes on the state: modelInputs prices capex that scales with it (otherCapexCr)
  const st = { ...state, lp };
  const m = modelInputs(st, terms);
  const f = { ...m.fin, ...(fin || {}) };
  const ops = opsFromLp(lp, f, m.bess, dsmFor(st));
  const annual = terms.rules.find((r) => r.id === "annual")?.target ?? 0;
  return { m, f, ops, annual };
}

/** The financial model of a sized plant at a fixed tariff: equity and project IRR, DSCR, money. */
export function financialsAt(state, terms, lp, fin, tariff) {
  const { m, f, ops, annual } = modelAt(state, terms, lp, fin);
  const r = E.runFinancialModel(null, lp.sizes, { costs: m.costs, fin: { ...f, tariff }, bess: m.bess, dfrTarget: annual, tariffLocked: true, ops, solveBy: "npv" });
  return {
    tariff, equityIrr: r.equityIrr, projectIrr: r.projectIrr, minDscr: r.minDscr, avgDscr: r.avgDscr,
    capexCr: r.capex?.total ?? null, debtCr: r.debt ?? null, equityCr: r.equity ?? null, lcoe: r.lcoe ?? null,
  };
}

const ok = (x, h) => Number.isFinite(x.equityIrr) && x.equityIrr >= h.equityIrr - 1e-7 && (!Number.isFinite(x.minDscr) || x.minDscr >= h.minDscr - 1e-7);

/**
 * The least tariff at which the plant clears both hurdles (₹/kWh, to 0.1 paisa), with the binding
 * hurdle; null when no tariff up to ₹20 does.
 */
export function requiredTariff(state, terms, lp, fin, hurdles) {
  const { m, f, ops, annual } = modelAt(state, terms, lp, fin);
  const run = (t) => {
    const r = E.runFinancialModel(null, lp.sizes, { costs: m.costs, fin: { ...f, tariff: t }, bess: m.bess, dfrTarget: annual, tariffLocked: true, ops, solveBy: "npv" });
    return { equityIrr: r.equityIrr, minDscr: r.minDscr };
  };
  // the tariff for the IRR hurdle alone (the model solves it), then up while the DSCR is short
  const free = E.runFinancialModel(null, lp.sizes, { costs: m.costs, fin: { ...f, targetEquityIrr: hurdles.equityIrr }, bess: m.bess, dfrTarget: annual, tariffLocked: false, ops, solveBy: "npv" });
  let hi = Number.isFinite(free.tariff) ? free.tariff + 0.002 : 8;
  let tries = 0;
  while (!ok(run(hi), hurdles) && tries < 60) { hi += 0.25; tries += 1; }
  if (!ok(run(hi), hurdles) || hi > 20) return null;
  let lo = Math.max(0.5, hi - 2);
  if (ok(run(lo), hurdles)) return { tariff: Math.round(lo * 1000) / 1000, binding: "none" };
  while (hi - lo > 0.0005) {
    const mid = (lo + hi) / 2;
    if (ok(run(mid), hurdles)) hi = mid; else lo = mid;
  }
  const at = run(hi);
  const binding = Number.isFinite(at.minDscr) && at.minDscr - hurdles.minDscr < 0.005 && at.equityIrr - hurdles.equityIrr > 0.0005 ? "dscr" : "irr";
  // to 0.1 paisa, up, and still clearing both hurdles
  let t = Math.ceil(hi * 1000 - 1e-9) / 1000;
  while (!ok(run(t), hurdles)) t = Math.round((t + 0.001) * 1000) / 1000;
  return { tariff: t, binding };
}

// ---------------------------------------------------------------- stretch

/** Each assumption's stretch: 0 at Base, 1 at the most favourable value allowed, negative below Base. */
export function stretchOf(values, arena) {
  const base = arena.scenarios.find((s) => s.id === "base") || DEFAULT_SCENARIOS[1];
  const best = arena.scenarios.find((s) => s.id === "aggressive") || DEFAULT_SCENARIOS[3];
  const L = arena.limits;
  // a price's favourable way is down: the Aggressive price when it is under Base, else 15% under
  // Base (new-generation wind costs more per MW than Base: its gain is the CUF)
  const cheaper = (k) => (best[k] < base[k] ? best[k] : base[k] * 0.85);
  const far = { bess: cheaper("bess"), solar: cheaper("solar"), wind: cheaper("wind"), windCufUplift: Math.max(best.windCufUplift, 0.04), debtFraction: Math.max(L.debtFraction, best.debtFraction), interestRate: Math.min(L.interestRate, best.interestRate), tenorYears: Math.max(L.tenorYears, best.tenorYears) };
  const parts = {};
  for (const f of scenarioFields(arena)) {
    const span = far[f.key] - base[f.key];
    if (Math.abs(span) < 1e-9) { parts[f.key] = values[f.key] === base[f.key] ? 0 : (f.cost ? Math.sign(base[f.key] - values[f.key]) : Math.sign(values[f.key] - base[f.key])); continue; }
    parts[f.key] = (values[f.key] - base[f.key]) / span;
  }
  const keys = Object.keys(parts);
  const positive = keys.reduce((a, k) => a + Math.max(0, parts[k]), 0) / keys.length;
  const signed = keys.reduce((a, k) => a + parts[k], 0) / keys.length;
  return { parts, index: Math.round(positive * 100), signed };
}

export function stretchWords(st) {
  if (st.index === 0) return st.signed < -0.001 ? "margin: costs above Base" : "none: Base";
  if (st.index < 20) return "low";
  if (st.index < 45) return "medium";
  return "high";
}

/** The values a plan rests on: its scenario's prices and its financing. */
export const planValues = (scenario, fin) => ({
  bess: scenario.bess, solar: scenario.solar, wind: scenario.wind, windCufUplift: scenario.windCufUplift || 0,
  debtFraction: fin?.debtFraction ?? scenario.debtFraction, interestRate: fin?.interestRate ?? scenario.interestRate, tenorYears: fin?.tenorYears ?? scenario.tenorYears,
});

// ---------------------------------------------------------------- the financing search

const LEVERS = [
  { key: "debtFraction", step: 0.01, dir: 1, limit: (L) => L.debtFraction },
  { key: "tenorYears", step: 1, dir: 1, limit: (L) => L.tenorYears },
  { key: "interestRate", step: 0.0025, dir: -1, limit: (L) => L.interestRate },
];

/**
 * The least-stretch financing that brings the plant's required tariff to `target` or below, on the
 * plant as sized: one small step at a time on the lever that buys the most tariff per point of
 * stretch, until the target is met or no lever helps. Returns { fin, tariff, steps, reached }.
 */
export function financingFor(state, terms, lp, scenario, arena, target, start = null) {
  const h = hurdlesOf(arena);
  const L = arena.limits;
  let fin = { debtFraction: scenario.debtFraction, interestRate: scenario.interestRate, tenorYears: scenario.tenorYears, ...(start || {}) };
  let cur = requiredTariff(state, terms, lp, fin, h)?.tariff ?? Infinity;
  const steps = [];
  for (let k = 0; k < 60 && cur > target + 1e-9; k += 1) {
    let best = null;
    for (const lv of LEVERS) {
      const next = Math.round((fin[lv.key] + lv.dir * lv.step) * 10000) / 10000;
      if (lv.dir > 0 ? next > lv.limit(L) + 1e-9 : next < lv.limit(L) - 1e-9) continue;
      const trial = { ...fin, [lv.key]: next };
      const t = requiredTariff(state, terms, lp, trial, h)?.tariff ?? Infinity;
      const gain = cur - t;
      const cost = Math.max(1e-6, stretchOf(planValues(scenario, trial), arena).index - stretchOf(planValues(scenario, fin), arena).index + 0.01);
      if (gain > 1e-4 && (!best || gain / cost > best.score)) best = { lv, next, t, score: gain / cost };
    }
    if (!best) break;
    fin = { ...fin, [best.lv.key]: best.next };
    steps.push({ key: best.lv.key, value: best.next, tariff: best.t });
    cur = best.t;
  }
  return { fin, tariff: cur, steps, reached: cur <= target + 1e-9 };
}

// ---------------------------------------------------------------- the race

export const riderId = (site, scenario) => `${site.id}:${scenario.id}`;

/** The riders: every site with every scenario switched on. */
export function ridersOf(arena) {
  // an agentic race carries its own riders: the agents its screen picked (agentic.js)
  if (Array.isArray(arena.riders)) return arena.riders;
  const out = [];
  for (const site of arena.sites.filter((s) => s.on !== false)) {
    for (const sc of arena.scenarios.filter((s) => s.on)) out.push({ id: riderId(site, sc), site, scenario: sc });
  }
  return out;
}

/** The most HiGHS runs a race can take: one per rider, and one per rider and band with financing. */
export function maxRuns(arena) {
  if (Array.isArray(arena.riders)) return arena.riders.length;
  const riders = ridersOf(arena).length;
  return riders + (financingAllowed(arena) ? riders * bandsOf(arena.bands).length : 0);
}

/**
 * A rider's progress through the bands, given its runs: the first (design) run, then one run per
 * band it needs new financing for. Returns { checkpoints: [{band, status, plan?}], next } where
 * next is the financing run it needs now ({band, fin}) or null, and status is "reached",
 * "out" (cannot reach), "pending" (not yet looked at) or "sizing" (its run is under way).
 *
 * plan: { lp, fin, required, quote, at (financials at the quote), stretch, changed (financing
 * changes from the scenario), runKey }.
 */
export function riderProgress(rider, race, arena, ctx) {
  const bands = bandsOf(race.bands);
  const design = race.runs[`${rider.id}|design`];
  const h = race.hurdles;
  const allow = race.levers === "financing";
  const checkpoints = bands.map((band) => ({ band, status: "pending" }));
  // the rider's solves in order, for its trace: { type: "required" | "financing", ... }
  const steps = [];
  const out = (next) => ({ checkpoints, next, design, steps });
  if (!design?.lp) return out(null);
  const state = ctx.stateOf(rider);
  // memo keys carry the engine's run id: a run submitted again is a new plant
  const designKey = `${rider.id}|design#${design.id || ""}`;
  const base = ctx.memo(`${designKey}|req`, () => requiredTariff(state, ctx.terms, design.lp, null, h));
  let current = { lp: design.lp, fin: null, required: base?.tariff ?? Infinity, binding: base?.binding, runKey: designKey };
  steps.push({ type: "required", run: `${rider.id}|design`, fin: null, tariff: base?.tariff ?? null, binding: base?.binding ?? null });
  const planFor = (band, cur) => {
    const quote = Math.max(band.lo, Math.ceil(cur.required * 100 - 1e-9) / 100);
    const at = ctx.memo(`${cur.runKey}|at|${quote}`, () => financialsAt(state, ctx.terms, cur.lp, cur.fin, quote));
    const values = planValues(rider.scenario, cur.fin);
    const changed = cur.fin ? SCENARIO_FIELDS.filter((f) => f.fin && Math.abs(values[f.key] - rider.scenario[f.key]) > 1e-9).map((f) => ({ key: f.key, label: f.label, from: rider.scenario[f.key], to: values[f.key] })) : [];
    return { ...cur, quote, at, stretch: stretchOf(values, { ...arena, scenarios: race.scenarios, limits: race.limits }), changed };
  };
  for (let i = 0; i < bands.length; i += 1) {
    const band = bands[i];
    if (current.required <= band.hi + 1e-9) { checkpoints[i] = { band, status: "reached", plan: planFor(band, current) }; continue; }
    if (!allow) { checkpoints[i] = { band, status: "out", closest: current.required }; continue; }
    const key = `${rider.id}|${band.id}`;
    const run = race.runs[key];
    if (!run) {
      // the financing that would get the plant as sized into the band
      const f = ctx.memo(`${current.runKey}|fin|${band.hi}`, () => financingFor(state, ctx.terms, current.lp, rider.scenario, { ...arena, scenarios: race.scenarios, limits: race.limits }, band.hi, current.fin));
      steps.push({ type: "financing", band, target: band.hi, fin: f.fin, tariff: f.tariff, reached: f.reached, tries: f.steps.length });
      if (!f.reached) {
        for (let j = i; j < bands.length; j += 1) checkpoints[j] = { band: bands[j], status: "out", closest: f.tariff, fullRoom: f.fin };
        return out(null);
      }
      checkpoints[i] = { band, status: "sizing" };
      return out({ key, band, fin: f.fin, expected: f.tariff });
    }
    steps.push({ type: "financing", band, target: band.hi, fin: run.fin, tariff: run.expected ?? null, reached: true });
    if (!run.lp) {
      if (run.status === "failed") {
        for (let j = i; j < bands.length; j += 1) checkpoints[j] = { band: bands[j], status: "out", closest: current.required, error: run.error };
      } else checkpoints[i] = { band, status: "sizing" };
      return out(null);
    }
    const runKey = `${key}#${run.id || ""}`;
    const req = ctx.memo(`${runKey}|req`, () => requiredTariff(state, ctx.terms, run.lp, run.fin, h));
    const next = { lp: run.lp, fin: run.fin, required: req?.tariff ?? Infinity, binding: req?.binding, runKey };
    steps.push({ type: "required", run: key, fin: run.fin, tariff: req?.tariff ?? null, binding: req?.binding ?? null });
    if (next.required <= band.hi + 1e-9) { current = next; checkpoints[i] = { band, status: "reached", plan: planFor(band, current) }; continue; }
    // re-sized on the new financing the plant needs more than the band allows: out here
    for (let j = i; j < bands.length; j += 1) checkpoints[j] = { band: bands[j], status: "out", closest: next.required, resized: true };
    return out(null);
  }
  return out(null);
}

// ---------------------------------------------------------------- the trace over a rider

const f2 = (x, d = 2) => (Number.isFinite(Number(x)) ? Number(x).toFixed(d) : "None");
const finArgs = (fin) => (fin ? `debt=${f2(fin.debtFraction)}, rate=${f2(fin.interestRate, 4)}, tenor=${fin.tenorYears}` : "");

/**
 * A rider's solves as lines of code, for the callout over its bike: each HiGHS sizing on the
 * engine (rtc_lp.solve, with the sizing's own key lines as they come), each required tariff and
 * each financing search (the financial model), and what each returned. Every number is the
 * solve's own. Lines: { kind: "call" | "log" | "ret" | "out" | "wait", text }.
 */
export function riderTrace(rider, prog, race, nowMs = Date.now()) {
  const lines = [];
  const mw = race.bid?.bid?.baseMw;
  const sizing = (key, fin) => {
    const run = race.runs[key];
    lines.push({ kind: "call", text: `lp = rtc_lp.solve(site="${rider.site.id}", scenario="${rider.scenario.id}", mw=${mw ?? "None"}, equity_irr=${f2(race.hurdles.equityIrr)}${fin ? `, ${finArgs(fin)}` : ""})  # engine, HiGHS` });
    if (!run) return false;
    if (run.status === "queued") { lines.push({ kind: "wait", text: "# queued: waiting for a free HiGHS slot" }); return false; }
    for (const msg of run.keylog || []) lines.push({ kind: "log", text: msg });
    if (run.status === "running") {
      const since = run.startedAt ? Math.max(0, Math.round((nowMs - Date.parse(run.startedAt)) / 1000)) : null;
      lines.push({ kind: "wait", text: `# solving${run.progress?.iteration ? `: Dinkelbach iteration ${run.progress.iteration}` : ""}${since !== null ? ` (${since} s)` : ""}` });
      return false;
    }
    if (!run.lp) { lines.push({ kind: "out", text: `raise ${run.status === "failed" ? "LpError" : "Cancelled"}(${JSON.stringify(run.error || run.status)})` }); return false; }
    const z = run.lp.sizes || {};
    lines.push({ kind: "ret", text: `# -> solar ${Math.round(z.solarMw || 0)} MW, ${(z.windMw || 0) > 0.5 ? `wind ${Math.round(z.windMw)} MW, ` : ""}storage ${Math.round(z.bessMw || 0)} MW / ${Math.round(z.bessMwh || 0)} MWh, screening ₹${f2(run.lp.tariff)}${run.lp.seconds ? ` in ${Math.round(run.lp.seconds)} s` : ""}` });
    return true;
  };
  if (!sizing(`${rider.id}|design`, null)) return lines;
  for (const st of prog?.steps || []) {
    if (st.type === "required") {
      lines.push({ kind: "call", text: `t = requiredTariff(lp, equity_irr>=${f2(race.hurdles.equityIrr)}, min_dscr>=${f2(race.hurdles.minDscr)})  # financial model` });
      lines.push({ kind: "ret", text: `# -> ₹${f2(st.tariff, 3)}/kWh${st.binding === "dscr" ? " (the DSCR binds)" : st.binding === "irr" ? " (the IRR binds)" : ""}` });
    } else {
      lines.push({ kind: "call", text: `fin = financingFor(lp, target=${f2(st.target)}, debt<=${f2(race.limits.debtFraction)}, tenor<=${race.limits.tenorYears}, rate>=${f2(race.limits.interestRate, 4)})` });
      lines.push({ kind: st.reached ? "ret" : "out", text: `# -> ${finArgs(st.fin)}: ₹${f2(st.tariff, 3)}${st.reached ? "" : ` > ${f2(st.target)}: out`}` });
      if (st.reached && !sizing(`${rider.id}|${st.band.id}`, st.fin)) return lines;
    }
  }
  const out = prog?.checkpoints?.find((c) => c.status === "out");
  if (out) lines.push({ kind: "out", text: `# out at ${bandLabel(out.band)}: needs ₹${f2(out.closest)}` });
  else if (prog?.checkpoints?.length && prog.checkpoints.every((c) => c.status === "reached")) lines.push({ kind: "ret", text: "# every band reached: over the finish" });
  return lines;
}

// ---------------------------------------------------------------- the engine's pace

/** One FDRE-X sizing's share of a core: 12 together on 4 vCPU took 385–480 s (about 32–40 s a plant). */
export const SECONDS_PER_SOLVE = 120;
/** What the engine says of itself (GET /api/rtc/arena/info); this when it cannot say. */
export const ENGINE_FALLBACK = { parallel: 2, cpus: 2 };

/** How long one sizing takes while `active` solve together on the engine's cores. */
export function solveSeconds(active, engine = ENGINE_FALLBACK) {
  return SECONDS_PER_SOLVE * Math.max(1, active / Math.max(1, engine.cpus || 1));
}

/** A race's time: `rounds` sizings per rider (1 design only; up to 1 + bands with financing). */
export function raceSeconds(riders, rounds, engine = ENGINE_FALLBACK) {
  if (riders <= 0) return 0;
  const together = Math.max(1, Math.min(engine.parallel || 1, riders));
  return rounds * Math.ceil(riders / together) * solveSeconds(together, engine);
}

/** The time left for the runs solving and waiting: the slowest running one, then the waiting in rounds. */
export function raceEta(runs, nowMs, engine = ENGINE_FALLBACK) {
  const list = Object.values(runs || {});
  const running = list.filter((r) => r.status === "running");
  const queued = list.filter((r) => r.status === "queued").length;
  if (!running.length && !queued) return 0;
  const done = list.filter((r) => r.status === "done" && r.startedAt && r.finishedAt).map((r) => (Date.parse(r.finishedAt) - Date.parse(r.startedAt)) / 1000).filter((x) => x > 0);
  const together = Math.max(1, Math.min(engine.parallel || 1, running.length + queued));
  const per = done.length ? done.reduce((a, b) => a + b, 0) / done.length : solveSeconds(together, engine);
  const left = running.reduce((m, r) => Math.max(m, per - (r.startedAt ? (nowMs - Date.parse(r.startedAt)) / 1000 : 0)), 0);
  return Math.max(0, left) + Math.ceil(queued / Math.max(1, engine.parallel || 1)) * per;
}

/**
 * Where a rider is on the track (0 start, 1 finish) and what it is doing. While HiGHS sizes the
 * plant the bike climbs with the time solving against `expectedS` (the Dinkelbach iterations come
 * late in a solve, so they alone would leave it standing), never past the top of the climb.
 */
export function riderPosition(prog, run, nowMs = Date.now(), expectedS = SECONDS_PER_SOLVE) {
  const n = prog.checkpoints.length;
  const climb = 0.32; // the HiGHS sizing: the climb before the first band
  if (!prog.design?.lp) {
    const st = run?.status;
    if (!st || st === "queued") return { x: 0.01, doing: "At the start line, waiting for a solver", phase: "waiting" };
    if (st === "failed" || st === "lost" || st === "missing") return { x: 0.02, doing: run.error || "The sizing failed", phase: "failed" };
    const it = Number(run.progress?.iteration) || 0;
    const secs = run.startedAt ? Math.max(0, (nowMs - Date.parse(run.startedAt)) / 1000) : 0;
    const byTime = Math.min(0.95, 1 - Math.exp((-1.6 * secs) / Math.max(1, expectedS)));
    const byIteration = 1 - Math.exp(-Math.max(0, it - 1) / 5); // iterations finished, not the one begun
    const what = [`${Math.round(secs)} s`, it ? `iteration ${it}` : "building the model", run.progress?.tariff ? `₹${Number(run.progress.tariff).toFixed(2)} so far` : null].filter(Boolean).join(", ");
    return { x: 0.03 + (climb - 0.05) * Math.max(byTime, byIteration), doing: `Sizing with HiGHS: ${what}`, phase: "climb" };
  }
  const reached = prog.checkpoints.filter((c) => c.status === "reached").length;
  const sizing = prog.checkpoints.find((c) => c.status === "sizing");
  const out = prog.checkpoints.find((c) => c.status === "out");
  const at = (k) => climb + ((1 - climb) * k) / n;
  if (sizing) return { x: at(reached) + 0.4 * ((1 - climb) / n), doing: `Re-sizing with new financing for ${bandLabel(sizing.band)}`, phase: "refuel" };
  if (out) return { x: at(reached), doing: reached ? `Out at ${bandLabel(out.band)}: needs ₹${Number(out.closest).toFixed(2)}` : `Needs ₹${Number(out.closest).toFixed(2)}: above every band`, phase: "out", done: true };
  if (reached === n) {
    const need = prog.checkpoints[n - 1].plan?.required;
    return { x: 1, doing: `Reached every band${Number.isFinite(need) ? `: needs ₹${need.toFixed(2)}` : ""}`, phase: "finish", done: true };
  }
  return { x: at(reached), doing: "Checking the bands", phase: "check" };
}

/** Per band: the plans that reach it (best first) and the closest miss. */
export function standings(progress, riders) {
  const bands = progress[riders[0]?.id]?.checkpoints.map((c) => c.band) || [];
  return bands.map((band, i) => {
    const plans = [];
    let closest = null;
    for (const r of riders) {
      const c = progress[r.id]?.checkpoints[i];
      if (c?.status === "reached") plans.push({ rider: r, plan: c.plan });
      else if (c?.status === "out" && (!closest || c.closest < closest.tariff)) closest = { rider: r, tariff: c.closest, fullRoom: c.fullRoom };
    }
    plans.sort((a, b) => a.plan.stretch.index - b.plan.stretch.index || a.plan.stretch.signed - b.plan.stretch.signed || a.plan.required - b.plan.required);
    return { band, plans, closest };
  });
}

// ---------------------------------------------------------------- words

const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const rs = (x) => `₹${Number(x).toFixed(2)}`;
const finWord = (c) => (c.key === "debtFraction" ? `debt ${pct(c.to, 0)} (was ${pct(c.from, 0)})` : c.key === "tenorYears" ? `a ${c.to}-year loan (was ${c.from})` : `interest ${pct(c.to, 2)} (was ${pct(c.from, 2)})`);

/** One plan in words, from its numbers. */
export function planWords(rider, plan, hurdles) {
  const s = plan.lp.sizes || {};
  const plant = `${Math.round(s.solarMw || 0)} MW solar${s.windMw > 0.5 ? `, ${Math.round(s.windMw)} MW wind` : ""} and ${Math.round(s.bessMwh || 0)} MWh of storage`;
  const how = plan.changed.length ? `with ${plan.changed.map(finWord).join(", ")}, re-sized by HiGHS on that financing` : `on the ${rider.scenario.name} scenario as it is`;
  const need = `It needs ${rs(plan.required)}/kWh for ${pct(hurdles.equityIrr, 0)} equity IRR with the lowest DSCR at ${hurdles.minDscr.toFixed(2)} or more${plan.binding === "dscr" ? " (the DSCR is what sets it)" : ""}`;
  const quote = `quoted at ${rs(plan.quote)} it earns ${pct(plan.at.equityIrr)} equity IRR, lowest DSCR ${Number(plan.at.minDscr).toFixed(2)}`;
  return `${rider.site.name} · ${rider.scenario.name}: ${plant}, ${how}. ${need}; ${quote}. Stretch ${plan.stretch.index}/100 (${stretchWords(plan.stretch)}).`;
}

/** A band in words: who reaches it, the most feasible plan, or how far the closest rider is. */
export function bandWords(row, hurdles, allowFinancing) {
  const label = bandLabel(row.band);
  if (!row.plans.length) {
    if (!row.closest) return `${label}: not yet raced.`;
    return `${label}: no rider reaches it. The closest is ${row.closest.rider.site.name} · ${row.closest.rider.scenario.name} at ${rs(row.closest.tariff)}${allowFinancing ? " with the financing at the limits you set" : " on its scenario's financing (the agents could not change it)"}.`;
  }
  const best = row.plans[0];
  const sites = [...new Set(row.plans.map((p) => p.rider.site.name))];
  return `${label}: ${row.plans.length} plan${row.plans.length === 1 ? "" : "s"} at ${sites.length} site${sites.length === 1 ? "" : "s"}. Most feasible: ${planWords(best.rider, best.plan, hurdles)}`;
}

/** The manual effort the race stands for (an estimate the user can change). */
export function analystEquivalent(runs, daysPerRun) {
  const days = runs * daysPerRun;
  return { days, months: days / 21 };
}

/**
 * What the runs stand for, in words: first what a spreadsheet cannot do (each run is an
 * optimisation), then the hand effort as a secondary estimate with its basis stated.
 */
export function effortWords(runs, daysPerRun) {
  const e = analystEquivalent(runs, daysPerRun);
  const months = e.months < 1 ? "under a month" : `about ${e.months.toFixed(1)} months`;
  return {
    title: "What a spreadsheet can't do",
    headline: `${runs} optimised plant${runs === 1 ? "" : "s"}`,
    detail: `Each plant is sized by HiGHS hour by hour over the year against this tender's rules, then run through the 25-year financial model. A spreadsheet can only check a plant someone has guessed; trying plants by hand at ${daysPerRun} analyst-day${daysPerRun === 1 ? "" : "s"} each comes to ${months} (${Math.round(e.days)} working days).`,
    ...e,
  };
}
