// DMRC ORE/01 bid forms: the particulars the bidder fills in once and the checks of the bid against
// the tender's conditions. Modelled on the Peak Solar file (../peak/forms.js), whose exports it
// keeps where they apply. The forms read the tab's own state: state.forms (the particulars, and a
// format's own blanks as "<format>.<key>"), state.quoteTariff (the tariff the bidder will quote),
// state.lp.sizes (the sized plant) and state.dmrc (the Letter of Award's date, the two locations).
// Plain JavaScript, checked in Node by tools/check_dmrc_forms.mjs.
import { DOCUMENTS, RFS, TENDER, docById, termById } from "./terms.js";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const fmtDate = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join(".") : "–");
const addDays = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const addMonths = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, d)).toISOString().slice(0, 10);
};

/** How the tender security may be paid (RfS 18.2, Bid Information Sheet), each with the formats it brings. */
export const INSTRUMENTS = {
  emd: [
    ["bg", "Bank Guarantee (Format 9.2)"],
    ["fdr", "Fixed Deposit Receipt (Format 9.2A)"],
    ["transfer", "RTGS / NEFT / IMPS (refund account: Format 9.17)"],
    ["draft", "Demand Draft / Pay Order / Banker's Cheque (refund account: Format 9.17)"],
  ],
};

/** The 45 days the tender security runs beyond the bid's validity (Bid Information Sheet). */
export const EMD_EXTRA_DAYS = 45;
/**
 * The date the Bid Information Sheet prints for it ("120 days + 45 days (i.e. 03.05.2027)", p. 4).
 * Counted from the submission end date of 10.12.2026, 120 + 45 days come to 24.05.2027: the two
 * differ, so a guarantee to the printed date is flagged, and one to the counted date passes.
 */
export const EMD_VALID_PRINTED = "2027-05-03";
/** The experience of clause 35.1: MWp of solar or MWh of battery storage, in the last 7 years. */
export const EXPERIENCE = { solarMwp: 20, bessMwh: 20, years: 7 };

