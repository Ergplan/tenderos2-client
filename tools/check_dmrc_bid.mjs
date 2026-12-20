// Checks for the DMRC Bid tab's model side (web/src/dmrc/bidTerms.js, bidState.js, load.js): the
// terms the sizing and the financial model work to, the year of demand, the sizing request, the dates
// from the Letter of Award, the money at stake, a saved bid read back, and the bidder's choices: what
// happens to the surplus (DMRC's first right at 60% of the tariff), GST on the penalty, the bank
// guarantees' commission and the two locations.
// Run from the repository root:   node tools/check_dmrc_bid.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as E from "../web/src/rtc/engine.js";
import { DEFAULT_SETTINGS, EXCESS, LOA_BY, OFFTAKES, PBG_MONTHS, SHORTFALL_MODES, TENDER, VALID_TO, bgCommissionOf, demandOf, dmrcTerms, keyDates, locationsOf, moneyAtStake, penaltyMultipleOf, settingsOf, withSettings } from "../web/src/dmrc/bidTerms.js";
import { STEP_IDS, defaultDmrcBidState, fromSaved } from "../web/src/dmrc/bidState.js";
import { LOAD_CASES, NIGHT_PLANS, dayShape } from "../web/src/dmrc/load.js";
import { BUYER_ONLY_PRICE, blendedSolarCuf, fillBenchmarks, lpPayload, missingInputs, modelInputs, peakMask, plantMw, resourceProfiles, solarSecondOf } from "../web/src/bid/model.js";

const prices = JSON.parse(readFileSync(new URL("../web/public/market/iex_hourly_prices.json", import.meta.url), "utf8"));
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);

// ---- the terms
const terms = dmrcTerms(DEFAULT_SETTINGS);
assert.equal(terms.demand.length, E.HOURS, "a year of demand, hour by hour");
near(terms.load.solarMwh, 250000, 30, "250 MU in the solar hours");
near(terms.load.nightMwh, 685 * 365, 30, "685 MWh a day through the battery");
assert.ok(Math.max(...terms.demand) <= TENDER.maxMw, "never above the 150 MW of connectivity");
assert.equal(terms.baseMw, null, "energy, not a contracted MW");
assert.equal(terms.connectivityMw, 150);
assert.deepEqual(terms.permitted, { solar: true, wind: false, hydro: false, biomass: false, thermal: false, bess: true });
assert.deepEqual(terms.mandatory, { solar: true, bess: true });
assert.equal(terms.years, 25);
assert.equal(terms.purchase, null, "no bought power: all of the energy is the project's");
assert.equal(terms.vgf(), null);
const [night, solar] = terms.rules;
assert.deepEqual([night.id, night.basis, night.hours, night.target], ["night", "monthly", "peak", 1]);
near(night.penaltyMultiple, 1.77, 1e-12, "1.5 x the tariff with 18% GST");
assert.equal(dmrcTerms({ gstOnPenalty: false }).rules[0].penaltyMultiple, 1.5);
assert.equal(penaltyMultipleOf({ gstOnPenalty: false }), 1.5);
assert.deepEqual([solar.id, solar.basis, solar.hours, solar.target], ["solar", "annual", "offpeak", 0.9]);
assert.equal(TENDER.aggSolarMu / TENDER.aeoSolarMu, 0.9, "225 of 250 MU");
assert.equal(TENDER.aggNightMu, TENDER.aeoNightMu, "the whole 250 MU of the non-solar hours is guaranteed");
assert.equal(TENDER.aeoSolarMu + TENDER.aeoNightMu, TENDER.aeoMu);
assert.equal(TENDER.ageoSolarMu + TENDER.ageoNightMu, TENDER.ageoMu);
assert.equal(TENDER.aggSolarMu + TENDER.aggNightMu, TENDER.aggMu);
// the battery's hours are the "peak" mask: every hour with demand from 17:00, none before
const mask = peakMask(terms.peak);
for (let t = 0; t < E.HOURS; t += 1) assert.equal(mask[t] === 1, t % 24 >= 17 && terms.demand[t] > 0, `hour ${t}`);
// with "Supply in full" the non-solar rule is a hard floor
assert.equal(dmrcTerms({ shortfall: "hard" }).rules[0].penaltyMultiple, undefined);
assert.deepEqual(Object.keys(SHORTFALL_MODES), ["penalty", "hard"]);
// planning on DMRC's guaranteed offtake: 200 MU in the solar hours, the same share held
const ageo = dmrcTerms({ offtake: "ageo" });
near(ageo.load.solarMwh, 200000, 30, "200 MU when only the guarantee is planned on");
assert.equal(ageo.rules[1].target, 0.9);
assert.equal(OFFTAKES.aeo.solarMu, 250);
// every choice gives a year of the same energy; only its shape differs
for (const c of Object.keys(LOAD_CASES)) for (const p of Object.keys(NIGHT_PLANS)) {
  const d = demandOf({ loadCase: c, nightPlan: p });
  near(d.solarMwh + d.nightMwh, 500025, 60, `${c}/${p}: 500 MU a year`);
}
assert.deepEqual(dayShape({ nightPlan: "evening" }, 3, false).slice(17), [0, 150, 150, 150, 150, 85, 0]);
assert.deepEqual(dayShape({ nightPlan: "long" }, 3, false).slice(17), [82.5, 130, 130, 130, 130, 82.5, 0]);
// an unknown setting falls back to the default
assert.deepEqual(settingsOf({ loadCase: "x", nightPlan: "y", offtake: "z", shortfall: "q" }), { ...DEFAULT_SETTINGS });

