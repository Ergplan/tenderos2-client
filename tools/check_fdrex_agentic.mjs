// Checks for agentic bidding on the FDRE-X Arena (web/src/fdrex/arena/agentic.js), without HiGHS:
// the pool of agents the four groups make, an agent's bid (its design leaves out a source, its
// prices and financing come from different scenarios), the chance and its calibration, the screen
// of one site with the instant model (ordered as the prices and financing say it must be), the
// ranking and the fifteen picked, the riders a race takes, the screen going stale, and that the
// race's own model treats the agents as riders. The screen of one site takes about half a minute.
// Run from the repository root:  node tools/check_fdrex_agentic.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "../web/src/fdrex/arena/arenaModel.js";
import * as G from "../web/src/fdrex/arena/agentic.js";
import { defaultFdrexBidState } from "../web/src/fdrex/bidState.js";
import { fdrexTerms } from "../web/src/fdrex/bidTerms.js";

const prices = JSON.parse(readFileSync(new URL("../web/public/market/iex_hourly_prices.json", import.meta.url), "utf8"));
let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`ok - ${name}`); };
const bid = { ...defaultFdrexBidState(), fdrex: { ...defaultFdrexBidState().fdrex, ppaDate: "2027-04-01" } };
const terms = fdrexTerms(bid.fdrex, prices);
const answered = { ...A.defaultArena(), answers: { reader: "cfo", hurdles: "market", profiles: "builtin", levers: null }, mode: "agentic" };
const scen = Object.fromEntries(A.DEFAULT_SCENARIOS.map((s) => [s.id, s]));

ok("the pool is one of each group: 3 sites × 3 designs × 4 prices × 4 financing", () => {
  const pool = G.agentPool(answered);
  assert.equal(pool.length, 144);
  assert.equal(new Set(pool.map((a) => a.id)).size, 144, "every agent has its own id");
  const off = { ...answered, agentic: { ...answered.agentic, picks: { ...answered.agentic.picks, design: { sb: false }, finance: { conservative: false } } } };
  assert.equal(G.agentPool(off).length, 3 * 2 * 4 * 3);
  assert.ok(!G.agentPool(off).some((a) => a.scenario.design === "sb" || a.scenario.financeId === "conservative"));
  assert.deepEqual(G.agenticIssues(off), []);
  const none = { ...answered, agentic: { ...answered.agentic, picks: { ...answered.agentic.picks, prices: { conservative: false, base: false, market: false, aggressive: false } } } };
  assert.equal(G.agentPool(none).length, 0);
  assert.match(G.agenticIssues(none)[0], /Prices/);
});

ok("an agent takes its prices from one scenario and its financing from another", () => {
  const a = G.agentOf(A.BUILTIN_SITES[2], G.DESIGNS[0], scen.market, scen.aggressive);
  assert.equal(a.id, "C:swb:market:aggressive");
  assert.equal(a.scenario.wind, 7.0); assert.equal(a.scenario.windCufUplift, 0.04);
  assert.equal(a.scenario.debtFraction, 0.8); assert.equal(a.scenario.interestRate, 0.0825); assert.equal(a.scenario.tenorYears, 20);
  assert.match(a.scenario.name, /Market prices, Aggressive finance/);
  assert.match(G.agentOf(A.BUILTIN_SITES[0], G.DESIGNS[1], scen.base, scen.base).scenario.name, /^W\+B · Base$/);
});

ok("an agent's design leaves out a source; the others are left to the optimiser", () => {
  const st = (d) => A.riderState(bid, terms, A.BUILTIN_SITES[2], G.agentOf(A.BUILTIN_SITES[2], G.DESIGNS.find((x) => x.id === d), scen.base, scen.base).scenario, A.MARKET_HURDLES);
  const all = st("swb"), wind = st("wb"), solar = st("sb");
  assert.ok(all.sources.solar && all.sources.wind && all.sources.bess);
  assert.equal(all.src.solar.capacity.mode, "optimise"); assert.equal(all.src.wind.capacity.mode, "optimise");
  assert.equal(wind.sources.solar, false); assert.deepEqual(wind.src.solar.capacity, { mode: "fixed", mw: 0 }); assert.equal(wind.src.wind.capacity.mode, "optimise");
  assert.equal(solar.sources.wind, false); assert.deepEqual(solar.src.wind.capacity, { mode: "fixed", mw: 0 }); assert.equal(solar.src.solar.capacity.mode, "optimise");
  // the sizing request of each is one the engine takes
  for (const s of [all, wind, solar]) assert.ok(A.riderPayload(s, terms, prices));
  // a rider of the other mode is as it was
  const plain = A.riderState(bid, terms, A.BUILTIN_SITES[2], scen.base, A.MARKET_HURDLES);
  assert.ok(plain.sources.solar && plain.sources.wind);
});