/** The particulars of the bid forms, in the order they are filled. `when(forms, state)` shows a field only where it applies. */
export const FORM_FIELDS = [
  { key: "bidder", group: "Bidder", label: "Bidder's legal name", type: "text", required: true },
  { key: "bidderType", group: "Bidder", label: "Bidding as", type: "select", options: [["company", "Single company"], ["consortium", "JV / Consortium"]], required: true },
  { key: "legalStatus", group: "Bidder", label: "Legal status (Format 9.3)", type: "select", options: [["private", "Private Limited Company"], ["public", "Public Limited Company"], ["jv", "Joint Venture"], ["consortium", "Consortium"]], required: true, hint: "Proprietorships, partnerships, trusts, NGOs and LLPs may not bid (RfS 34.4)" },
  { key: "leadMember", group: "Bidder", label: "Lead member (JV / Consortium)", type: "text", when: (f) => f.bidderType === "consortium", required: true },
  { key: "address", group: "Bidder", label: "Registered office", type: "textarea", required: true },
  { key: "contact", group: "Bidder", label: "Contact person", type: "text", required: true },
  { key: "email", group: "Bidder", label: "Email", type: "email", required: true },
  { key: "phone", group: "Bidder", label: "Phone", type: "text", required: true },
  { key: "signatory", group: "Signing", label: "Authorised signatory (name, designation)", type: "text", required: true, hint: "Signs the formats under the power of attorney (Format 9.3A or 9.3B) and the board resolution (Format 9.4)" },
  { key: "letterDate", group: "Signing", label: "Date on the letters", type: "date", required: true },
  { key: "place", group: "Signing", label: "Place", type: "text", required: true },
  { key: "bidDeadline", group: "Offer", label: "Last date of bid submission", type: "date", required: true, hint: "10.12.2026 in the RfS's Bid Information Sheet; check the CPP portal for a corrigendum. The bid stays valid 120 days from it and the tender security 45 days more" },
  { key: "emdForm", group: "Offer", label: "Tender security (EMD) paid by", type: "select", options: INSTRUMENTS.emd, required: true, hint: "INR 23.9 crore, from the bidder's own account (RfS 18); a bank guarantee on the SFMS platform or an FDR is handed in at DMRC in original" },
  { key: "site", group: "Project", label: "Project location(s) (village, tehsil, district, state)", type: "textarea", required: true, hint: "At most 2 locations, each with 40% to 60% of the capacity (RfS 7.1); with two, one per line" },
  { key: "substation", group: "Project", label: "ISTS substation(s) and interconnection point", type: "textarea", required: true, hint: "At 220 kV or above; due for commissioning by the SCSD or 30.06.2028, whichever is earlier (RfS 8.4); with two locations, one per line" },
  { key: "solarDayMw", group: "Project", label: "Solar capacity declared for daytime power (MW)", type: "number", step: 1, required: true, hint: "Formats 9.1 and 9.9 ask for the solar in two parts: for daytime power and for charging the battery. The rest of the sized solar is declared as for charging" },
  { key: "netWorthCr", group: "Eligibility", label: "Net worth at the end of FY 2025-26 (₹ cr)", type: "number", step: 0.01, required: true, hint: "Of the bidder, with the affiliates whose finances it uses; a consortium's by each member's participation (RfS 36.1, 36.8)" },
  { key: "liquidityRoute", group: "Eligibility", label: "Liquidity shown through", type: "select", options: [["turnover", "Annual turnover (RfS 36.2)"], ["pbdit", "PBDIT (RfS 36.2)"], ["loc", "Line of credit sanction letter (RfS 36.2)"]], required: true },
  { key: "turnoverCr", group: "Eligibility", label: "Annual turnover in FY 2025-26, other income excluded (₹ cr)", type: "number", step: 0.01, when: (f) => f.liquidityRoute === "turnover", required: true },
  { key: "pbditCr", group: "Eligibility", label: "PBDIT, other and exceptional income excluded (₹ cr)", type: "number", step: 0.01, when: (f) => f.liquidityRoute === "pbdit", required: true },
  { key: "lineOfCreditCr", group: "Eligibility", label: "Line of credit committed (₹ cr)", type: "number", step: 0.01, when: (f) => f.liquidityRoute === "loc", required: true },
  { key: "affiliateUsed", group: "Eligibility", label: "An Affiliate's finances or experience used", type: "select", options: [["no", "No"], ["yes", "Yes"]], required: true, hint: "With the Affiliate's board resolutions, as annexures to Formats 9.6 and 9.20 (RfS 35.1, 36.3)" },
  { key: "experienceRoute", group: "Eligibility", label: "Experience claimed (RfS 35.1)", type: "select", options: [["solar", "Ground-mounted grid-interactive solar project of 20 MWp or more"], ["bess", "Grid-interactive battery storage project of 20 MWh or more"], ["agency", "Renewable Energy Implementing Agency for solar designated by MNRE"]], required: true },
  { key: "experienceProject", group: "Eligibility", label: "The project claimed: name, nature and scope of work", type: "textarea", when: (f) => f.experienceRoute !== "agency", required: true },
  { key: "experienceCapacity", group: "Eligibility", label: "Its capacity (MWp of solar, or MWh of storage)", type: "number", step: 0.1, when: (f) => f.experienceRoute === "solar" || f.experienceRoute === "bess", required: true },
  { key: "experienceDate", group: "Eligibility", label: "Its date of completion / commissioning", type: "date", when: (f) => f.experienceRoute === "solar" || f.experienceRoute === "bess", required: true },
  { key: "experienceRole", group: "Eligibility", label: "Worked as", type: "select", options: [["epc", "EPC Contractor"], ["integrator", "Integrator"], ["aggregator", "Aggregator"], ["developer", "Developer"]], when: (f) => f.experienceRoute !== "agency", required: true },
  { key: "experienceShare", group: "Eligibility", label: "Participation in that work (%)", type: "number", step: 1, when: (f) => f.experienceRoute !== "agency", required: true, hint: "100 for a work done alone; in a JV or consortium, the bidder's share: the capacity counts in that proportion (RfS 35.1)" },
];