// ---- the state
const fresh = defaultDmrcBidState();
assert.equal(fresh.tenderKind, "dmrc");
assert.equal(fresh.step, "documents");
assert.equal(fresh.bid.baseMw, 150);
assert.deepEqual(Object.entries(fresh.sources).filter(([, on]) => on).map(([k]) => k).sort(), ["bess", "solar"]);
assert.equal(plantMw(fresh, terms), 150, "the connection the sizing works within");
assert.deepEqual(STEP_IDS, ["documents", "conditions", "bid", "sources", "financeInputs", "size", "finance", "forms"]);
assert.deepEqual([fresh.forms, fresh.formsReview, fresh.letters, fresh.signed], [{}, {}, {}, {}]);
assert.equal(fresh.market.sell, true);
assert.equal(fresh.solarSecond, null);
// a saved bid comes back as it was; another tender's bid, or wind switched on, does not
const saved = JSON.parse(JSON.stringify({ ...fresh, step: "size", dmrc: { ...fresh.dmrc, nightPlan: "long", loaDate: "2027-03-15" }, sources: { ...fresh.sources, wind: true } }));
const back = fromSaved(saved);
assert.deepEqual([back.step, back.dmrc.nightPlan, back.dmrc.loaDate, back.sources.wind], ["size", "long", "2027-03-15", false]);
assert.equal(fromSaved({ ...saved, tenderKind: "peak" }).step, "documents");
assert.equal(fromSaved(null).tenderKind, "dmrc");
// a bid saved before the surplus became a choice: "not sold" where its sale was off
const old = JSON.parse(JSON.stringify(fresh));
delete old.dmrc.excess;
old.market.sell = false;
assert.deepEqual([fromSaved(old).dmrc.excess, fromSaved(old).market.sell], ["none", false]);
// a saved sizing comes back with the bid
assert.deepEqual(fromSaved({ ...saved, lp: { sizes: { solarMw: 300 }, tariff: 6 } }).lp, { sizes: { solarMw: 300 }, tariff: 6 });

// ---- the sizing request
let state = { ...fresh, dmrc: { ...fresh.dmrc, loaDate: "2027-03-15" } };
const t2 = dmrcTerms(state.dmrc);
assert.ok(missingInputs(state, t2).length > 0, "a new bid still needs its design and finance inputs");
state = fillBenchmarks(state, t2);
assert.deepEqual(missingInputs(state, t2), [], "the benchmarks complete it");
const payload = lpPayload(state, t2, resourceProfiles(state), prices);
assert.equal(payload.ctx.demand.length, E.HOURS);
near(payload.ctx.demand.reduce((a, b) => a + b, 0), 500025, 60, "the request's demand is DMRC's load");
assert.equal(payload.ctx.plantMw, 150);
assert.deepEqual(payload.compliance, [
  { id: "night", label: "Supply in the non-solar hours", basis: "monthly", hours: "peak", target: 1, penaltyMultiple: 1.5 * 1.18 },
  { id: "solar", label: "Supply in the solar hours", basis: "annual", hours: "offpeak", target: 0.9 },
]);
assert.deepEqual(payload.peakMask, Array.from(mask));
assert.equal(payload.purchase, undefined);
assert.equal(payload.saleMask, undefined, "a sale is allowed at any hour");
assert.equal(payload.vars.windMw.locked && payload.vars.windMw.value === 0, true, "no wind");
assert.equal(payload.ctx.sellSurplus, true);
assert.equal(payload.ctx.surplusPrice.length, E.HOURS, "the surplus at the exchange's hourly price");
assert.equal(payload.fin.codDate, "2028-06-15", "the model's COD is the SCSD");
assert.equal(payload.fin.years, 25);
const inputs = modelInputs(state, t2);
near(inputs.fin.blockPenaltyMultiple, 1.77, 1e-12, "the shortfall penalty, with GST, reaches the financial model");
assert.equal(inputs.fin.vgf, null);
assert.equal(inputs.costs.otherCapexCr, 0, "nothing before the plant is sized");