ok("the chance: a half at the expected tariff, rising as the instant tariff falls", () => {
  const cal = { bias: 0.3, sigma: 0.2 };
  assert.ok(Math.abs(G.phi(0) - 0.5) < 1e-6); assert.ok(Math.abs(G.phi(1.96) - 0.975) < 1e-3); assert.ok(Math.abs(G.phi(-1.96) - 0.025) < 1e-3);
  assert.ok(Math.abs(G.chanceOf(5.45, 5.75, cal) - 0.5) < 1e-6, "instant 5.45 + 0.30 is the target");
  assert.ok(G.chanceOf(5.0, 5.75, cal) > 0.98); assert.ok(G.chanceOf(6.0, 5.75, cal) < 0.01);
  assert.ok(G.chanceOf(5.3, 5.75, cal) > G.chanceOf(5.4, 5.75, cal));
  assert.equal(G.chanceOf(null, 5.75, cal), 0); assert.equal(G.chanceOf(NaN, 5.75, cal), 0);
  assert.equal(G.chanceWords(0.999), "over 99%"); assert.equal(G.chanceWords(0.001), "under 1%"); assert.equal(G.chanceWords(0.426), "43%");
});

ok("a race's own agents recalibrate the screen", () => {
  const cal = G.calibrationFrom([{ estimate: 5, actual: 5.2 }, { estimate: 5.5, actual: 5.9 }, { estimate: 6, actual: 6.3 }, { estimate: 6.2, actual: 6.5 }, { estimate: 4, actual: null }]);
  assert.equal(cal.n, 4); assert.equal(cal.source, "race"); assert.ok(Math.abs(cal.bias - 0.3) < 1e-9); assert.ok(cal.sigma > 0.05 && cal.sigma < 0.12);
  const few = G.calibrationFrom([{ estimate: 5, actual: 5.4 }, { estimate: 6, actual: 6.2 }]);
  assert.ok(Math.abs(few.bias - 0.3) < 1e-9); assert.equal(few.sigma, G.DEFAULT_CALIBRATION.sigma, "two pairs do not set a spread");
  assert.equal(G.calibrationFrom([], { bias: 1, sigma: 2 }).bias, 1, "no pair leaves it as it was");
  assert.deepEqual(G.calibrationOf(answered), G.DEFAULT_CALIBRATION);
  assert.equal(G.calibrationOf({ ...answered, agentic: { ...answered.agentic, calibration: cal } }), cal);
});

ok("the target is the bottom of the cheapest band", () => {
  assert.equal(G.targetOf(answered), 5.75);
  assert.equal(G.targetOf({ ...answered, bands: { from: 5.5, step: 0.2, count: 3 } }), 5.5);
});

// ---- one site screened with the instant model (the high-wind site: typical shapes, no library)
const oneSite = { ...answered, sites: answered.sites.map((s) => ({ ...s, on: s.id === "C" })) };
let runs = 0;
const rows = [];
for (const g of G.screenGroups(oneSite)) rows.push(...G.screenGroup({ bid, terms, prices, arena: oneSite, site: g.site, design: g.design, onRun: () => { runs += 1; } }));
const by = Object.fromEntries(rows.map((r) => [r.id, r]));

ok("a screen gives every agent of the site a tariff, in the runs it said it would take", () => {
  assert.equal(G.screenGroups(oneSite).length, 3);
  assert.equal(rows.length, 48);
  assert.equal(runs, G.screenRuns(oneSite, bid));
  for (const r of rows.filter((x) => x.design !== "sb")) { assert.ok(r.estimate > 3 && r.estimate < 12, `${r.id}: ${r.estimate}`); assert.ok(r.sizes.bessMwh > 0); }
  assert.ok(rows.filter((r) => r.design === "wb").every((r) => r.sizes.solarMw === 0), "wind and battery: no solar");
  assert.ok(rows.filter((r) => r.design === "sb").every((r) => r.estimate === null || r.sizes.windMw === 0), "solar and battery: no wind");
});

ok("cheaper equipment and cheaper money each lower an agent's tariff", () => {
  for (const d of ["swb", "wb"]) {
    assert.ok(by[`C:${d}:aggressive:base`].estimate < by[`C:${d}:base:base`].estimate, "Aggressive prices under Base");
    assert.ok(by[`C:${d}:conservative:base`].estimate > by[`C:${d}:base:base`].estimate, "Conservative prices over Base");
    assert.ok(by[`C:${d}:base:aggressive`].estimate < by[`C:${d}:base:base`].estimate, "Aggressive financing under Base");
    assert.ok(by[`C:${d}:base:conservative`].estimate > by[`C:${d}:base:base`].estimate, "Conservative financing over Base");
    assert.ok(by[`C:${d}:base:market`].estimate < by[`C:${d}:base:base`].estimate, "debt at 8.5% under 9%");
  }
  // with wind left to the plant it is never dearer than without solar by more than the grid's step, and solar alone is the dearest
  assert.ok(by["C:swb:base:base"].estimate <= by["C:wb:base:base"].estimate + 0.05);
  if (by["C:sb:base:base"].estimate !== null) assert.ok(by["C:sb:base:base"].estimate > by["C:swb:base:base"].estimate);
});