/** The fields shown for these answers (a consortium adds the lead member; each route its own figures). */
export function visibleFields(forms = {}, state = null) {
  return FORM_FIELDS.filter((f) => !f.when || f.when(forms, state));
}

/** Required fields still empty. */
export function formIssues(state) {
  const f = state.forms || {};
  return visibleFields(f, state).filter((x) => x.required && (f[x.key] === undefined || f[x.key] === null || f[x.key] === "")).map((x) => x.label);
}

/** A tender term as a provenance chip (web/src/bid/RequirementsStep.jsx SourceChip): label, page, quote, document. */
export function termProv(id) {
  const t = termById[id];
  if (!t) return null;
  const doc = docById[t.doc];
  return { label: t.label, display: t.display, page: t.page, quote: t.quote, located: true, doc: t.doc, docTitle: doc?.title || t.doc };
}

/** The sized plant and the bid's own figures, as the forms read them (null where not yet known). */
export function bidOf(state) {
  const s = state.lp?.sizes || null;
  const d = state.dmrc || {};
  const split = Boolean(d.split);
  const share = split ? Math.min(TENDER.locationShare[1], Math.max(TENDER.locationShare[0], isNum(d.splitShare) ? d.splitShare : 0.5)) : 1;
  const tariff = isNum(state.quoteTariff) && state.quoteTariff > 0 ? state.quoteTariff : null;
  return {
    solarMw: s && isNum(s.solarMw) ? s.solarMw : null,
    bessMw: s && isNum(s.bessMw) ? s.bessMw : null,
    bessMwh: s && isNum(s.bessMwh) ? s.bessMwh : null,
    tariff,
    split,
    shares: split ? [share, 1 - share] : [1],
    loaDate: d.loaDate || null,
    emdRs: TENDER.emdCr * 1e7,
    pbgRs: TENDER.pbgCr * 1e7,
    cbgRs: tariff ? Math.round(TENDER.ageoMu * 1e6 * tariff) : null, // 1 year x AGEO x tariff (RfS 19.2)
  };
}

const lines = (text) => String(text || "").split("\n").map((l) => l.trim()).filter(Boolean);

/**
 * Each check of the bid against the tender: { id, label, status: ok | bad | warn | todo, detail,
 * condition (term id in ./terms.js) }. model: { bid } with the tariff the target IRR needs, when the
 * financial model has run.
 */
