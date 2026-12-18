// The Peak Solar tender's dates and amounts for the bid formats and forms: the key dates from the PPA's
// Effective Date (the battery's SCSD at 12 months, the solar's at 18), and the bid securities, SECI's
// charges and the eligibility thresholds on the installed solar MW and battery MWh. Plain JavaScript.
import { TENDER } from "./tender.js";

const DAY_MS = 86400000;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
export const parseDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
export const fmtDate = (t) => new Date(t).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
export const addDays = (t, n) => t + n * DAY_MS;
export function addMonths(t, n) {
  const d = new Date(t);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(d.getUTCDate(), last));
}

/** The tender's dates for an Effective Date (each from a quoted term). */
export function keyDates(effectiveDate) {
  const ed = parseDate(effectiveDate);
  const scd = addMonths(ed, TENDER.essScdMonths); // the battery's SCSD (RfS 9.2.a)
  const loa = addDays(ed, -TENDER.loaToEdDays); // SECI's intimation to sign the PPA (RfS 20.4.ii)
  return {
    loa,
    docsDue: addDays(loa, TENDER.docsDueDays), // PBG, the 2nd instalment of the Success Charges, documents (RfS 20.4.i)
    ed,
    finClose: addMonths(scd, -TENDER.finCloseMonthsBeforeScd),
    scd,
    lastWithPenalty: addMonths(scd, TENDER.delayMonthsMax),
    pbgUntil: addMonths(scd, TENDER.pbgAfterScdMonths), // PBG validity (RfS 17.1)
    reDeadline: addMonths(ed, TENDER.reCodMonths), // the solar commissioned (RfS 9.2.a)
    extraUntil: addMonths(ed, TENDER.extraMarketMonths),
    end: addMonths(scd, TENDER.termYears * 12),
  };
}

/**
 * What the RfS asks of a bid for this plant (₹ crore): the bid securities and SECI's charges, from the
 * installed solar MW and battery MWh, and the eligibility thresholds (RfS 16, 17.1, 18.1, 36).
 */
export function rfsAmounts(inputs) {
  const X = isNum(inputs.contractedMw) ? inputs.contractedMw : 0;
  const cap = { solarMw: inputs.solarMw || 0, windMw: 0, essMwh: X * ((inputs.essMwhPerMw || TENDER.essHoursMin) + (inputs.extraEssMwhPerMw || 0)) };
  const installedMw = cap.solarMw + cap.essMwh; // RfS 18.1: the battery counted in MWh
  const lakh = (rates) => Object.keys(rates).reduce((a, k) => a + rates[k] * cap[k], 0);
  const gst = isNum(inputs.gstRate) ? inputs.gstRate : 0;
  const rfsCost = TENDER.rfsCostLakh / 100;
  const bidFee = Math.min(TENDER.bidFeeLakhPerMw * X, TENDER.bidFeeMaxLakh) / 100;
  const cac = (TENDER.cacLakhPerMw * installedMw) / 100;
  return {
    ...cap, installedMw,
    emdCr: lakh(TENDER.emdLakh) / 100,
    pbgCr: lakh(TENDER.pbgLakh) / 100,
    rfsCostCr: rfsCost, bidFeeCr: bidFee, cacCr: cac, gst,
    seciChargesCr: (rfsCost + bidFee + cac) * (1 + gst),
    netWorthCr: lakh(TENDER.netWorthLakh) / 100,
    turnoverCr: (TENDER.turnoverLakhPerMw * X) / 100,
    pbditCr: (TENDER.pbditLakhPerMw * X) / 100,
    lineOfCreditCr: (TENDER.lineOfCreditLakhPerMw * X) / 100,
  };
}

/**
 * The battery's Viability Gap Funding (RfS 1.8, Annexure L): the rate for a commissioning date and the
 * points scored, less ₹50,000/MWh for each delay past the cut-off (at most ₹2 lakh/MWh), none beyond
 * 6 months late. Returns { rateLakhPerMwh, totalCr, reason } for the battery's MWh.
 *   claim: false declines VGF (Annexure M Format 3).
 *   delayMonths: months past the cut-off the battery is commissioned (0 when on time); each started
 *   month is read as one delay step (Annexure L states the cut, not its period: see the query).
 */
export function vgfFor({ claim = true, points = 0, commissioning = null, delayMonths = 0, bessMwh = 0 } = {}) {
  const v = TENDER.vgf;
  const none = (reason) => ({ rateLakhPerMwh: 0, totalCr: 0, reason });
  if (!claim) return none("Not claimed (Annexure M Format 3)");
  if (!(bessMwh > 0)) return none("No battery sized yet");
  const late = commissioning && commissioning > v.cutoff;
  if (late && commissioning > v.lateCutoff) return none(`Commissioned after ${v.lateCutoff}: past both cut-offs`);
  const needed = v.minPoints;
  if (!(points >= needed)) return none(`${points || 0} points: at least ${needed} of ${late ? v.latePoints : v.maxPoints} needed`);
  const d = Math.max(0, Math.ceil(Number(delayMonths) || 0));
  if (d > v.delayMaxMonths) return none(`More than ${v.delayMaxMonths} months late: no VGF`);
  const base = late ? v.lateRateLakhPerMwh : v.rateLakhPerMwh;
  const cut = Math.min(v.delayCutMaxLakhPerMwh, d * v.delayCutLakhPerMwh);
  const rate = Math.max(0, base - cut);
  return { rateLakhPerMwh: rate, totalCr: (rate * bessMwh) / 100, reason: `₹${base} lakh/MWh${cut ? ` less ₹${cut} lakh/MWh for delay` : ""}, commissioned ${late ? `by ${v.lateCutoff}` : `by ${v.cutoff}`}` };
}
