// Checks for the FDRE-X Arena's logic (web/src/fdrex/arena/arenaModel.js) on a fixed plant (no HiGHS):
// the bands, the questions gating the race, a rider's bid (site and scenario applied, sizes left to
// the optimiser, the hurdle IRR), the required tariff against both hurdles, the stretch scale, the
// least-stretch financing search within the limits, a rider's way through the bands with and without
// financing (the run it asks for, a re-sized plan that falls short), the standings and the words.
// Run from the repository root:  node tools/check_fdrex_arena.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BUILTIN_SITES, DEFAULT_SCENARIOS, MARKET_HURDLES, analystEquivalent, arenaIssues, bandLabel, bandWords, bandsOf, defaultArena,
  financialsAt, financingFor, maxRuns, mergeArena, planValues, requiredTariff, riderPayload, riderPosition, riderProgress, riderState,
  effortWords, raceEta, raceSeconds, riderTrace, ridersOf, solveSeconds, standings, stretchOf,
} from "../web/src/fdrex/arena/arenaModel.js";
import { arenaFileName, buildArenaWorkbook, missRecords, planRecords } from "../web/src/fdrex/arena/arenaWorkbook.js";
import { createRequire } from "node:module";
import { quotedReturns } from "../web/src/bid/quote.js";
import { defaultFdrexBidState } from "../web/src/fdrex/bidState.js";
import { fdrexTerms } from "../web/src/fdrex/bidTerms.js";

const prices = JSON.parse(readFileSync(new URL("../web/public/market/iex_hourly_prices.json", import.meta.url), "utf8"));
let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`ok - ${name}`); };

// a fixed FDRE-X plant for 100 MW, as the sizing returns it
const lp = {
  sizes: { solarMw: 20, windMw: 110, bessMw: 80, bessMwh: 320 }, tariff: 6.6, market: "GDAM", flatPrice: null,
  perYear: [{ year: 1, rules: [{ id: "peak", basis: "monthly", tolerance: 0.1, withinTolerance: true, penaltyMultiple: 1.5 }] }],
  lifetime: Array.from({ length: 25 }, (_, i) => ({ year: i + 1, demandMwh: 146000, deliveredMwh: 140000 - i * 50, exportMwh: 60000, exportRevenueCr: 25, monthlyPenaltyMwh: 50 + i * 5, blockShortfallMwh: 50 + i * 5, purchaseMwh: 7300, purchaseCostCr: 3.3 })),
};
const bid = { ...defaultFdrexBidState(), fdrex: { ...defaultFdrexBidState().fdrex, ppaDate: "2027-04-01" } };
const terms = fdrexTerms(bid.fdrex, prices);

ok("bands run dearest first, of the width asked", () => {
  const b = bandsOf({ from: 5.75, step: 0.25, count: 5 });
  assert.deepEqual(b.map(bandLabel), ["₹6.75–7.00", "₹6.50–6.75", "₹6.25–6.50", "₹6.00–6.25", "₹5.75–6.00"]);
});

ok("the race waits for the four answers; inputs are checked", () => {
  const a = defaultArena();
  assert.equal(arenaIssues(a).filter((x) => x.startsWith("Answer")).length, 4);
  const answered = { ...a, answers: { reader: "cfo", hurdles: "own", profiles: "builtin", levers: "financing" }, hurdles: { equityIrr: 0.5, minDscr: 1.2 } };
  assert.ok(arenaIssues(answered).some((x) => /equity IRR hurdle/.test(x)));
  assert.deepEqual(arenaIssues({ ...answered, hurdles: { equityIrr: 0.13, minDscr: 1.25 } }), []);
  assert.equal(maxRuns(answered), 12 + 12 * 5, "3 sites × 4 scenarios, and one run per band with financing");
  assert.equal(maxRuns({ ...answered, answers: { ...answered.answers, levers: "design" } }), 12);
  assert.equal(ridersOf(answered).length, 12);
  assert.deepEqual(mergeArena({ version: 1, answers: { reader: "cfo" } }).answers, { reader: "cfo", hurdles: null, profiles: null, levers: null });
});