// ---- the surplus: the exchange, DMRC's first right, all to DMRC, or not sold
const sized = (st) => lpPayload(st, dmrcTerms(st.dmrc), resourceProfiles(st), prices);
assert.deepEqual(Object.keys(EXCESS), ["market", "firstRight", "dmrc", "none"]);
assert.equal(payload.saleTariffShare, undefined, "on the exchange: no share of the tariff");
const first = sized(withSettings(state, { excess: "firstRight" }));
assert.deepEqual([first.saleTariffShare, first.ctx.sellSurplus, first.ctx.surplusPrice.length, first.fin.surplusPrice], [0.6, true, E.HOURS, 0], "the lower of 60% of the tariff and the exchange");
const all = sized(withSettings(state, { excess: "dmrc" }));
assert.deepEqual([all.saleTariffShare, all.ctx.sellSurplus, all.ctx.surplusPrice, all.fin.surplusPrice], [0.6, true, undefined, BUYER_ONLY_PRICE], "all to DMRC: no market is priced");
const none = withSettings(state, { excess: "none" });
assert.equal(none.market.sell, false);
assert.deepEqual([sized(none).ctx.sellSurplus, sized(none).saleTariffShare], [false, undefined]);
assert.equal(withSettings(none, { excess: "market" }).market.sell, true);
assert.equal(withSettings(state, { excess: "firstRight" }).lp, null, "a changed choice clears the sizing");
assert.equal(dmrcTerms({ excess: "dmrc" }).workbookLabels.buyerRev, "Excess energy sold to DMRC at 60% of the tariff");

// ---- the bank guarantees' commission
const bg = bgCommissionOf({ bgRatePct: 1 }, 5);
near(bg.emdCr, 23.9 * 0.01 * (165 / 365), 1e-9, "the EMD for 165 days");
assert.equal(PBG_MONTHS, 15.5);
near(bg.pbgCr, 59.73 * 0.01 * (15.5 / 12), 1e-9, "the PBG for 15.5 months");
near(bg.capexCr, bg.emdCr + bg.pbgCr, 1e-12, "in the project cost");
assert.deepEqual([bg.cbgCr, bg.cbgPerYearCr], [225, 2.25], "1% a year on 450 MU at ₹5.00/kWh");
assert.equal(bgCommissionOf({ bgCommission: false }, 5).capexCr, 0);
const withLp = { ...state, lp: { sizes: { solarMw: 360, bessMw: 230, bessMwh: 920 }, tariff: 6 } };
const m2 = modelInputs(withLp, t2);
near(m2.costs.otherCapexCr, bgCommissionOf(state.dmrc).capexCr, 1e-9, "the EMD's and the PBG's commission in the project cost once sized");
assert.deepEqual(m2.fin.otherFixedLines, [{ label: "Contract Bank Guarantee commission", crPerYear: 2.7, escalation: 0 }], "the CBG's commission each year, at the sized tariff, not escalated");
assert.equal(m2.fin.otherFixedCr, 2.7, "and in the figure the sizing reads");
assert.equal(modelInputs({ ...withLp, quoteTariff: 5 }, t2).fin.otherFixedLines[0].crPerYear, 2.25, "at the quoted tariff when there is one");
const ownLine = modelInputs({ ...withLp, fin: { ...withLp.fin, otherFixedCr: 1 } }, t2).fin;
assert.deepEqual([ownLine.otherFixedLines.map((l) => l.crPerYear), ownLine.otherFixedCr], [[1, 2.7], 3.7], "beside the bidder's own fixed cost");
const plain = withSettings(withLp, { bgCommission: false });
assert.equal(modelInputs({ ...plain, lp: withLp.lp }, dmrcTerms(plain.dmrc)).fin.otherFixedLines?.length || 0, 0);
assert.equal(modelInputs({ ...plain, lp: withLp.lp }, dmrcTerms(plain.dmrc)).costs.otherCapexCr, 0);

