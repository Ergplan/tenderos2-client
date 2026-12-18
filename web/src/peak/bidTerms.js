// SECI Peak Solar for the Tender to Bid steps (the Peak Solar Bid tab, PeakBidTab.jsx): the tender's terms
// in the shape the sizing, the finance and the workbook use (web/src/bid/tenderMap.js tenderTerms, as
// the FDRE-X tab's fdrexTerms), from the figures of ./terms.js, each tied there to its clause.
//
// What the tender asks, as the HiGHS sizing sees it (engine/sizing/rtc_lp.py):
//   * supply only in the 4 hours a day the Buying Entity names in the non-solar hours (RfS 8.1),
//     1 MWh per MW in each: the demand is the contracted MW in those hours and nothing elsewhere;
//   * a monthly reconciliation (RfS 8.2): with "Pay the penalty", 10% of the month's energy short is
//     free and the energy short beyond it costs 1.5 x the tariff; with "Meet every month", the whole
//     month's energy is a hard floor;
//   * solar PV with a battery only (RfS 3.1, 3.3, 3.4): no wind; the battery is charged from the solar;
//   * up to 5% of each year's energy may be bought from the green market or a bilateral agreement,
//     supplied directly or through the battery (RfS 8.1.e): priced at the hourly IEX GDAM price plus
//     the charges to the meter;
//   * nothing is injected in the solar hours unless the bidder also holds connectivity for them
//     (connectivity for non-solar-hour access, RfS 7.2): the surplus sale is closed there;
//   * the Payment Security Mechanism, when taken, is ₹0.02/kWh off every bill (RfS 18.4);
//   * the Success Charges, ₹1 lakh per MW of Installed Capacity (solar in MW, battery in MWh) + GST,
//     are part of the project cost (RfS 18.1);
//   * Viability Gap Funding for the battery when claimed (RfS 1.8, Annexure L): a capital grant, 30%
//     at commissioning and 18/18/18/16% over the next four years (the engine's fin.vgf);
//   * the battery supplies from its SCSD at 12 months and the solar follows by 18 months (RfS 9.2.a):
//     when the bidder plans the solar late, the six months' charging power is bought and its cost
//     capitalised with SECI's charges (interimCostCr).
// Plain JavaScript (no JSX), checked in Node by tools/check_peak_bid.mjs.
import { costliestHours } from "../seci/peakPrices.js";
import { DOCUMENTS, RFS, docById, termById } from "./terms.js";
import { TENDER } from "./tender.js";
import { PEAK_BENCHMARKS } from "./marketCase.js";
import { vgfFor } from "./rules.js";

const GST = 0.18;

/** How the 4 hours the buyer names each day are planned for. */
export const PEAK_PLANS = {
  price: { label: "The 4 costliest non-solar hours each day", detail: "Each day, the 4 hours from 18:00 to 06:00 with the highest IEX Day-Ahead prices: the hours a buyer would most likely name", byPrice: true },
  evening: { label: "Evening 18:00–22:00", detail: "Plan on the four evening hours only; a buyer naming later or morning hours would find the plant short", start: 18, hours: 4 },
};

/** What a shortfall means for the sizing (RfS 8.2: reconciled monthly). */
export const SHORTFALL_MODES = {
  penalty: { label: "Pay the penalty beyond 10%", detail: "Each month, 10% of the energy may fall short for free (its revenue is lost); the energy short beyond it costs 1.5 × the tariff. The optimizer weighs it against more plant" },
  hard: { label: "Meet every month in full", detail: "The whole month's peak energy is supplied: no shortfall in any month of any modelled year" },
};

export const NON_SOLAR = { start: 18, end: 6 }; // the model's non-solar hours where GRID-INDIA has not notified the State's (RfS 8.1.a: sunset to sunrise)

export const DEFAULT_SETTINGS = {
  peakPlan: "price",
  shortfall: "penalty",
  ppaDate: null, // the Effective Date of the PPA
  buy: true, // buy green-market / bilateral power within 5% of each year's energy
  buyCharges: 0.3, // ₹/kWh on bought power: exchange fee, transmission charges and losses to the meter
  dayInjection: false, // connectivity for the solar hours too (the tender asks for the non-solar hours only)
  psm: false, // the Payment Security Mechanism (₹0.02/kWh off every bill)
  // Viability Gap Funding for the battery (RfS 1.8, Annexure L)
  vgfClaim: true,
  vgfPoints: 20, // Annexure L points the battery scores (20 needed)
  vgfCommissioning: null, // when the battery is commissioned (blank: its SCSD from the PPA date)
  vgfDelayMonths: 0, // months late past the cut-off
  // the solar: ready with the battery at its SCSD, or at month 18 with six months of bought charging
  solarPlan: "withBattery",
  interimPrice: 4.0, // ₹/kWh for the interim charging power (at least 51% RE), at the meter
};