const site = BUILTIN_SITES[2];
const [conservative, base, market, aggressive] = DEFAULT_SCENARIOS;

ok("a rider's bid: the site's CUF, the scenario's prices and financing, sizes to the optimiser, the hurdle IRR", () => {
  const s = riderState(bid, terms, site, market, { equityIrr: 0.12, minDscr: 1.2 });
  assert.equal(s.src.solar.cuf, 0.26);
  assert.ok(Math.abs(s.src.wind.cuf - 0.40) < 1e-9, "new-generation wind: 4 points over the site");
  assert.equal(s.src.bess.capex, 0.8);
  assert.equal(s.src.wind.capex, 7.0);
  assert.equal(s.fin.interestRate, 0.085);
  assert.equal(s.fin.targetEquityIrr, 0.12);
  assert.deepEqual(s.src.solar.capacity, { mode: "optimise", mw: null });
  assert.equal(s.solarUpload, null, "a typical shape");
  const p = riderPayload(s, terms, prices);
  assert.equal(p.ctx.plantMw, 100);
  assert.ok(Array.isArray(p.ctx.solarCf) && p.ctx.solarCf.length === 8760);
  const lib = riderState(bid, terms, BUILTIN_SITES[0], base, MARKET_HURDLES, { solar: new Array(8760).fill(0.28), wind: new Array(8760).fill(0.3) });
  assert.equal(lib.solarUpload.values.length, 8760);
  assert.equal(lib.windUpload.name, BUILTIN_SITES[0].wind.name);
});

const h = MARKET_HURDLES;
const stateOf = (sc) => riderState(bid, terms, site, sc, h);

ok("the required tariff clears both hurdles and no less does", () => {
  const s = stateOf(base);
  const r = requiredTariff(s, terms, lp, null, h);
  assert.ok(r && r.tariff > 2 && r.tariff < 15, `required ${r?.tariff}`);
  const at = financialsAt(s, terms, lp, null, r.tariff);
  assert.ok(at.equityIrr >= h.equityIrr - 1e-6 && at.minDscr >= h.minDscr - 1e-6, JSON.stringify(at));
  const below = financialsAt(s, terms, lp, null, r.tariff - 0.002);
  assert.ok(below.equityIrr < h.equityIrr || below.minDscr < h.minDscr, "a fifth of a paisa less fails a hurdle");
  // a stricter DSCR can only raise it
  const strict = requiredTariff(s, terms, lp, null, { equityIrr: 0.12, minDscr: 1.6 });
  assert.ok(r.tariff * 1000 === Math.round(r.tariff * 1000), "to 0.1 paisa");
  assert.ok(strict.tariff >= r.tariff && strict.binding === "dscr", JSON.stringify(strict));
  // cheaper finance: lower
  const cheap = requiredTariff(s, terms, lp, { interestRate: 0.08 }, h);
  assert.ok(cheap.tariff < r.tariff);
});

ok("stretch: 0 at Base, 100 with everything at its most favourable, below 0 for Conservative", () => {
  const a = defaultArena();
  assert.equal(stretchOf(planValues(base), a).index, 0);
  assert.equal(stretchOf(planValues(base), a).signed, 0);
  const far = stretchOf({ ...planValues(aggressive), wind: 6.5 * 0.85, debtFraction: 0.8, tenorYears: 20, interestRate: 0.08 }, a);
  assert.equal(far.index, 100);
  assert.ok(stretchOf(planValues(aggressive), a).parts.wind < 0, "dearer new-generation wind is not a stretch on price");
  const c = stretchOf(planValues(conservative), a);
  assert.equal(c.index, 0);
  assert.ok(c.signed < 0);
  const m = stretchOf(planValues(market), a);
  assert.ok(m.index > 0 && m.index < 100);
});

