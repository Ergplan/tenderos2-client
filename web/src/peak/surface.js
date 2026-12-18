// The tariff surface the Peak Solar Bid tab draws while HiGHS sizes the plant (the optimizer theatre of
// the Round-the-Clock tab, ../rtc/Theatre.jsx): for each mix of solar MWac and battery MW on a grid,
// the tariff the target equity IRR needs with the best of a few battery durations, from the instant
// What-if dispatch (../whatif/model.js, a rule-based dispatch of every PPA year and the full financial
// model). This tender has no wind, so the second axis is the battery. It is a picture of the design
// space while the LP solves; the bid's numbers come from HiGHS and the Financial model, not from it.
// Plain JavaScript, used by surface.worker.js and checked in Node by tools/check_peak_bid.mjs.
import { runWhatIf, whatIfFromBid } from "../whatif/model.js";
import { peakTerms } from "./bidTerms.js";

const CAP = 20; // ₹/kWh: a mix that needs more is drawn on the plateau, as not worth bidding

const sizeOf = (state, id) => (state.src?.[id]?.capacity?.mode === "fixed" ? Number(state.src[id].capacity.mw) || 0 : null);

/**
 * The grid: solar 0.6–2.4 × the contracted MW in 7 steps (the solar charges the battery and supplies
 * nothing in the peak hours itself: about 0.8 MWac per MW fills 4 hours on a sunny day, more covers
 * cloudy months and sells at night), battery 0.8–1.4 × in 7; durations 4, 4.5 and 5 hours (the bid's
 * duration when it fixes one); a size the bidder fixed is one point.
 */
export function surfaceAxes(state) {
  const mw = state.bid?.baseMw || 100;
  const grid = (id, lo, hi, n) => {
    const fixed = sizeOf(state, id);
    if (fixed !== null) return [fixed];
    return Array.from({ length: n }, (_, i) => Math.round(mw * (lo + ((hi - lo) * i) / (n - 1))));
  };
  const fixedHours = Number(state.src?.bess?.duration) || null;
  return {
    solarGrid: grid("solar", 0.6, 2.4, 7),
    windGrid: grid("bess", 0.8, 1.4, 7), // the second axis: the battery MW
    yKey: "bessMw",
    hoursOptions: fixedHours ? [fixedHours] : [4, 4.5, 5],
    xLabel: "SOLAR  MWac",
    yLabel: "BATTERY  MW",
    zUnit: "₹/kWh",
    missLabel: `above ₹${CAP}`,
  };
}

/** The What-if case every cell starts from: the bid as entered, with no plant yet. */
export function surfaceSeed(state, prices) {
  const terms = peakTerms(state.fdrex, prices);
  return whatIfFromBid({ ...state, lp: { sizes: { solarMw: 0, windMw: 0, bessMw: 0, bessMwh: 0 }, tariff: 9 } }, terms);
}

/** One cell: the cheapest battery duration of the options at this solar and battery MW. */
export function surfaceCell(seed, axes, si, wi, prices) {
  let best = null;
  for (const hours of axes.hoursOptions) {
    const r = runWhatIf({ ...seed, solarMwac: axes.solarGrid[si], windMw: 0, bessMw: axes.windGrid[wi], bessHours: hours }, { prices });
    const z = r.finance.tariffNeeded;
    if (!best || z < best.z) best = { z, verdict: r.verdict, hours };
  }
  const bessMw = axes.windGrid[wi];
  const sizes = { solarMw: axes.solarGrid[si], windMw: 0, bessMw, bessMwh: bessMw * best.hours };
  const feasible = Number.isFinite(best.z) && best.z < CAP && best.verdict !== "fail";
  return { si, wi, sizes, z: feasible ? best.z : null, tariff: best.z, feasible };
}