/** When the solar comes (RfS 9.2.a: the battery's SCSD at 12 months, the solar by 18 months). */
export const SOLAR_PLANS = {
  withBattery: { label: "Solar ready with the battery (month 12)", detail: "The solar is commissioned by the battery's SCSD: the plant runs as sized from the first day of the PPA" },
  month18: { label: "Solar at month 18", detail: "The battery supplies from month 12 on bought charging power (at least 51% RE) for six months; its cost is added to the project cost" },
};

/** The six months' charging power before the solar is ready (₹ cr), when the solar comes at month 18. */
export function interimCostCr(settings, mw, rte = 0.87) {
  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  if (s.solarPlan !== "month18" || !(mw > 0)) return 0;
  const months = TENDER.reCodMonths - TENDER.essScdMonths;
  const mwh = (mw * TENDER.mwhPerMwDay * 365 * (months / 12)) / Math.max(0.5, rte || 0.87); // the charging for the 4 hours a day
  return (mwh * 1000 * Math.max(0, Number(s.interimPrice) || 0)) / 1e7;
}

/** The battery's VGF for the sized plant (₹ cr), or 0 when not claimed or not earned. */
export function vgfOf(settings, sizes) {
  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  const commissioning = s.vgfCommissioning || keyDates(s.ppaDate)?.scsd || null;
  return vgfFor({ claim: s.vgfClaim, points: Number(s.vgfPoints) || 0, commissioning, delayMonths: s.vgfDelayMonths, bessMwh: Math.max(0, sizes?.bessMwh || 0) });
}

/** 1 in every non-solar hour of the year (18:00 to 06:00), else 0. */
export function nonSolarMask({ start, end } = NON_SOLAR) {
  const mask = new Uint8Array(8760);
  for (let t = 0; t < 8760; t += 1) { const h = t % 24; mask[t] = h >= start || h < end ? 1 : 0; }
  return mask;
}

/** The buyer's 4 hours each day under a plan: { mask, picked (the costliest-hours detail) | null, pending }. */
export function supplyHours(settings = DEFAULT_SETTINGS, prices = null) {
  const plan = PEAK_PLANS[settings.peakPlan] || PEAK_PLANS.price;
  if (plan.byPrice) {
    const picked = costliestHours(prices, { picks: TENDER.peakHours, windowStart: NON_SOLAR.start, windowHours: 24 - NON_SOLAR.start + NON_SOLAR.end });
    if (picked) return { mask: picked.mask, picked, pending: false };
    // until the prices are there: the evening hours
    return { ...supplyHours({ ...settings, peakPlan: "evening" }), pending: true };
  }
  const mask = new Uint8Array(8760);
  for (let t = 0; t < 8760; t += 1) { const h = t % 24; mask[t] = h >= plan.start && h < plan.start + plan.hours ? 1 : 0; }
  return { mask, picked: null, pending: false };
}

const addMonths = (iso, n) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return null;
  return new Date(Date.UTC(+m[1], +m[2] - 1 + n, +m[3])).toISOString().slice(0, 10);
};

/** The battery's SCSD, the solar's date, Financial Closure and the latest start, from the PPA's Effective Date (or null). */
export function keyDates(ppaDate) {
  if (!ppaDate) return null;
  const scsd = addMonths(ppaDate, TENDER.scdMonths);
  return { ppa: ppaDate, financialClosure: addMonths(scsd, -TENDER.finCloseMonthsBeforeScd), scsd, solar: addMonths(ppaDate, TENDER.reCodMonths), latestStart: addMonths(scsd, TENDER.delayMonthsMax) };
}

