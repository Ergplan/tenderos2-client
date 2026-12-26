// Agentic bidding on the FDRE-X Arena: instead of one rider per site and scenario, every
// combination of a site, a design, a set of prices and a set of financing terms is an agent (one
// bid to try). There are more of them than the optimiser should size (3 × 3 × 4 × 4 = 144 on the
// defaults), so they are screened first with the instant What-if model (../../whatif/model.js: a
// rule-based dispatch of every year and the full financial model), and the AGENTS with the best
// chance of reaching the target tariff go to HiGHS as the race's riders.
//
// The screen is an estimate, and it says so: the chance is the probability that the tariff HiGHS
// and the Financial model will find is at or under the target, given the instant model's tariff
// and how far the two have differed (calibration: bias and spread, ₹/kWh). When a race has run,
// that difference is measured on its own agents and replaces the default. Only the race decides
// what an agent reaches: every tariff, IRR and DSCR in the results is HiGHS's and the model's.
//
// Plain JavaScript: used in the browser (screen.worker.js, ArenaStep.jsx) and in Node
// (tools/check_fdrex_agentic.mjs).
import { runWhatIf } from "../../whatif/model.js";
import { surfaceAxes, surfaceSeed } from "../surface.js";
import { bandsOf, hurdlesOf, riderState } from "./arenaModel.js";

/** How many agents go to the optimiser. */
export const AGENTS = 15;
/** The designs a site can take: which sources the plant may have (HiGHS sizes those it has). */
export const DESIGNS = [
  { id: "swb", name: "Solar + wind + battery", short: "S+W+B", solar: true, wind: true },
  { id: "wb", name: "Wind + battery", short: "W+B", solar: false, wind: true },
  { id: "sb", name: "Solar + battery", short: "S+B", solar: true, wind: false },
];
/** The four groups of choices, as the Arena shows them. */
export const GALAXIES = [
  { id: "site", name: "Site", color: "#3dd68c", what: "Where the plant stands: its solar and wind profile and CUF." },
  { id: "design", name: "Design", color: "#5b8def", what: "Which sources the plant has. The optimiser sizes each." },
  { id: "prices", name: "Prices", color: "#f2994a", what: "What the battery, the solar and the wind cost." },
  { id: "finance", name: "Finance", color: "#c9a43a", what: "Debt share, interest rate and loan tenor." },
];

/**
 * How the instant model's tariff has differed from HiGHS's on the same agent, ₹/kWh: HiGHS's less
 * the instant model's (bias) and the spread of that difference (sigma). The default is measured on
 * seven agents with wind on the FDRE-X benchmark bid (tools/calibrate_agentic.mjs; the figures and
 * the day are in docs/FDREX.md). A plant of solar and battery alone is outside it: the instant
 * model's grid is coarse for it and came out ₹1.2 above HiGHS, far over any target either way.
 */
export const DEFAULT_CALIBRATION = { bias: 0.3, sigma: 0.13, n: 7, source: "default" };

export const defaultAgentic = () => ({ picks: { site: {}, design: {}, prices: {}, finance: {} }, screen: null, calibration: null });

const on = (picks, group, id) => picks?.[group]?.[id] !== false;

/** The choices in each group that are switched on. */
export function galaxyChoices(arena) {
  const picks = arena.agentic?.picks;
  const scen = arena.scenarios.filter((s) => s.on !== false);
  return {
    site: arena.sites.filter((s) => s.on !== false).map((s) => ({ id: s.id, name: s.name, detail: `solar ${Math.round(s.solar.cuf * 1000) / 10}%, wind ${Math.round(s.wind.cuf * 1000) / 10}% CUF`, on: on(picks, "site", s.id), site: s })),
    design: DESIGNS.map((d) => ({ ...d, detail: "sized by the optimiser", on: on(picks, "design", d.id) })),
    prices: scen.map((s) => ({ id: s.id, name: s.name, detail: `battery ₹${s.bess} cr/MWh, solar ₹${s.solar}, wind ₹${s.wind} cr/MW${s.windCufUplift ? `, wind CUF +${Math.round(s.windCufUplift * 100)} points` : ""}`, on: on(picks, "prices", s.id), scenario: s })),
    finance: scen.map((s) => ({ id: s.id, name: s.name, detail: `${Math.round(s.debtFraction * 100)}% debt, ${Math.round(s.interestRate * 10000) / 100}%, ${s.tenorYears} years`, on: on(picks, "finance", s.id), scenario: s })),
  };
}