// ---- two locations
assert.deepEqual(locationsOf({}, withLp.lp.sizes).map((l) => [l.share, l.solarMw, l.loadMw]), [[1, 360, 150]]);
const two = withSettings(state, { split: true, splitShare: 0.6, cuf2: 0.22, evacuation2Cr: 40 });
assert.deepEqual(two.solarSecond, { on: true, share: 0.6, cuf: 0.22 });
assert.deepEqual(solarSecondOf(two), { share: 0.6, cuf: 0.22 });
assert.deepEqual(locationsOf(two.dmrc, withLp.lp.sizes).map((l) => [l.share, Math.round(l.solarMw), Math.round(l.bessMwh), Math.round(l.loadMw)]), [[0.6, 216, 552, 90], [0.4, 144, 368, 60]]);
near(blendedSolarCuf(two), 0.6 * state.src.solar.cuf + 0.4 * 0.22, 1e-12, "the plant's CUF is the two locations' by their shares");
const cf1 = resourceProfiles(state).solarCf;
const cf2 = resourceProfiles(two).solarCf;
near(cf2.reduce((a, b) => a + b, 0) / E.HOURS, blendedSolarCuf(two), 2e-4, "and so is its profile's mean");
assert.ok(cf2.some((v, t) => Math.abs(v - cf1[t] * (blendedSolarCuf(two) / state.src.solar.cuf)) > 0.02), "with the second location's own weather");
assert.equal(withSettings(state, { split: true, splitShare: 0.9 }).dmrc.splitShare, 0.6, "each location holds 40% to 60%");
assert.equal(withSettings(state, { split: true, splitShare: 0.1 }).dmrc.splitShare, 0.4);
assert.equal(solarSecondOf(withSettings(two, { cuf2: null })).cuf, state.src.solar.cuf, "an empty CUF is the first location's");
assert.equal(withSettings(two, { split: false }).solarSecond, null);
near(modelInputs({ ...two, lp: withLp.lp }, dmrcTerms(two.dmrc)).costs.otherCapexCr, bgCommissionOf(two.dmrc).capexCr + 40, 1e-9, "the second location's connection in the project cost");

// ---- the dates
const d = keyDates("2027-03-15");
assert.deepEqual([d.pbg, d.pbgLatest, d.ppa, d.locationChange, d.connectivity, d.approvals, d.scsd, d.latestStart, d.expiry, d.afterIstsDate],
  ["2027-04-14", "2027-05-14", "2027-05-14", "2027-06-15", "2027-11-14", "2028-02-14", "2028-06-15", "2029-03-15", "2053-06-15", false]);
assert.equal(keyDates(null), null);
assert.equal(LOA_BY, "2027-03-30", "the latest LoA for an SCSD by 30.06.2028");
assert.equal(keyDates(LOA_BY).afterIstsDate, false);
assert.equal(keyDates("2027-04-05").afterIstsDate, true);
assert.equal(VALID_TO, "2027-04-09", "120 days from 10.12.2026");
assert.equal(dmrcTerms({ loaDate: "2027-03-15" }).supplyStart, "2028-06-15");

// ---- the money
const m = moneyAtStake(5);
assert.deepEqual([m.emdRs, m.pbgRs, m.netWorthRs], [23.9e7, 59.73e7, 240e7]);
assert.equal(m.cbgRs, 225e7, "450 MU at ₹5.00/kWh");
near(m.delayPerDayRs, (450e6 / 365) * 5 * 1.25 * 1.18, 1, "a day's guaranteed offtake x 1.25, with GST");
assert.equal(m.tenderFeeRs, 23600);
assert.equal(moneyAtStake(null).cbgRs, null);

// ---- the Bid inputs step: the sections in order, each with its card in the step at a glance
const stepSrc = readFileSync(new URL("../web/src/dmrc/BidInputs.jsx", import.meta.url), "utf8");
const order = [...stepSrc.matchAll(/<Section index="([\d.]+)" title=\{<T icon=\{(\w+)\}>([^<]+)<\/T>\}/g)].map((m) => `${m[1]} ${m[3]}`);
assert.deepEqual(order, ["3 What you bid", "3.1 DMRC's load in the solar hours", "3.2 The battery's hours", "3.3 Shortfall in the non-solar hours", "3.4 Energy DMRC does not take", "3.5 Locations", "3.6 Dates", "3.7 Bank guarantees' commission", "3.8 Money at stake"]);
const cards = [...stepSrc.matchAll(/\{ id: "(dmrc-s-\w+)", index: "([\d.]+)"/g)].map((m) => `${m[2]} ${m[1]}`);
assert.deepEqual(cards.map((c) => c.split(" ")[0]), order.map((o) => o.split(" ")[0]), "one card a section, in the sections' order");
for (const c of cards) assert.ok(stepSrc.includes(`<div id="${c.split(" ")[1]}" className="dmrc-anchor">`), `the card ${c} opens a section that is there`);
assert.deepEqual([...stepSrc.matchAll(/<Part letter="(\w)" title="([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`), ["A What the tender buys", "B Plan the energy", "C Where and when", "D Guarantees and money"]);

console.log("ok: DMRC terms, demand, state, sizing request, dates, money, the surplus, GST, guarantee commission and two locations");