ok("the financing search buys tariff within the limits, cheapest stretch first", () => {
  const a = { ...defaultArena(), answers: { reader: "cfo", hurdles: "market", profiles: "builtin", levers: "financing" } };
  const s = stateOf(base);
  const start = requiredTariff(s, terms, lp, null, h).tariff;
  const f = financingFor(s, terms, lp, base, a, start - 0.1);
  assert.ok(f.reached, `reached ${f.tariff} from ${start}`);
  assert.ok(f.tariff <= start - 0.1 + 1e-9);
  assert.ok(f.fin.debtFraction <= 0.8 + 1e-9 && f.fin.tenorYears <= 20 && f.fin.interestRate >= 0.08 - 1e-9);
  const out = financingFor(s, terms, lp, base, a, 1.0);
  assert.equal(out.reached, false, "₹1 cannot be reached");
  assert.ok(out.fin.debtFraction <= 0.8 + 1e-9 && out.fin.interestRate >= 0.08 - 1e-9);
});

// a race on one rider with the fixed plant
const arena = { ...defaultArena(), answers: { reader: "cfo", hurdles: "market", profiles: "builtin", levers: "financing" } };
const rider = { id: "C:base", site, scenario: base };
const memo = new Map();
const ctx = { terms, stateOf: (r) => stateOf(r.scenario), memo: (k, fn) => (memo.has(k) ? memo.get(k) : memo.set(k, fn()).get(k)) };
const need = requiredTariff(stateOf(base), terms, lp, null, h).tariff;
const bands = { from: Math.floor((need - 0.3) * 20) / 20, step: 0.1, count: 5 }; // two or three bands under the plant's own tariff
const raceOf = (levers, runs) => ({ bands, hurdles: h, levers, scenarios: arena.scenarios, limits: arena.limits, runs });

ok("design only: the bands above the plant's tariff are reached, the rest out, nothing more to run", () => {
  const p = riderProgress(rider, raceOf("design", { "C:base|design": { status: "done", lp } }), arena, ctx);
  const st = p.checkpoints.map((c) => c.status);
  assert.ok(st.includes("reached") && st.includes("out"), st.join(","));
  assert.equal(p.next, null);
  const firstOut = st.indexOf("out");
  assert.ok(st.slice(0, firstOut).every((x) => x === "reached") && st.slice(firstOut).every((x) => x === "out"));
  const reached = p.checkpoints[0];
  assert.ok(reached.plan.quote >= reached.band.lo && reached.plan.quote <= reached.band.hi + 1e-9);
  assert.ok(reached.plan.at.equityIrr >= h.equityIrr - 1e-6);
  assert.deepEqual(reached.plan.changed, []);
  assert.equal(riderPosition(p, null).done, true);
});

ok("with financing: the rider asks for a re-size at the first band out of reach, then goes on", () => {
  const runs = { "C:base|design": { status: "done", lp } };
  let p = riderProgress(rider, raceOf("financing", runs), arena, ctx);
  assert.ok(p.next, "a financing run is needed");
  const waitingAt = p.checkpoints.findIndex((c) => c.status === "sizing");
  assert.ok(waitingAt > 0);
  assert.equal(riderPosition(p, null).phase, "refuel");
  // the re-sized plant (here: the same plant) on that financing
  runs[p.next.key] = { status: "done", lp, fin: p.next.fin };
  p = riderProgress(rider, raceOf("financing", runs), arena, ctx);
  const c = p.checkpoints[waitingAt];
  assert.equal(c.status, "reached");
  assert.ok(c.plan.changed.length > 0 && c.plan.stretch.index > 0, "the plan names its financing changes and their stretch");
  // a re-sized plant that needs more than the band allows ends the race there
  const dearer = { ...lp, sizes: { solarMw: 40, windMw: 220, bessMw: 160, bessMwh: 640 } }; // twice the plant for the same energy
  const runs2 = { "C:base|design": { status: "done", lp } };
  const p0 = riderProgress(rider, raceOf("financing", runs2), arena, ctx);
  runs2[p0.next.key] = { id: "dearer", status: "done", lp: dearer, fin: p0.next.fin };
  const p2 = riderProgress(rider, raceOf("financing", runs2), arena, ctx);
  const at = p2.checkpoints.findIndex((x) => x.band.id === p0.next.band.id);
  assert.equal(p2.checkpoints[at].status, "out");
  assert.equal(p2.checkpoints[at].resized, true);
  assert.equal(riderPosition(p2, null).done, true);
});