/** One agent as a rider of the race: a site, and a scenario made of a design, prices and financing. */
export function agentOf(site, design, prices, finance) {
  const same = prices.id === finance.id;
  return {
    id: `${site.id}:${design.id}:${prices.id}:${finance.id}`,
    site,
    scenario: {
      id: `${design.id}:${prices.id}:${finance.id}`,
      name: `${design.short} · ${same ? prices.name : `${prices.name} prices, ${finance.name} finance`}`,
      color: prices.color,
      basis: `${design.name}. Prices: ${prices.name} (${prices.basis}) Financing: ${finance.name}, ${Math.round(finance.debtFraction * 100)}% debt at ${Math.round(finance.interestRate * 10000) / 100}% over ${finance.tenorYears} years.`,
      bess: prices.bess, solar: prices.solar, wind: prices.wind, windCufUplift: prices.windCufUplift || 0,
      debtFraction: finance.debtFraction, interestRate: finance.interestRate, tenorYears: finance.tenorYears,
      design: design.id, designName: design.name, pricesId: prices.id, pricesName: prices.name, financeId: finance.id, financeName: finance.name,
    },
  };
}

/** Every agent the choices make: one of each group. */
export function agentPool(arena) {
  const g = galaxyChoices(arena);
  const out = [];
  for (const s of g.site.filter((x) => x.on)) for (const d of g.design.filter((x) => x.on)) for (const p of g.prices.filter((x) => x.on)) for (const f of g.finance.filter((x) => x.on)) out.push(agentOf(s.site, d, p.scenario, f.scenario));
  return out;
}

/** The target tariff: the bottom of the cheapest band of the race, ₹/kWh. */
export const targetOf = (arena) => Math.min(...bandsOf(arena.bands).map((b) => b.lo));

/** What stops a screen: a group with nothing switched on. */
export function agenticIssues(arena) {
  const g = galaxyChoices(arena);
  return GALAXIES.filter((x) => !g[x.id].some((c) => c.on)).map((x) => `Keep at least one choice under ${x.name}`);
}

// ---------------------------------------------------------------- the chance