/** EMD, PBG, net worth and Success Charges (₹) on the installed solar MW, wind MW and storage MWh (RfS 16, 17, 36.1, 18.1). */
export function moneyAtStake(sizes) {
  const S = Math.max(0, sizes?.solarMw || 0);
  const W = 0; // no wind in this tender
  const E = Math.max(0, sizes?.bessMwh || 0);
  const lakh = (r) => (r.solarMw * S + r.windMw * W + r.essMwh * E) * 1e5;
  const installed = S + W + E; // the Installed Capacity of RfS 18.1: the RE in MW and the storage in MWh
  return {
    S, W, E, installed,
    emdRs: lakh(TENDER.emdLakh), pbgRs: lakh(TENDER.pbgLakh), netWorthRs: lakh(TENDER.netWorthLakh),
    successRs: installed * TENDER.successChargeLakhPerMw * 1e5 * (1 + GST),
  };
}

/** SECI's charges in the project cost (₹ cr, with GST): Success Charges, the RfS cost and the bid fee (RfS 18.1, Bid Information Sheet F and G). */
export function seciChargesCr(sizes, mw = 0) {
  const fee = Math.min(TENDER.bidFeeLakhPerMw * Math.max(0, mw || 0), TENDER.bidFeeMaxLakh);
  return moneyAtStake(sizes).successRs / 1e7 + ((TENDER.rfsCostLakh + fee) / 100) * (1 + GST);
}

/** A tender term as a provenance chip: label, display, page, quote, document. */
export function prov(id, label = null, display = null) {
  const t = termById[id];
  if (!t) return null;
  return { label: label || t.label, display: display || t.display, page: t.page, quote: t.quote, located: true, doc: docById[t.doc]?.short || t.doc, docId: t.doc, clause: t.clause };
}

/** The workbook's names for the rows Peak Solar fills (web/lib/liveModel.js LABEL_KEYS). */
export const WORKBOOK_LABELS = {
  otherCapex: "SECI's charges (Success Charges, RfS cost, bid fee, with GST)",
  charging: "Power bought (green market, bilateral)",
  chargingNote: "Bought within 5% of each year's energy (RfS 8.1.e), supplied directly or through the storage, at the hourly IEX GDAM price plus the charges to the meter",
  chargingCost: "Power bought (green market, bilateral)",
  pxFees: "PSM discount",
  pxFeesNote: `The Payment Security Mechanism: ₹${TENDER.psmChargeRsPerKwh.toFixed(2)}/kWh off every bill for the whole term (RfS 18.4)`,
  pxFeeCost: "PSM discount",
  blockShort: "Energy short beyond the monthly 10%",
  blockShortNote: "Each month's peak energy not supplied beyond the 10% that is free (RfS 8.2)",
  blockPen: "Monthly shortfall penalty",
  blockPenNote: "1.5 × the tariff on the energy short beyond 10% of the month's requirement (RfS 8.2)",
};

/**
 * The tender's terms for the bid steps, under the bidder's choices. prices (the IEX hourly prices)
 * pick the buyer's hours under "the 4 costliest hours"; until they are there, the evening hours.
 */