ok("standings: per band the least-stretch plan first; a band no one reaches names the closest", () => {
  const riders = [rider, { id: "C:conservative", site, scenario: conservative }];
  const runs = { "C:base|design": { status: "done", lp }, "C:conservative|design": { status: "done", lp } };
  const race = raceOf("design", runs);
  const progress = Object.fromEntries(riders.map((r) => [r.id, riderProgress(r, race, arena, { ...ctx, stateOf: (x) => stateOf(x.scenario) })]));
  const table = standings(progress, riders);
  const top = table[0];
  if (top.plans.length === 2) assert.ok(top.plans[0].plan.stretch.signed <= top.plans[1].plan.stretch.signed);
  const last = table[table.length - 1];
  assert.equal(last.plans.length, 0);
  assert.ok(last.closest && Number.isFinite(last.closest.tariff));
  assert.match(bandWords(last, h, false), /no rider reaches it/);
  if (top.plans.length) assert.match(bandWords(top, h, false), /Most feasible/);
});

ok("the callout's trace: each solve as a call with its own result, the sizing's key lines, the run still solving", () => {
  const keylog = ["Dinkelbach iteration 1: solving at λ ₹5.0000/kWh", "Optimal after 2 Dinkelbach iterations in 60.0 s"];
  const runs = { "C:base|design": { status: "done", lp: { ...lp, seconds: 60 }, keylog } };
  const race = { ...raceOf("financing", runs), bid: { bid: { baseMw: 100 } } };
  let p = riderProgress(rider, race, arena, ctx);
  runs[p.next.key] = { status: "running", fin: p.next.fin, expected: p.next.expected, startedAt: new Date(Date.now() - 9000).toISOString(), progress: { iteration: 2 }, keylog: [keylog[0]] };
  p = riderProgress(rider, race, arena, ctx);
  const lines = riderTrace(rider, p, race);
  const text = lines.map((l) => l.text).join("\n");
  assert.match(lines[0].text, /^lp = rtc_lp\.solve\(site="C", scenario="base", mw=100, equity_irr=0\.12\)/);
  assert.deepEqual(lines.slice(1, 3).map((l) => l.text), keylog, "the sizing's own key lines");
  assert.match(text, /solar 20 MW, wind 110 MW, storage 80 MW \/ 320 MWh, screening ₹6\.60 in 60 s/);
  const req = p.steps.find((x) => x.type === "required");
  assert.ok(text.includes(`₹${req.tariff.toFixed(3)}/kWh`), "the required tariff as solved");
  assert.match(text, /fin = financingFor\(lp, target=/);
  const fin = runs[Object.keys(runs).find((k) => k !== "C:base|design")].fin;
  assert.ok(text.includes(`debt=${fin.debtFraction.toFixed(2)}, rate=${fin.interestRate.toFixed(4)}, tenor=${fin.tenorYears}`), "the financing found, passed to the re-size");
  assert.equal(lines.at(-1).kind, "wait");
  assert.match(lines.at(-1).text, /solving: Dinkelbach iteration 2 \(9 s\)/);
  assert.equal(lines.filter((l) => l.kind === "call" && /rtc_lp\.solve/.test(l.text)).length, 2, "the design sizing and the re-size on the new financing");
  // before its run is back: one call and the wait for a slot
  const fresh = riderTrace(rider, { checkpoints: [], steps: [] }, { ...race, runs: { "C:base|design": { status: "queued" } } });
  assert.deepEqual(fresh.map((l) => l.kind), ["call", "wait"]);
});

ok("the Arena's returns at a quote are the Finance step's, capex on the sized plant included", () => {
  const s = riderState(bid, terms, site, base, h);
  assert.ok(terms.otherCapexCr(lp.sizes, 100) > 0, "the tender prices capex on the sized plant");
  const a = financialsAt(s, terms, lp, null, 6.5);
  const q = quotedReturns({ ...s, lp }, terms, 6.5);
  assert.ok(Math.abs(a.equityIrr - q.equityIrr) < 1e-9 && Math.abs(a.projectIrr - q.projectIrr) < 1e-9 && Math.abs(a.minDscr - q.minDscr) < 1e-9);
  // the quote the Arena says clears both hurdles clears them on the Finance step too
  const req = requiredTariff(s, terms, lp, null, h);
  const quote = Math.ceil(req.tariff * 100) / 100;
  const at = quotedReturns({ ...s, lp }, terms, quote);
  assert.ok(at.equityIrr >= h.equityIrr - 1e-7 && at.minDscr >= h.minDscr - 1e-7, `₹${quote} clears ${JSON.stringify(h)}`);
});

ok("every rider starts together: the race's time, the time left and a solving bike that climbs", () => {
  const engine = { parallel: 12, cpus: 4 };
  assert.equal(solveSeconds(1, engine), 120);
  assert.equal(solveSeconds(12, engine), 360, "12 sharing 4 cores take three times as long each");
  assert.equal(raceSeconds(12, 1, engine), 360, "design only: one round, all together");
  assert.equal(raceSeconds(12, 1, { parallel: 2, cpus: 2 }), 6 * 120, "two at a time: six rounds");
  assert.equal(raceSeconds(12, 6, engine), 2160, "with financing, up to one re-size per band");
  const t0 = Date.parse("2026-12-04T08:00:00Z");
  const runs = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`r${i}`, { status: "running", startedAt: "2026-12-04T08:00:00Z" }]));
  assert.equal(raceEta(runs, t0 + 60000, engine), 300);
  assert.equal(raceEta({ ...runs, q: { status: "queued" } }, t0 + 60000, engine), (360 - 60) + 360, "13 runs: the 13th waits for the next round");
  assert.equal(raceEta({}, t0, engine), 0);
  // a solving bike moves with the time, not only when an iteration ends; it stays on the climb
  const blank = { checkpoints: [], design: null };
  const run = { status: "running", startedAt: "2026-12-04T08:00:00Z", progress: {} };
  const xs = [0, 30, 120, 300, 900].map((s) => riderPosition(blank, run, t0 + s * 1000, 300).x);
  assert.ok(xs.every((x, i) => i === 0 || x > xs[i - 1]), xs.join(","));
  assert.ok(xs[2] > 0.1 && xs.at(-1) < 0.32, "a third of the way at 40% of the time; never past the climb");
  assert.match(riderPosition(blank, run, t0 + 45000, 300).doing, /^Sizing with HiGHS: 45 s, building the model$/);
  assert.match(riderPosition(blank, { ...run, progress: { iteration: 2, tariff: 5.31 } }, t0 + 90000, 300).doing, /90 s, iteration 2, ₹5\.31 so far/);
  assert.equal(riderPosition(blank, { status: "queued" }).phase, "waiting");
  // HiGHS beginning iteration 1 does not move the bike; finished iterations do
  assert.equal(riderPosition(blank, { ...run, progress: { iteration: 1 } }, t0, 300).x, riderPosition(blank, run, t0, 300).x);
  assert.ok(riderPosition(blank, { ...run, progress: { iteration: 4 } }, t0, 300).x > riderPosition(blank, run, t0, 300).x);
});