export function bidChecks(state, model = null) {
  const f = state.forms || {};
  const b = bidOf(state);
  const out = [];
  const add = (row) => out.push(row);
  const sp = state.quoteTariff;
  const twoDecimals = isNum(sp) && Math.abs(sp * 100 - Math.round(sp * 100)) < 1e-9;
  const target = model?.bid ?? null;
  add({ id: "tariff", label: "Tariff to quote (the BOQ of Section 8)", condition: "tariffBasis",
    status: !isNum(sp) || sp <= 0 ? "todo" : !twoDecimals ? "bad" : target !== null && sp < target - 1e-9 ? "warn" : "ok",
    detail: !isNum(sp) || sp <= 0 ? "Enter the tariff you will quote (Financial model): it goes only in the BOQ on the portal, not in any format"
      : !twoDecimals ? `₹${sp}/kWh: quote two decimals only; digits beyond the second are ignored, not rounded`
        : `₹${sp.toFixed(2)}/kWh, one fixed tariff for the ${TENDER.termYears} years, entered only in the BOQ on the CPP portal${target !== null ? (sp < target - 1e-9 ? `; below the ₹${target.toFixed(2)} your target IRR needs` : `; your target IRR needs ₹${target.toFixed(2)}`) : ""}` });
  add({ id: "plant", label: "Project capacity declared (Formats 9.1 and 9.9)", condition: "undertaking",
    status: b.solarMw === null ? "todo" : !isNum(f.solarDayMw) ? "todo" : f.solarDayMw > b.solarMw + 1e-9 || f.solarDayMw < 0 ? "bad" : "ok",
    detail: b.solarMw === null ? "Size the plant (Size): the formats declare the solar and the battery"
      : !isNum(f.solarDayMw) ? `Solar ${Math.round(b.solarMw)} MW, battery ${Math.round(b.bessMw || 0)} MW / ${Math.round(b.bessMwh || 0)} MWh; say how much of the solar is declared for daytime power`
        : f.solarDayMw > b.solarMw + 1e-9 || f.solarDayMw < 0 ? `The solar for daytime power (${f.solarDayMw} MW) cannot be more than the sized solar (${Math.round(b.solarMw)} MW)`
          : `Solar ${Math.round(f.solarDayMw)} MW for daytime power and ${Math.round(b.solarMw - f.solarDayMw)} MW for charging the battery; battery ${Math.round(b.bessMw || 0)} MW / ${Math.round(b.bessMwh || 0)} MWh, single discharge cycle. Clauses 6.1 and 6.2 prevail over these figures (Appendix-I)` });
  add({ id: "battery", label: "Battery for 685 MWh a day", condition: "bessDaily",
    status: b.bessMwh === null ? "todo" : b.bessMwh >= TENDER.bessMwhPerDay - 1e-9 && (b.bessMw || 0) >= TENDER.maxMw - 1e-9 ? "ok" : "warn",
    detail: b.bessMwh === null ? "Size the plant (Size)"
      : `${Math.round(b.bessMw || 0)} MW / ${Math.round(b.bessMwh)} MWh against ${TENDER.bessMwhPerDay} MWh delivered a day at up to ${TENDER.maxMw} MW, after the charging and discharging losses and the degradation${b.bessMwh >= TENDER.bessMwhPerDay - 1e-9 && (b.bessMw || 0) >= TENDER.maxMw - 1e-9 ? "" : `: below ${TENDER.maxMw} MW or ${TENDER.bessMwhPerDay} MWh the battery alone cannot deliver the cycle the RfS states`}` });
  const sites = lines(f.site);
  const subs = lines(f.substation);
  const want = b.split ? 2 : 1;
  const shareOk = b.shares.every((x) => x >= TENDER.locationShare[0] - 1e-9 && x <= TENDER.locationShare[1] + 1e-9);
  add({ id: "locations", label: b.split ? "Two locations, each 40% to 60%" : "Location and delivery point", condition: b.split ? "locationShare" : "locations",
    status: !sites.length || !subs.length ? "todo" : sites.length > TENDER.maxLocations ? "bad" : b.split && !shareOk ? "bad" : sites.length !== want || subs.length < want ? "warn" : "ok",
    detail: !sites.length || !subs.length ? "Name the project location(s) and the ISTS substation(s)"
      : sites.length > TENDER.maxLocations ? `${sites.length} locations named: the RfS allows at most ${TENDER.maxLocations}`
        : b.split ? `${b.shares.map((x, i) => `Location ${i + 1}: ${Math.round(x * 100)}%${b.solarMw !== null ? ` (${Math.round(b.solarMw * x)} MW solar, ${Math.round((b.bessMwh || 0) * x)} MWh)` : ""}`).join("; ")}; each between ${Math.round(TENDER.locationShare[0] * 100)}% and ${Math.round(TENDER.locationShare[1] * 100)}% of the solar and the battery${sites.length !== want || subs.length < want ? ". The bid plans on two locations (Bid inputs): name both, and a substation for each, one per line" : `: ${sites.join(" / ")}`}`
          : `${sites.join(" / ")}; ${subs.join(" / ")}${sites.length !== want ? ". Two locations are named but the bid plans on one (Bid inputs)" : ""}; one delivery point at ${TENDER.minVoltageKv} kV or above on the ISTS` });
  add({ id: "emd", label: "Tender security (EMD) to furnish", condition: "emd",
    status: f.emdForm ? "ok" : "todo",
    detail: `₹${TENDER.emdCr.toFixed(2)} crore, from the bidder's own account${f.emdForm ? `, by ${INSTRUMENTS.emd.find(([k]) => k === f.emdForm)?.[1] || f.emdForm}` : "; choose how it is paid: bank guarantee, FDR, transfer or draft"}` });
  const needValid = f.bidDeadline ? addDays(f.bidDeadline, TENDER.validityDays + EMD_EXTRA_DAYS) : null;
  const emdValid = f.emdForm === "bg" ? f["9.1.emdValidUpTo"] || f["9.2.validTill"] || null : f.emdForm === "fdr" ? f["9.2A.validTill"] || null : null;
  const instrument = f.emdForm === "bg" || f.emdForm === "fdr";
  // the RfS's own deadline: its printed date is earlier than its own count of days
  const printed = f.bidDeadline === TENDER.bidDeadline && needValid > EMD_VALID_PRINTED ? EMD_VALID_PRINTED : null;
  add({ id: "emdValidity", label: "Tender security validity", condition: "emdValidity",
    status: !f.bidDeadline || !f.emdForm ? "todo" : !instrument ? "ok" : !emdValid ? "todo" : emdValid >= needValid ? "ok" : printed && emdValid >= printed ? "warn" : "bad",
    detail: !f.bidDeadline ? `Enter the last date of bid submission: a bank guarantee or FDR runs ${TENDER.validityDays} + ${EMD_EXTRA_DAYS} days from it`
      : !f.emdForm ? "Choose how the tender security is paid"
        : !instrument ? "Paid by transfer or draft: no validity to keep; it is refunded to the account of Format 9.17"
          : `${TENDER.validityDays} + ${EMD_EXTRA_DAYS} days from ${fmtDate(f.bidDeadline)}: valid to at least ${fmtDate(needValid)}${printed ? `. The Bid Information Sheet prints ${fmtDate(printed)} for the same 120 + 45 days: the two differ, so take the later date or ask DMRC` : ""}${emdValid ? `; yours to ${fmtDate(emdValid)}` : ` (fill the validity in Format ${f.emdForm === "bg" ? "9.1 or 9.2" : "9.2A"})`}` });
  add({ id: "networth", label: "Net worth", condition: "netWorth",
    status: !isNum(f.netWorthCr) ? "todo" : f.netWorthCr >= TENDER.netWorthCr - 1e-9 ? "ok" : "bad",
    detail: `Need ₹${TENDER.netWorthCr.toFixed(2)} cr at the end of FY 2025-26${isNum(f.netWorthCr) ? `; you show ₹${f.netWorthCr.toFixed(2)} cr` : ""}` });
  const route = f.liquidityRoute;
  const liq = route === "turnover" ? { have: f.turnoverCr, need: TENDER.turnoverCr, label: "annual turnover", term: "turnover" }
    : route === "pbdit" ? { have: f.pbditCr, need: TENDER.pbditCr, label: "PBDIT", term: "pbdit" }
      : route === "loc" ? { have: f.lineOfCreditCr, need: TENDER.lineOfCreditCr, label: "line of credit", term: "lineOfCredit" } : null;
  add({ id: "liquidity", label: "Liquidity (one of three)", condition: liq?.term || "turnover",
    status: !liq || !isNum(liq.have) ? "todo" : liq.have >= liq.need - 1e-9 ? "ok" : "bad",
    detail: !liq ? `Choose the route: turnover ₹${TENDER.turnoverCr} cr, PBDIT ₹${TENDER.pbditCr} cr or a line of credit of ₹${TENDER.lineOfCreditCr} cr`
      : `${liq.label}: need ₹${liq.need.toFixed(2)} cr${isNum(liq.have) ? `; you show ₹${liq.have.toFixed(2)} cr` : ""}` });
  const exp = f.experienceRoute;
  const share = isNum(f.experienceShare) ? Math.min(100, Math.max(0, f.experienceShare)) / 100 : null;
  const counted = isNum(f.experienceCapacity) && share !== null ? f.experienceCapacity * share : null;
  const since = f.bidDeadline ? addMonths(f.bidDeadline, -12 * EXPERIENCE.years) : null;
  const needCap = exp === "bess" ? EXPERIENCE.bessMwh : EXPERIENCE.solarMwp;
  const unit = exp === "bess" ? "MWh" : "MWp";
  const recent = !f.experienceDate || !since ? null : f.experienceDate >= since && f.experienceDate <= f.bidDeadline;
  add({ id: "experience", label: "Experience (minimum eligibility)", condition: exp === "solar" ? "technicalSolar" : "technicalBess",
    status: !exp ? "todo" : exp === "agency" ? "ok" : counted === null || recent === null ? "todo" : counted >= needCap - 1e-9 && recent ? "ok" : "bad",
    detail: !exp ? `Choose the experience claimed: one solar project of ${EXPERIENCE.solarMwp} MWp or one battery storage project of ${EXPERIENCE.bessMwh} MWh in the last ${EXPERIENCE.years} years, or the MNRE designation`
      : exp === "agency" ? "A Renewable Energy Implementing Agency for solar designated by MNRE: enclose the proof of the designation"
        : counted === null || recent === null ? `Enter the project's capacity, its date of commissioning, your participation and the last date of bid submission: ${needCap} ${unit} or more, within ${EXPERIENCE.years} years`
          : `${f.experienceCapacity} ${unit} at ${Math.round(share * 100)}% participation counts as ${(Math.round(counted * 10) / 10)} ${unit} (need ${needCap}); commissioned ${fmtDate(f.experienceDate)}${recent ? "" : `, outside the ${EXPERIENCE.years} years to ${fmtDate(f.bidDeadline)}`}${f.bidderType === "consortium" ? "; for a JV / Consortium it is the Lead Member's" : ""}` });
  add({ id: "affiliate", label: "Affiliate's finances or experience", condition: "affiliateFinance",
    status: !f.affiliateUsed ? "todo" : "ok",
    detail: !f.affiliateUsed ? "Say whether an Affiliate's finances or experience are used"
      : f.affiliateUsed === "yes" ? "Used: enclose the Affiliate's board resolutions with Formats 9.6 and 9.20, and the evidence of the relationship; without them the bid is non-responsive"
        : "Not used: the bidder qualifies on its own" });
  add({ id: "validity", label: "Bid validity", condition: "validity",
    status: f.bidDeadline ? "ok" : "todo",
    detail: f.bidDeadline ? `${TENDER.validityDays} days from ${fmtDate(f.bidDeadline)}: to ${fmtDate(addDays(f.bidDeadline, TENDER.validityDays))}; the tariff in the LoA holds until the PPA is signed` : "Enter the last date of bid submission" });
  add({ id: "pbg", label: "After the award: PBG and CBG", condition: "pbg", status: "ok",
    detail: `PBG ₹${TENDER.pbgCr.toFixed(2)} crore within ${TENDER.pbgDaysFromLoa} days of the LoA${b.loaDate ? ` (by ${fmtDate(addDays(b.loaDate, TENDER.pbgDaysFromLoa))})` : ""}, before the PPA; then the Contract Bank Guarantee within ${TENDER.cbgDaysFromCod} days of commissioning${b.cbgRs ? `: ₹${(b.cbgRs / 1e7).toFixed(2)} crore at ₹${b.tariff.toFixed(2)}/kWh` : ": one year's guaranteed offtake at the tariff"}; both on Format 9.19` });
  add({ id: "dates", label: "Commencement of supply", condition: "scsd", status: b.loaDate ? "ok" : "todo",
    detail: b.loaDate ? `${TENDER.scsdMonths} months from the Letter of Award of ${fmtDate(b.loaDate)}: by ${fmtDate(addMonths(b.loaDate, TENDER.scsdMonths))}; the PPA within ${TENDER.ppaDaysFromLoa} days, by ${fmtDate(addDays(b.loaDate, TENDER.ppaDaysFromLoa))}` : "Enter the Letter of Award's date (Bid inputs): the Covering Letter confirms supply within the deadline" });
  return out;
}

/** The tender, for file names and titles. */
export const TENDER_LABEL = { short: "DMRC ORE/01", title: RFS.title, rfsNo: RFS.number, issuer: RFS.issuer, documents: DOCUMENTS.map((d) => d.title) };

/** The forms read the tab's state as it is: kept for the tabs that pass a view of their state. */
export const formsView = (state) => state;