/** The standard normal distribution function. */
export function phi(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

export const calibrationOf = (arena) => arena.agentic?.calibration || DEFAULT_CALIBRATION;

/** The chance that HiGHS finds this agent at or under the target, from the instant model's tariff. */
export function chanceOf(estimate, target, cal = DEFAULT_CALIBRATION) {
  if (!Number.isFinite(estimate)) return 0;
  return phi((target - (estimate + cal.bias)) / Math.max(0.02, cal.sigma));
}

/**
 * The calibration a finished race gives: for each agent with both tariffs, HiGHS's less the
 * instant model's; their mean and spread. Fewer than four pairs leave the spread at the default's
 * (a spread from two or three numbers says little), and none leaves the calibration as it was.
 */
export function calibrationFrom(pairs, previous = DEFAULT_CALIBRATION) {
  const d = pairs.filter((p) => Number.isFinite(p.estimate) && Number.isFinite(p.actual)).map((p) => p.actual - p.estimate);
  if (!d.length) return previous;
  const mean = d.reduce((a, x) => a + x, 0) / d.length;
  const sd = d.length > 1 ? Math.sqrt(d.reduce((a, x) => a + (x - mean) ** 2, 0) / (d.length - 1)) : 0;
  return { bias: Math.round(mean * 1000) / 1000, sigma: d.length >= 4 ? Math.max(0.05, Math.round(sd * 1000) / 1000) : DEFAULT_CALIBRATION.sigma, n: d.length, source: "race" };
}

// ---------------------------------------------------------------- the screen

const KEEP = 4; // the plants of a site and design carried from the first pass to every price and financing

/** The groups a screen works through: every site with every design. */
export function screenGroups(arena) {
  const g = galaxyChoices(arena);
  const out = [];
  for (const s of g.site.filter((x) => x.on)) for (const d of g.design.filter((x) => x.on)) out.push({ site: s.site, design: d });
  return out;
}

/** How many instant runs a screen takes (for the progress and the time it says). */
export function screenRuns(arena, bid) {
  const g = galaxyChoices(arena);
  const combos = g.prices.filter((x) => x.on).length * g.finance.filter((x) => x.on).length;
  const mw = bid?.bid?.baseMw || 100;
  let runs = 0;
  for (const { design } of screenGroups(arena)) {
    const axes = surfaceAxes({ bid: { baseMw: mw }, sources: { solar: design.solar, wind: design.wind, bess: true }, src: {} });
    runs += axes.solarGrid.length * axes.windGrid.length * axes.bessOptions.length + combos * KEEP;
  }
  return runs;
}

/**
 * One site and design, screened: first every plant of the grid on the reference prices and
 * financing (the instant model at each), keeping the KEEP cheapest that meet the tender; then
 * those plants on every set of prices and financing. The instant tariff is the one the hurdle
 * equity IRR needs; it does not test the lenders' DSCR (its DSCR is not the Financial model's, and
 * a correction from it was tried and overshot), which is one reason HiGHS comes out above it: the
 * calibration carries that. Returns one row per agent: its instant tariff and the plant it was
 * found at. onRun is called after each instant run.
 */
export function screenGroup({ bid, terms, prices, arena, site, design, profiles = {}, onRun = () => {} }) {
  const h = hurdlesOf(arena);
  const g = galaxyChoices(arena);
  const priceSets = g.prices.filter((x) => x.on).map((x) => x.scenario);
  const finSets = g.finance.filter((x) => x.on).map((x) => x.scenario);
  const ref = arena.scenarios.find((s) => s.id === "base") || priceSets[0];
  const stateOf = (p, f) => riderState(bid, terms, site, agentOf(site, design, p, f).scenario, h, profiles);
  const refState = stateOf(ref, ref);
  const axes = surfaceAxes(refState);
  const refSeed = surfaceSeed(refState, prices);
  // every plant of the grid, each storage size on its own, on the reference terms
  const cells = [];
  for (const solarMw of axes.solarGrid) {
    for (const windMw of axes.windGrid) {
      for (const bessMw of axes.bessOptions) {
        const r = runWhatIf({ ...refSeed, solarMwac: solarMw, windMw, bessMw, bessHours: axes.bessHours }, { prices });
        onRun();
        const z = r.finance.tariffNeeded;
        if (Number.isFinite(z) && z < 20 && r.verdict !== "fail") cells.push({ z, sizes: { solarMw, windMw, bessMw, bessMwh: bessMw * axes.bessHours } });
      }
    }
  }
  cells.sort((x, y) => x.z - y.z);
  const kept = cells.slice(0, KEEP);
  const rows = [];
  for (const p of priceSets) {
    for (const f of finSets) {
      const agent = agentOf(site, design, p, f);
      const seed = surfaceSeed(stateOf(p, f), prices);
      let best = null;
      for (const c of kept) {
        const r = runWhatIf({ ...seed, solarMwac: c.sizes.solarMw, windMw: c.sizes.windMw, bessMw: c.sizes.bessMw, bessHours: axes.bessHours }, { prices });
        onRun();
        const z = r.finance.tariffNeeded;
        if (Number.isFinite(z) && r.verdict !== "fail" && (!best || z < best.estimate)) best = { estimate: z, sizes: c.sizes };
      }
      // a plant short on the reference terms is short on every other: the group has no plant that meets the tender
      for (let k = kept.length; k < KEEP; k += 1) onRun();
      rows.push({ id: agent.id, site: site.id, design: design.id, prices: p.id, finance: f.id, estimate: best ? Math.round(best.estimate * 1000) / 1000 : null, sizes: best?.sizes || null });
    }
  }
  return rows;
}

/**
 * The screen's rows ranked: the chance of each at the target, the best first (a tie goes to the
 * lower instant tariff), and the first AGENTS marked as picked.
 */
export function rankAgents(rows, target, cal = DEFAULT_CALIBRATION, n = AGENTS) {
  const scored = rows.map((r) => ({ ...r, chance: r.estimate === null ? 0 : chanceOf(r.estimate, target, cal), expected: r.estimate === null ? null : Math.round((r.estimate + cal.bias) * 1000) / 1000 }));
  scored.sort((a, b) => b.chance - a.chance || (a.estimate ?? Infinity) - (b.estimate ?? Infinity) || a.id.localeCompare(b.id));
  return scored.map((r, i) => ({ ...r, rank: i + 1, picked: i < n && r.estimate !== null }));
}

/** The riders of a screen: its picked agents, as the race takes them. */
export function pickedRiders(arena) {
  const screen = arena.agentic?.screen;
  if (!screen?.rows) return [];
  const byId = Object.fromEntries(agentPool(arena).map((a) => [a.id, a]));
  return screen.rows.filter((r) => r.picked && byId[r.id]).map((r) => ({ ...byId[r.id], screen: { estimate: r.estimate, expected: r.expected, chance: r.chance, rank: r.rank } }));
}

/** What a screen was made on: a change to any of these makes it stale. */
export function screenKey(arena, bid) {
  const g = galaxyChoices(arena);
  const pick = (k) => g[k].filter((x) => x.on).map((x) => x.id);
  return JSON.stringify({
    target: targetOf(arena), hurdles: hurdlesOf(arena), picks: GALAXIES.map((x) => pick(x.id)),
    sites: arena.sites.map((s) => [s.id, s.solar, s.wind]), scenarios: arena.scenarios.map((s) => [s.id, s.bess, s.solar, s.wind, s.windCufUplift, s.debtFraction, s.interestRate, s.tenorYears]),
    bid: bid ? [bid.bid, bid.src, bid.fin, bid.costs, bid.losses, bid.market, bid.fdrex] : null,
  });
}

/** The chance in words. */
export const chanceWords = (p) => (p >= 0.995 ? "over 99%" : p < 0.005 ? "under 1%" : `${Math.round(p * 100)}%`);