ok("the manual effort the race stands for: the optimisations first, the hand estimate with its basis", () => {
  const e = analystEquivalent(60, 2);
  assert.equal(e.days, 120);
  assert.ok(e.months > 5.5 && e.months < 6);
  const w = effortWords(60, 2);
  assert.equal(w.headline, "60 optimised plants");
  assert.match(w.detail, /sized by HiGHS hour by hour/);
  assert.match(w.detail, /at 2 analyst-days each comes to about 5\.7 months \(120 working days\)/);
  assert.equal(effortWords(1, 0.5).headline, "1 optimised plant");
  assert.match(effortWords(1, 0.5).detail, /under a month/);
});

// the results workbook, on a finished two-rider race at the fixed plant
const require = createRequire(new URL("../web/package.json", import.meta.url));
const ExcelJS = require("exceljs");
{
  const riders = [rider, { id: "C:conservative", site, scenario: conservative }];
  const runs = { "C:base|design": { status: "done", lp }, "C:conservative|design": { status: "done", lp } };
  const race = { ...raceOf("design", runs), id: "race-1", startedAt: "2026-12-04T08:00:00.000Z", finishedAt: "2026-12-04T08:04:00.000Z", reader: "cfo", sites: [site], bid: { bid: { baseMw: 100 }, fdrex: { ppaDate: "2027-04-01" }, market: { sell: true, source: "GDAM" } } };
  const progress = Object.fromEntries(riders.map((r) => [r.id, riderProgress(r, race, arena, { ...ctx, stateOf: (x) => stateOf(x.scenario) })]));
  const plans = planRecords(race, riders, progress);
  const misses = missRecords(race, riders, progress);
  const wb = buildArenaWorkbook(ExcelJS, { race, riders, progress, writtenAt: new Date("2026-12-04T09:00:00Z") });
  const back = new ExcelJS.Workbook();
  await back.xlsx.load(await wb.xlsx.writeBuffer());
  ok("the results workbook: the five sheets, every plan and miss, values not formulas", () => {
    assert.deepEqual(back.worksheets.map((w) => w.name), ["Read me", "Results", "Plans", "Misses", "Assumptions"]);
    assert.ok(plans.length > 0 && misses.length > 0, "the race has plans and misses");
    const pl = back.getWorksheet("Plans");
    assert.equal(pl.actualRowCount, 1 + plans.length);
    const first = plans[0];
    assert.equal(pl.getCell(2, 1).value, first.band && `₹${first.band.lo.toFixed(2)}–${first.band.hi.toFixed(2)}`);
    assert.equal(pl.getCell(2, 5).value, first.quote);
    assert.equal(pl.getCell(2, 5).numFmt, '"₹"0.00');
    assert.ok(Math.abs(pl.getCell(2, 13).value - first.equityIrr) < 1e-6, "equity IRR at the quote");
    assert.equal(pl.getCell(2, 13).numFmt, "0.00%");
    assert.equal(pl.getCell(2, 8).value, 20, "solar MW of the plant");
    assert.equal(back.getWorksheet("Misses").actualRowCount, 1 + misses.length);
    assert.match(back.getWorksheet("Misses").getCell(2, 5).value, /design-only race/);
    const res = back.getWorksheet("Results");
    assert.match(res.getCell(3, 2).value, /High-wind site \(assumed\) \(typical solar and wind shapes\)/);
    assert.match(res.getCell(4, 2).value, /quote ₹\d+\.\d\d, \d+\.\d% equity IRR, DSCR \d\.\d\d, stretch -?\d+ \(best\)/);
    const as = back.getWorksheet("Assumptions");
    assert.equal(as.actualRowCount, 1 + riders.length);
    assert.equal(as.getCell(2, 4).value, "Typical shape (not site data)");
    assert.equal(as.getCell(2, 5).value, 0.26);
    assert.equal(as.getCell(2, 3).font.color.argb, "FF0000FF", "assumptions in blue");
    const readme = [];
    back.getWorksheet("Read me").eachRow((row) => readme.push(row.values.slice(1).join(" | ")));
    const text = readme.join("\n");
    assert.match(text, /Hurdles \| Equity IRR at least 12\.0%, lowest annual DSCR at least 1\.10/);
    assert.match(text, /High-wind site \(assumed\): uses TenderOS's typical solar and wind shapes, not measured data/);
    assert.ok(!/(₹\d\.\d\d–\d\.\d\d) \| \1:/.test(text), "a band's words do not repeat its label");
    assert.match(text, /Contracted capacity \| 100 MW/);
    assert.match(text, /values, not formulas/);
    let formulas = 0;
    back.eachSheet((ws) => ws.eachRow((row) => row.eachCell((c) => { if (c.formula || c.type === ExcelJS.ValueType.Formula) formulas += 1; })));
    assert.equal(formulas, 0);
    for (const ws of back.worksheets) ws.eachRow((row) => row.eachCell((c) => assert.ok(!/undefined|NaN/.test(String(c.value)), `${ws.name}!${c.address}: ${c.value}`)));
    assert.equal(arenaFileName(race), "fdrex-arena-results-2026-12-04.xlsx");
  });
}

console.log(`\n${passed} checks passed`);