const ranked = G.rankAgents(rows, G.targetOf(oneSite));
ok("the fifteen with the best chance are picked, best first", () => {
  assert.equal(ranked.filter((r) => r.picked).length, G.AGENTS);
  assert.deepEqual(ranked.map((r) => r.rank), ranked.map((_, i) => i + 1));
  for (let i = 1; i < ranked.length; i += 1) assert.ok(ranked[i - 1].chance >= ranked[i].chance, "the chance never rises down the list");
  assert.ok(ranked.slice(0, G.AGENTS).every((r) => r.picked) && ranked.slice(G.AGENTS).every((r) => !r.picked));
  const worstPicked = ranked[G.AGENTS - 1], bestLeft = ranked[G.AGENTS];
  assert.ok(worstPicked.estimate <= bestLeft.estimate || bestLeft.estimate === null, "no agent left out has a lower tariff than one picked");
  assert.ok(ranked[0].pricesId === undefined && ranked[0].prices === "aggressive", "the cheapest equipment leads");
  for (const r of ranked.filter((x) => x.estimate !== null)) assert.ok(Math.abs(r.expected - (r.estimate + G.DEFAULT_CALIBRATION.bias)) < 1e-9);
  // an agent with no plant is never picked, however few there are
  assert.equal(G.rankAgents([{ id: "x", estimate: null }, { id: "y", estimate: 5 }], 5.75).filter((r) => r.picked).length, 1);
  // a dearer target lifts every chance
  const easy = G.rankAgents(rows, 6.5);
  assert.ok(easy.filter((r) => r.chance > 0.5).length > ranked.filter((r) => r.chance > 0.5).length);
});

const screened = { ...oneSite, agentic: { ...oneSite.agentic, screen: { key: G.screenKey(oneSite, bid), rows: ranked, target: 5.75 } } };
ok("the race takes the picked agents as its riders, with what the screen said", () => {
  const riders = G.pickedRiders(screened);
  assert.equal(riders.length, G.AGENTS);
  assert.deepEqual(riders.map((r) => r.id), ranked.slice(0, G.AGENTS).map((r) => r.id));
  assert.ok(riders.every((r) => r.site.id === "C" && r.scenario.design && Number.isFinite(r.screen.estimate) && r.screen.chance > 0 && r.screen.rank >= 1));
  // the race's own model: an agentic race's riders are its agents, one HiGHS run each
  const race = { riders, sites: oneSite.sites, scenarios: oneSite.scenarios };
  assert.equal(A.ridersOf(race), riders);
  assert.equal(A.maxRuns(race), G.AGENTS);
  // the other mode is as it was
  assert.equal(A.ridersOf({ ...answered, mode: "riders" }).length, 12);
});

ok("a screen goes stale when what it was made on changes", () => {
  const key = G.screenKey(oneSite, bid);
  assert.equal(G.screenKey(oneSite, bid), key);
  assert.notEqual(G.screenKey({ ...oneSite, bands: { ...oneSite.bands, from: 5.5 } }, bid), key, "the target");
  assert.notEqual(G.screenKey({ ...oneSite, scenarios: oneSite.scenarios.map((s) => (s.id === "base" ? { ...s, bess: 0.75 } : s)) }, bid), key, "a price");
  assert.notEqual(G.screenKey({ ...oneSite, agentic: { ...oneSite.agentic, picks: { ...oneSite.agentic.picks, design: { sb: false } } } }, bid), key, "a choice switched off");
  assert.notEqual(G.screenKey(oneSite, { ...bid, bid: { ...bid.bid, baseMw: (bid.bid.baseMw || 100) + 50 } }), key, "the bid");
  assert.equal(G.screenKey({ ...oneSite, analystDaysPerRun: 3 }, bid), key, "what does not touch the screen leaves it");
});

ok("agentic bidding asks three questions; the other mode still asks four", () => {
  assert.deepEqual(A.arenaIssues(answered), []);
  assert.ok(A.arenaIssues({ ...answered, mode: "riders" }).some((x) => /What may the agents change/.test(x)));
  assert.equal(A.mergeArena({ version: 1, mode: "agentic" }).mode, "agentic");
  assert.deepEqual(A.mergeArena({ version: 1 }).agentic.picks, { site: {}, design: {}, prices: {}, finance: {} });
  assert.equal(A.defaultArena().mode, "riders");
});

console.log(`\n${passed} checks passed`);
