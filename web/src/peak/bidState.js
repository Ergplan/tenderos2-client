// The Peak Solar Bid tab's state (PeakBidTab.jsx): the Tender to Bid state with this tender, what a new
// bid starts from, a saved bid read back, and the view of it the bid forms read. Plain JavaScript,
// used in Node by tools/check_peak_bid.mjs.
// The tender's own choices live under `fdrex` (the name the FDRE-X tab uses for the same settings), so
// the shared Arena and What-if read them as they read FDRE-X's; `tenderKind: "peak"` tells them apart.
import { defaultBidState, defaultLosses, mergeBidState } from "../bid/model.js";
import { DEFAULT_SETTINGS, TENDER_ID } from "./bidTerms.js";

export const STEP_IDS = ["documents", "conditions", "bid", "sources", "financeInputs", "size", "finance", "whatif", "arena", "forms"];

/** The Peak Solar bid when nothing is entered: the Tender to Bid state with this tender, 100 MW, solar and the battery on. */
export function defaultPeakBidState() {
  const base = defaultBidState();
  return {
    ...base,
    step: "documents",
    tender: TENDER_ID,
    tenderKind: "peak",
    bid: { baseMw: 100, greenshoe: false },
    sources: { ...Object.fromEntries(Object.keys(base.sources).map((k) => [k, false])), solar: true, bess: true },
    market: { ...base.market, sell: true, source: "GDAM" },
    fdrex: { ...DEFAULT_SETTINGS },
    losses: defaultLosses(), // to the billing meter, each technology's transformer included
    forms: {},
    formsReview: {},
    letters: {},
    signed: {},
    clarifications: {},
  };
}

/** A saved bid (this browser's, or one opened from the library) as the tab's state. */
export function fromSaved(saved) {
  if (!saved || saved.version !== 4 || (saved.tenderKind && saved.tenderKind !== "peak")) return defaultPeakBidState();
  const merged = mergeBidState(saved);
  return {
    ...merged,
    tender: TENDER_ID,
    tenderKind: "peak",
    sources: { ...merged.sources, wind: false, hydro: false, biomass: false, thermal: false, solar: true, bess: true }, // solar with a battery only (RfS 3)
    step: STEP_IDS.includes(saved.step) ? saved.step : "documents",
    fdrex: { ...DEFAULT_SETTINGS, ...(saved.fdrex || {}) },
    losses: saved.losses ? { ...defaultLosses(), ...saved.losses } : defaultLosses(),
    forms: saved.forms || {},
    formsReview: saved.formsReview || {},
    letters: saved.letters || {},
    signed: saved.signed || {},
    clarifications: saved.clarifications || {},
  };
}

/**
 * The bid forms (BidForms.jsx, forms.js, formats.js) read the bid as the FDRE-X model named it: the contracted MW, the Effective Date, the storage per contracted MW, the sizes and the PSM.
 * This gives them that view of this tab's bid and its sized plant.
 */
export function formsView(state) {
  const X = state.bid.baseMw || 0;
  const s = state.lp?.sizes || {};
  return {
    ...state,
    inputs: {
      contractedMw: state.bid.baseMw,
      effectiveDate: state.fdrex?.ppaDate || null,
      solarMw: s.solarMw ?? null,
      windMw: 0,
      essMwPerMw: X > 0 && s.bessMw != null ? s.bessMw / X : null,
      essMwhPerMw: X > 0 && s.bessMwh != null ? s.bessMwh / X : null,
      extraEssMwhPerMw: 0,
      psm: Boolean(state.fdrex?.psm),
      gstRate: 0.18,
    },
  };
}