export function peakTerms(settings = DEFAULT_SETTINGS, prices = null) {
  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  const hours = supplyHours(s, prices);
  const penalty = s.shortfall !== "hard";
  const dates = keyDates(s.ppaDate);
  const plan = PEAK_PLANS[s.peakPlan] || PEAK_PLANS.price;
  return {
    baseMw: TENDER.totalMw,
    greenshoeMw: null,
    partAllowed: true,
    maxBidMw: TENDER.bidMaxMw,
    minBidMw: TENDER.bidMinMw,
    greenshoeStart: null,
    greenshoeSameTariff: null,
    rules: [{
      id: "peak", label: penalty ? "Peak energy each month (10% free, 1.5 × tariff beyond)" : "Peak energy each month, in full", basis: "monthly", hours: "all", target: 1,
      ...(penalty ? { penaltyMultiple: TENDER.penaltyMultiple, tolerance: TENDER.shortfallTolerance } : {}),
    }],
    // the 4 hours a day the buyer takes: the demand is the contracted MW in them, nothing elsewhere
    supplyMask: hours.mask,
    supplyLabel: `${TENDER.peakHours} hours a day of assured peak supply`,
    peak: { start: plan.start ?? NON_SOLAR.start, hours: TENDER.peakHours, setBy: "Buying Entity", windows: [{ start: "18:00", end: "06:00" }], mask: hours.mask,
      ...(hours.picked ? { picked: hours.picked } : {}), ...(hours.pending ? { pricesPending: true } : {}) },
    peakAny: false,
    peakPlan: s.peakPlan in PEAK_PLANS ? s.peakPlan : "price",
    shortfall: penalty ? "penalty" : "hard",
    // connectivity for the non-solar hours only: no sale in the solar hours unless held for them too
    saleMask: s.dayInjection ? null : nonSolarMask(),
    purchase: { enabled: Boolean(s.buy), maxShare: TENDER.marketShare, market: "GDAM", chargesRsPerKwh: Math.max(0, Number(s.buyCharges) || 0) },
    psmRsPerKwh: s.psm ? TENDER.psmChargeRsPerKwh : 0,
    // SECI's charges, not refunded: the Success Charges on the sized plant, the RfS cost and the bid
    // processing fee, each with GST
    // and, with the solar at month 18, the six months' charging power bought for the battery
    otherCapexCr: (sizes, mw = 0) => seciChargesCr(sizes, mw) + interimCostCr(s, mw),
    // the battery's VGF as a capital grant (the engine's fin.vgf), when claimed and earned
    vgf: (sizes) => {
      const v = vgfOf(s, sizes);
      return v.totalCr > 0 ? { totalCr: v.totalCr, shares: [...TENDER.vgf.shares], rateLakhPerMwh: v.rateLakhPerMwh, reason: v.reason } : null;
    },
    workbookLabels: s.solarPlan === "month18" ? { ...WORKBOOK_LABELS, otherCapex: "SECI's charges (with GST) and the six months' charging power before the solar" } : WORKBOOK_LABELS,
    // RE with storage: solar and wind, the storage mandatory and RE-charged
    permitted: { solar: true, wind: false, hydro: false, biomass: false, thermal: false, bess: true },
    mandatory: { solar: true, bess: true },
    greenMin: null,
    solarMultiple: null,
    sale: "allowed", // outside the buyer's hours, the PPA first (PPA 4.4.1, RfS 8.4)
    // a sale while the day's supply is unfulfilled is a breach, penalised at 1.5 x the day's highest
    // exchange rate on the volume sold (RfS 8.1.f): the plant sells only on days it meets in full
    saleOnMetDays: true,
    // the benchmark inputs this tender fills in where they differ from Tender to Bid's (./marketCase.js)
    benchmarks: PEAK_BENCHMARKS,
    site: null,
    years: TENDER.termYears,
    typicalSeed: null,
    yearsAssumed: false,
    supplyStart: dates?.scsd || null,
    ceiling: null,
    emdPerMw: null, // EMD and PBG are on the installed capacity: see moneyAtStake
    pbgPerMw: null,
    deadline: null,
    dates,
    provenance: {
      capacity: prov("capacityBid", "Bid capacity"),
      maxBid: prov("capacityBid", "Most one bidder may offer"),
      minBid: prov("capacityBid", "Least one bidder may offer"),
      part: prov("capacityAward", "Successful bidders"),
      sources: prov("ess", "Solar with a battery"),
      storage: prov("ess", "Energy storage"),
      "rule.peak": prov("mandate"),
      "peak.hours": prov("fourHours", null, `${plan.label} (the Buying Entity names 4 hours of the non-solar hours each day)`),
      "market.sale": prov("essOtherUse", "Sale outside the buyer's hours"),
      "market.purchase": prov("marketShare"),
      start: prov("scsd", "Supply start (the battery's SCSD)"),
      solar: prov("solarDeadline", "The solar commissioned"),
      vgf: prov("vgfRate", "VGF for the battery"),
      years: prov("term", "PPA term"),
      ceiling: { label: "Ceiling tariff", display: "None stated in the RfS", located: false },
    },
  };
}

/** The tender's identity, for titles and the workbook. */
export const TENDER_ID = {
  name: "SECI Peak Solar",
  seedKey: "seci-peak-solar",
  result: {
    values: {
      "core.identity.tender_number": RFS.number,
      "core.identity.issuing_agency": "Solar Energy Corporation of India (SECI)",
      "core.identity.title": "Assured peak supply of 24000 MWh a day (6000 MW × 4 hours) from ISTS-connected solar projects with BESS",
      "core.identity.tender_type_as_stated": "Assured peak supply from solar with BESS",
    },
  },
};

export { DOCUMENTS, RFS, TENDER };
