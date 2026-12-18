// SECI Peak Solar tender pack: the documents, the dates, how the bid goes, and the points to raise with
// SECI. Plain JavaScript, importable in Node (tests/engine/test_peak_terms.py checks every quote against
// the PDF page it cites). The bid conditions themselves are in ./terms.js. No amendment has been issued,
// so `changes` is empty.
//
// Pages here are PDF pages (what a link's #page= needs). The RfS PDF has a cover first (152 PDF pages,
// footers "Page 1 of 151" from PDF page 2), so its PDF page is the printed page + 1. The standard PPA
// (83 pages) has no cover: its PDF page is the printed page.
//
// Dates marked `basis: "website"` are from SECI's website as read on 08.12.2026 (tender ID SECI000301),
// not from the tender documents: the RfS leaves them to the NIT on the ISN-ETS portal (Bid Information
// Sheet (J) to (M)). Check the portal before relying on them.

const Q = (doc, page, quote) => ({ doc, page, quote });

export const PACK = {
  id: "seci-peak-solar",
  short: "SECI Peak Solar",
  title: "Selection of Solar Power Developers for assured Peak Supply of 24000 MWh (6000 MW x 4 Hrs.) from ISTS-Connected Solar Projects in India under Tariff-Based Competitive Bidding",
  issuer: "Solar Energy Corporation of India Limited (SECI)",
  rfsNo: "SECI/C&P/IPP/13/0015/26-27",
  rfsDate: "2026-12-07",
  searchCode: "SECI-2026-TN000039",
  tenderId: "SECI000301", // SECI's website only: the documents do not carry it
  websiteAsOf: "2026-12-08",
  tenderedMw: 6000,
  folder: "/tenders/seci-peak-solar/",
  documents: [
    { id: "rfs", kind: "tender", title: "RfS", ref: "RfS No. SECI/C&P/IPP/13/0015/26-27", date: "2026-12-07", file: "RfS.pdf", pages: 152, printedPages: 151, pdfOffset: 1,
      summary: "The tender: 6000 MW of contracted capacity from ISTS-connected solar PV projects with a battery (BESS), each MW delivering 4 MWh a day in the four Peak Hours the Buying Entity picks out of the non-solar hours, under a 25-year PPA with SECI at one fixed tariff. It sets the bid size (50 to 3000 MW a bidder), the final grant of connectivity needed before bidding, the EMD and PBG formulas on the installed solar MW and battery MWh, the eligibility tests, the e-Reverse Auction with the L1 + 2% range, the battery's supply date 12 months and the solar's 18 months from the PPA's Effective Date, the Viability Gap Funding for the battery (Clauses 1.8 and 1.9, Annexures L and M), and the bid formats (Section 7)." },
    { id: "ppa", kind: "agreement", title: "Standard PPA", ref: "Standard Power Purchase Agreement for 24000 MWh Peak Supply (SECI and the SPD)", date: null, file: "Standard-PPA.pdf", pages: 83, printedPages: 83, pdfOffset: 0,
      summary: "The agreement each winner (or its project company) signs with SECI, one per project: the tariff fixed for the whole term (Article 9.1), 25 years from the SCSD, the daily supply of 4,000 kWh per MW in the Buying Entity's four Peak Hours and the penalty of 1.5 times the tariff on a monthly shortfall beyond 10% (Article 4.4.1), up to 5% of the year's energy from green market sources, compensation when the grid or the buyer cannot take the power (Article 4.10), billing, the Letter of Credit and the events of default. Unlike SECI-FDRE-X after its Amendment-01, Articles 6.1.6 to 6.1.11 are in force: the Buying Entity (or its QCA) schedules the Contracted Capacity and may resell surplus power." },
  ],

  changes: [],

  // the dates: from the RfS where it gives one, else from SECI's website (basis: "website")
  schedule: [
    { id: "published", label: "RfS issued", date: "2026-12-07", time: null, status: "done", basis: "rfs",
      note: "The RfS is dated 07.12.2026; SECI's website shows the same publishing date.",
      source: Q("rfs", 3, "SECI/C&P/IPP/13/0015/26-27 dated 07.12.2026") },
    { id: "prebid", label: "Pre-bid meeting", date: "2026-12-16", time: "14:30", status: "upcoming", basis: "website",
      note: "From SECI's website on 08.12.2026 (tender ID SECI000301). The RfS itself gives no date.",
      source: Q("rfs", 4, "Scheduled as per NIT on ISN-ETS portal and/or SECI website.") },
    { id: "onlineDeadline", label: "Online bid submission deadline", date: "2027-01-07", time: "18:00", status: "upcoming", basis: "website",
      note: "From SECI's website on 08.12.2026; the RfS refers to the NIT on the portal. The bid stays valid 12 months from this date and the EMD runs 12 months from it.",
      source: Q("rfs", 4, "As per NIT on ISN-ETS portal") },
    { id: "offlineDeadline", label: "Offline documents (EMD original, pass-phrases) at SECI", date: null, time: null, status: "upcoming", basis: "rfs",
      note: "2 working days after the online deadline (RfS 26.1); SECI's website does not show a separate date.",
      source: Q("rfs", 42, "The 2-day duration will be counted from the date of bid submission.") },
    { id: "technoOpening", label: "Techno-commercial bid opening", date: "2027-01-12", time: "10:00", status: "upcoming", basis: "website",
      note: "From SECI's website on 08.12.2026; the RfS opens bids only after the deadline for the bank guarantee.",
      source: Q("rfs", 55, "Bid opening (online) will be done only after the deadline for submission of Bank Guarantee.") },
    { id: "eRA", label: "e-Reverse Auction", date: null, time: null, status: "not announced", basis: "rfs",
      note: "Not announced. Qualified bidders get an e-mail at least a week before, and the shortlisted ones a system invitation at least two hours before the start (RfS 40.3).",
      source: Q("rfs", 4, "Date and time of e-RA shall be intimated through email.") },
    { id: "vgfCutoff", label: "Battery commissioned for ₹12 lakh/MWh VGF", date: "2028-03-31", time: null, status: "upcoming", basis: "rfs",
      note: "Annexure L: 20 of 100 points for commissioning up to 31.03.2028; up to 30.06.2028, 20 of 80 points (Sr. No. 5, 6 and 7 excluded). The rate printed for the later date is higher; see the queries.",
      source: Q("rfs", 145, "VGF= 12 lakh per MWh") },
    { id: "connectivityBy", label: "Latest start date of connectivity at a substation off the list", date: "2028-12-31", time: null, status: "upcoming", basis: "rfs",
      note: "At a substation outside the preferred list, and at any new Delivery Point, the final grant must give a Start Date of Connectivity on or before 31.12.2028 (RfS 6.3, 7.2).",
      source: Q("rfs", 14, "at the substation being chosen the bidder shall have been granted final grant of connectivity with Start Date of Connectivity on or before 31st December 2028.") },
  ],

  // how the bid goes, from the RfS (PDF pages)
  bidProcess: [
    { step: "Register on the ISN-ETS portal", detail: "Bids are made only on https://www.bharat-electronictender.com; register with M/s Electronic Tender.com and obtain a Class III digital signing certificate (Annexure-A).",
      sources: [Q("rfs", 8, "Interested Bidders have to necessarily register themselves on the portal https://www.bharat-electronictender.com (“ETS portal”)")] },
    { step: "Download the official RfS from the portal", detail: "Only the portal's official copy lets you bid (Tender Search Code SECI-2026-TN000039); amendments and clarifications appear there and prevail over SECI's website.",
      sources: [Q("rfs", 9, "It is mandatory to download official copy of the RfS Document from ISN-ETS bidding portal to participate in the Tender.")] },
    { step: "Pre-bid meeting and clarifications", detail: "On 16.12.2026 at 14:30 (SECI's website). Doubts go by e-mail or through the portal; SECI uploads the compiled answers; no clarification after the bid deadline; at least 7 days to bid after any amendment.",
      sources: [Q("rfs", 46, "A Pre-Bid Meeting shall be held as mentioned in the Bid Information Sheet")] },
    { step: "Hold the final grant of connectivity at the Delivery Point", detail: "Before bidding, the final grant of ISTS connectivity with non-solar hour access (an application is not enough) at the substation named in the Covering Letter, for at least the contracted capacity, in your name or in that of an entity whose connectivity you may use (then with its undertaking, Annexure-K). A substation off the preferred list is accepted if the grant starts by 31.12.2028. The grant goes with Format 7.1.",
      sources: [Q("rfs", 14, "the Bidder should already have final grant of connectivity for non-solar hour access at the Delivery Point quoted in the Format-7.1 Covering Letter.")] },
    { step: "Decide on VGF for the battery", detail: "Score the battery against Annexure L (at least 20 points: domestic content of cells, modules, PCS and the rest) and give the undertaking of Annexure M Format 1 with the bid, or the declaration of Format 3 that you will not claim VGF. VGF does not change the ranking: the tariff you bid stands either way.",
      sources: [Q("rfs", 7, "Central Financial Assistance in the form of Viability Gap Funding (VGF) is envisaged for BESS for the Projects selected under this RfS")] },
    { step: "Pay the RfS cost and the bid processing fee", detail: "₹50,000 + GST and ₹20,000/MW + GST (at most ₹20 lakh + GST), by NEFT/RTGS, receipts uploaded with the bid; MSEs with a UDYAM registration are exempt, from the EMD too.",
      sources: [Q("rfs", 24, "Bids submitted without cost of the RfS document and/or Bid Processing Fee and/or Bank Guarantee/Payment on Order Instrument/ Surety Bond against EMD (including partial submission of any one of the above amounts/instruments), shall be summarily rejected.")] },
    { step: "Submit the bid: two envelopes online, the EMD offline", detail: "By 07.01.2027 18:00 online (SECI's website): the techno-commercial envelope (Formats 7.1 to 7.10, the attachments, Annexure-A signed, Annexure-C filled, the VGF formats) and the financial envelope (7.11, 7.12, one tariff in the electronic form). The original EMD bank guarantee, POI or surety bond and the pass-phrases reach SECI within 2 working days; the instrument must be issued on or before the bid deadline.",
      sources: [Q("rfs", 42, "The Bidders will be required to submit the bank guarantee, either in person or through post, at the office of SECI until the date as on 2 working days after the closing date of bid submission.")] },
    { step: "Techno-commercial evaluation (Step 1)", detail: "Opening on 12.01.2027 at 10:00 (SECI's website), after the EMD deadline; SECI checks eligibility and may ask for clarifications, to be answered within 7 days.",
      sources: [Q("rfs", 55, "Bid opening (online) will be done only after the deadline for submission of Bank Guarantee.")] },
    { step: "Financial bid opening and ranking (Step 2)", detail: "The first-round tariffs of the qualified bidders are ranked L1 upwards; equal tariffs share a rank; 80% of the bid capacity, at most 6000 MW, is the capacity for award, and the highest bidder may be dropped before the auction.",
      sources: [Q("rfs", 55, "In this step evaluations of Techno-Commercially Qualified Bids shall be done based on the “First Round Tariff”, quoted by the Bidder in the Electronic Form of Financial Bid.")] },
    { step: "e-Reverse Auction (Step 3)", detail: "Date not announced. A week's notice by e-mail, 30 minutes with 8-minute extensions, decrements of at least 1 paisa, capacity fixed, green / orange / red zones on screen.",
      sources: [Q("rfs", 56, "The reverse auction for the total tendered capacity shall be conducted on the portal https://www.bharat-electronictender.com, on the day as intimated by SECI to the eligible Bidders.")] },
    { step: "Selection of the winners", detail: "Every bidder within L1 + 2% of the lowest tariff, in tariff order (ties by time stamp), up to the capacity for award; the last winner may get a part, never under 50 MW, and must accept a part of 50% or more of its quoted capacity.",
      sources: [Q("rfs", 59, "The Bidders who fall within the range of (and including) the lowest tariff (L1 tariff) + 2% of the L1 tariff-hereinafter referred to as “the range”- will be declared as Successful Bidders under the RfS")] },
    { step: "Letter of Award", detail: "One LoA per project, to the lead member for a consortium; SECI may annul the process if it finds no buyers or cancel bids for high tariffs; the LoA lapses if SECI has not signed the PPA within 12 months.",
      sources: [Q("rfs", 61, "At the end of selection process, Letters of Award (LoAs) will be issued to the Successful Bidders for each Project.")] },
    { step: "First half of the Success Charges within 30 days of the LoA", detail: "₹1 lakh/MW + taxes on the installed capacity committed (solar MW plus battery MWh), half within 30 days of the LoA; late: ₹1,000/MW a day + GST.",
      sources: [Q("rfs", 31, "1st installment of the Success Charges, i.e. 50% of the above amount shall be paid to SECI within 30 days after issuance of LoA")] },
    { step: "PBG, second half of the Success Charges and documents within 30 days of SECI's invitation", detail: "SECI invites the winners to sign once the PSA is in place. Within 30 days: the PBG (valid to 9 months after the SCSD), the second instalment and the Annexure-H checklist; late: ₹1,000/MW a day + GST, paid in advance.",
      sources: [Q("rfs", 34, "The Bidder shall be required to submit the necessary documents, including the 2nd instalment of Success Charges and PBG as required prior to PPA signing, within 30 days of the above intimation issued by SECI.")] },
    { step: "Sign the PPA; its Effective Date is fixed by the invitation", detail: "One PPA per project with SECI, by you or your SPV (at least 51% yours); the Effective Date is the 15th day after SECI's invitation whatever the day of signing; a completion schedule is submitted first and monthly progress reports follow.",
      sources: [Q("rfs", 34, "Notwithstanding the actual PPA signing date, the Effective Date of the PPA shall be the date as on 15 days after the date of above intimation by SECI.")] },
    { step: "Financial closure 6 months before the SCSD", detail: "100% of the funds tied up, the panels, inverters and battery ordered, documents 14 days before the date; late: ₹100/MW a day + GST in advance, else the PBG is encashed. With the battery's SCSD at 12 months, that is 6 months after the Effective Date.",
      sources: [Q("rfs", 36, "The Projects shall achieve Financial Closure by the date as on 6 months prior to the SCSD/ extended SCSD.")] },
    { step: "SCSD: the battery by month 12", detail: "The full battery capacity starts supplying 12 months from the Effective Date (the SCSD); the PPA runs 25 years from it. Until the solar is ready the battery is charged with bought power, at least 51% renewable; the discharge from non-RE charging beyond 49% earns nothing.",
      sources: [Q("rfs", 21, "The Scheduled Commencement of Supply Date (SCSD) for commissioning of the full capacity of the BESS component of the Project shall be the date as on 12 months from the Effective Date of the PPA.")] },
    { step: "The solar by month 18", detail: "The solar component is commissioned 18 months from the Effective Date. If it is late, the PBG is encashed pro rata and the contracted capacity can be cut to what the solar supports.",
      sources: [Q("rfs", 21, "the corresponding solar component of the Project shall be commissioned by the SPD by the date as on 18 months from the Effective Date of the PPA")] },
    { step: "Claim the VGF", detail: "30% when the battery is commissioned, then 18%, 18%, 18% and 16% one to four years after it, against the auditor's certificate of Annexure M Format 2 and SECI's verification of the points; ₹50,000/MWh less per delay past the cut-off, at most ₹2 lakh/MWh, none beyond 6 months.",
      sources: [Q("rfs", 7, "On Commissioning of Project: 30%")] },
  ],

  clarifications: [],

  // points to raise with SECI: where the documents conflict, are unclear, or leave a date open
  // (page numbers are PDF pages)
  queries: [
    "PPA 6.1.1 (p. 42) makes the SPD entirely responsible for scheduling, while PPA 6.1.8 (p. 43) gives the Buying Entity or its QCA the exclusive right to schedule the Contracted Capacity, and 6.1.7 lets it resell surplus power. SECI-FDRE-X deleted Articles 6.1.6 to 6.1.11 by its Amendment-01; confirm whether they stand in this PPA and, if so, who submits the schedule and who bears the deviation charges on resale.",
    "PPA 6.1.8, 6.1.9 and 6.1.11 (p. 43 to 44) refer to a \"WPD\", which the PPA does not define (it is the term of SECI's wind PPAs). Confirm that it means the SPD.",
    "Annexure L (RfS p. 145) gives VGF of ₹12 lakh/MWh for a battery commissioned up to 31.03.2028 with 20 of 100 points, and ₹15 lakh/MWh up to 30.06.2028 with 20 of 80 points: a higher rate for the later date. Confirm the two rates and the dates they apply to, and how the ₹50,000/MWh reduction for delay (p. 146) applies between them.",
    "RfS 9.2.a (p. 21) sets the battery's SCSD at 12 months and the solar's commissioning at 18 months from the Effective Date, with interim charging at least 51% renewable. Confirm how the interim discharge is billed (at the PPA tariff?), whether the 5% green-market limit of RfS 8.1.e applies in the interim, and how the shortfall penalty is reconciled while the battery runs on bought power.",
    "RfS 3.4 (p. 11) says a battery charged from a source other than solar does not qualify as solar power, while RfS 8.1.e (p. 16) allows up to 5% of the year's energy from green market sources, also to charge the battery. Confirm that the 5% may be non-solar renewable energy.",
    "The bid deadline, the techno-commercial opening and the e-RA date are not in the RfS (Bid Information Sheet (J) to (M), p. 4): the dates used here are those on SECI's website on 08.12.2026, and the model's Effective Date is an assumption until SECI invites the winners to sign (RfS 20.4, p. 34).",
  ],
};

export const docById = Object.fromEntries(PACK.documents.map((d) => [d.id, d]));

/** The href of a quote: the PDF at its page, or null when the document is not provided. */
export function pageHref(quote) {
  const doc = docById[quote.doc];
  return doc?.file ? `${PACK.folder}${doc.file}#page=${quote.page}` : null;
}
