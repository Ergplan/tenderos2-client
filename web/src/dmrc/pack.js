// DMRC ORE/01 tender pack: the document, the dates, how the bid goes, the bid formats, and the points
// to raise with DMRC. Plain JavaScript, importable in Node (tools/check_dmrc_content.mjs checks every
// quote against the PDF page it cites). The bid conditions themselves are in ./terms.js.
//
// One document has been provided: the RfS (224 pages; the printed page numbers are the PDF's). Its
// Section 8 (the BOQ / pricing document) is a separate Excel sheet and its Section 10 (the PPA) a
// separate document; neither is in the PDF. No addendum or corrigendum has been provided, so `changes`
// is empty.

const Q = (page, quote) => ({ doc: "rfs", page, quote });

export const PACK = {
  id: "dmrc-ore-01",
  short: "DMRC ORE/01",
  title: "Supply of RE Power from ISTS Connected Generating Plant comprising of Solar PV System along with Co-Located Battery Energy Storage System (BESS), under Competitive Bidding",
  issuer: "Delhi Metro Rail Corporation Limited (DMRC)",
  rfsNo: "ORE/01",
  rfsDate: "2026-11-19",
  portal: "https://eprocure.gov.in/eprocure/app",
  folder: "/tenders/dmrc-ore-01/",
  documents: [
    { id: "rfs", kind: "tender", title: "RfS", ref: "Contract Package ORE/01", date: "2026-11-19", file: "RfS.pdf", pages: 224, printedPages: 224, pdfOffset: 0,
      summary: "The tender: DMRC buys 500 MU of renewable energy a year for 25 years at one fixed tariff from an ISTS-connected plant of solar PV with a co-located battery, anywhere in India: 250 MU in the solar hours against its hourly load (Annexure F) and 250 MU in the non-solar hours through the battery (685 MWh a day, up to 150 MW). The developer guarantees 475 MU a year and pays 1.5 × the tariff on any shortfall. One winner, by the lowest tariff in an e-reverse auction. Sections 1 to 7 and 9 and Annexures A to F are in this PDF." },
    { id: "boq", kind: "tender", title: "Section 8: BOQ / Pricing Document", ref: "Separate Excel sheet on the portal", date: null, file: null, pages: null,
      summary: "The financial bid: the fixed tariff in ₹/kWh for the 25 years. It is uploaded on the portal as an Excel sheet and has not been provided here.",
      note: "RfS p. 118: “Provided in separate excel sheet.”" },
    { id: "ppa", kind: "agreement", title: "Section 10: Power Purchase Agreement", ref: "Separate document", date: null, file: null, pages: null,
      summary: "The agreement the winner (or its project company) signs with DMRC. It prevails over the RfS and defines the generation shortfall, the procurement shortfall, payment, Change in Law and termination. It has not been provided here.",
      note: "RfS p. 198: “Provided as a separate document.”" },
  ],

  changes: [],

  // the dates of the Bid Information Sheet (RfS p. 3 to 8)
  schedule: [
    { id: "published", label: "Tender documents on sale", date: "2026-11-19", time: null, basis: "rfs",
      note: "On the CPP portal, from 19.11.2026 to 10.12.2026, 15:00; registration on the portal is needed to download them.",
      source: Q(5, "From 19.11.2026 to 10.12.2026 (up to 1500 hrs.)") },
    { id: "prebid", label: "Pre-bid meeting", date: "2026-11-26", time: "11:00", basis: "rfs",
      note: "In person at Metro Bhawan, New Delhi; at most two people for each bidder, named by 25.11.2026, 11:00.",
      source: Q(7, "26.11.2026 at 1100 hrs.") },
    { id: "clarifications", label: "Last date for seeking clarifications", date: "2026-11-27", time: "17:00", basis: "rfs",
      note: "By e-mail to DMRC's contracts office or on the portal; later queries are not acknowledged.",
      source: Q(6, "27.11.2026 upto 1700 hrs.") },
    { id: "addendum", label: "Last date for an addendum", date: "2026-12-01", time: null, basis: "rfs",
      note: "DMRC issues any addendum by this date.",
      source: Q(7, "Last date of issuing addendum (if any)") },
    { id: "submissionStart", label: "Online submission opens", date: "2026-12-03", time: "09:00", basis: "rfs",
      note: "On the CPP portal.",
      source: Q(7, "Tender submission start date: 03.12.2026 (0900 hrs).") },
    { id: "onlineDeadline", label: "Bid submission deadline; EMD in original at DMRC", date: "2026-12-10", time: "15:00", basis: "rfs",
      note: "The online bid and, at Metro Bhawan, the tender security in original, both by 15:00. The bid stays valid 120 days from this date (to 09.04.2027); an EMD by bank guarantee or FDR runs 45 days longer (the RfS prints 03.05.2027; 165 days end on 24.05.2027).",
      source: Q(7, "Tender submission end date: 10.12.2026 (1500 hrs).") },
    { id: "technoOpening", label: "Technical bid opening", date: "2026-12-11", time: "15:00", basis: "rfs",
      note: "Online, and at Metro Bhawan for the bidders who attend.",
      source: Q(7, "11.12.2026 at 1500 hrs.") },
    { id: "financialOpening", label: "Financial bid opening", date: null, time: null, basis: "rfs",
      note: "Told later, to the bidders who qualify technically.",
      source: Q(7, "Will be informed later on after the evaluation of Technical Bid") },
    { id: "eRA", label: "e-Reverse Auction", date: null, time: null, basis: "rfs",
      note: "Told later, by e-mail and SMS, after the financial bids are opened.",
      source: Q(8, "Will be informed later on after the opening of Financial Bid.") },
    { id: "istsDate", label: "Supply to start by, for the ISTS waiver", date: "2028-06-30", time: null, basis: "rfs",
      note: "A start after 30.06.2028 costs the higher delay penalty and, if DMRC loses the ISTS waiver, ₹0.85/kWh off the tariff for the whole term. With the SCSD 15 months from the LoA, the LoA must come by 30.03.2027 for the SCSD itself to fall on or before this date.",
      source: Q(36, "the tariff for the entire term of PPA will be reduced by Rs. 0.85 per unit") },
  ],

  // how the bid goes, from the RfS
  bidProcess: [
    { step: "Register on the CPP portal and download the RfS", detail: "Bids are made only on https://eprocure.gov.in/eprocure/app, with a digital signature; addenda and clarifications appear there.",
      sources: [Q(16, "Interested bidders will have to necessarily register themselves on the e-tendering portal")] },
    { step: "Pre-bid meeting and clarifications", detail: "The meeting on 26.11.2026 at 11:00 at Metro Bhawan; written queries by 27.11.2026, 17:00, by e-mail or on the portal.",
      sources: [Q(7, "The Pre-bid meeting shall be conducted physically at 7th Floor Conference Room, ‘A’ wing, Metro Bhawan, Fire Brigade Lane, New Delhi-110001.")] },
    { step: "Design the project for DMRC's load", detail: "Solar for the hourly load of Annexure F in the solar hours and for charging the battery; the battery for 685 MWh a day delivered after its losses, full by 17:00; connectivity for 150 MW. The design goes in Format 9.1 and its Appendix-I undertaking.",
      sources: [Q(23, "Bidder shall design the project at its own and submit the indicative details of the Project under Format 9.1")] },
    { step: "Choose the location and the ISTS substation", detail: "Anywhere in India, at most 2 locations (each 40% to 60% of the capacity), at 220 kV or above; the substation must be due by the SCSD or 30.06.2028, whichever is earlier. Declared in Format 9.1.",
      sources: [Q(26, "The Bidders are free to choose the ISTS substations for Interconnection of the Project to the Grid on a pan-India basis.")] },
    { step: "Pay the tender fee and furnish the EMD", detail: "₹20,000 + GST by RTGS / NEFT / IMPS, and the EMD of ₹23.9 crore, from the bidder's own account; a bank guarantee on the SFMS platform or an FDR is given in original at Metro Bhawan by 10.12.2026, 15:00.",
      sources: [Q(17, "Bid proposals received without the prescribed Cost of RfS document and / or EMD will be rejected.")] },
    { step: "Submit the bid online: technical and financial packages", detail: "By 10.12.2026, 15:00: the technical package (Formats 9.1 to 9.20 as they apply, with the proofs of experience and the audited accounts of FY 2025-26) and the financial package (the BOQ of Section 8 with the fixed tariff, and Format 9.18). No deviation is allowed.",
      sources: [Q(87, "Bidder is to ensure compliance of all provisions of the Bid Document and submit their Bid accordingly.")] },
    { step: "Technical evaluation (Step 1)", detail: "Opened on 11.12.2026 at 15:00, after the fee and the EMD are checked; DMRC may ask for clarifications through the portal.",
      sources: [Q(85, "The Technical Package submitted online of only those bidders will be opened by DMRC whose Bids are received as per Bid submission deadline")] },
    { step: "Financial bid opening (Step 2)", detail: "Only for the technically qualified bids; the lowest tariff is shown on the portal and normally becomes the auction's start price.",
      sources: [Q(88, "The financial Bid of the bidders shall be opened online and the initial L1 price received during Financial opening shall be displayed on online e-Tendering portal.")] },
    { step: "e-Reverse Auction (Step 3)", detail: "On the CPP portal; the highest bidder is left out when 5 or more qualify; steps of at least 1 paisa and at most 40% below the current price; a bid in the last 10 minutes extends the auction by 15.",
      sources: [Q(88, "Only those bidders whose price bid has been opened by the Tender Inviting Authority shall be eligible to participate in Reverse process.")] },
    { step: "The lowest tariff wins; price confirmation in 7 days", detail: "One successful bidder, at the lowest tariff of the auction; it confirms the price by letter within 7 days. DMRC may cancel if the tariff is high; there is no negotiation.",
      sources: [Q(89, "The bidder who shall quote the L1 price during the e-Reverse Auction process, shall be declared the Successful Bidder.")] },
    { step: "Letter of Award, accepted within 7 days", detail: "Issued within the bid's validity; one copy returned “Accepted Unconditionally” within 7 days. Every date after it counts from the LoA.",
      sources: [Q(90, "The “Letter of Award / Acceptance (LOA)” will be sent in duplicate to the successful Bidder")] },
    { step: "PBG of ₹59.73 crore within 30 days of the LoA", detail: "Before the PPA; later it bears 15% a year + GST from the LoA's date, and after 60 days DMRC may rescind the LoA. The EMD comes back once the PBG is verified and the PPA signed.",
      sources: [Q(49, "PBG shall be submitted to the DMRC within 30 days from the date of issuance of Letter of Award (LoA)")] },
    { step: "Sign the PPA within 60 days of the LoA", detail: "By the bidder or its project company (at least 51% the bidder's until one year after the SCSD), with the documents of Annexure E.",
      sources: [Q(56, "Signing of Power Purchase Agreement (PPA) (within 60 days from the date of issue of LOA)")] },
    { step: "CTU connectivity within 6 months, approvals within 9 months of the PPA", detail: "Each milestone missed costs ₹3 lakh a day + GST, waived if supply starts by the SCSD. The location or delivery point may be changed, with DMRC's consent, within 3 months of the LoA.",
      sources: [Q(56, "Obtaining CTU Connectivity from the concerned authority (within 6 months from the date of PPA)")] },
    { step: "Start supply by the SCSD: 15 months from the LoA", detail: "The whole project commissioned; late, a day's guaranteed offtake at the tariff × 1.25 for each day (× 1.50 more beyond 30.06.2028); after 9 months DMRC may terminate.",
      sources: [Q(35, "Scheduled Commencement of Supply Date (SCSD) which is 15 months from the date of issue of LoA.")] },
    { step: "Contract Bank Guarantee within 45 days of commissioning", detail: "One year of the guaranteed offtake at the tariff (450 MU × tariff), valid 3 years and renewed every 3 years to the end of the PPA; the PBG is then released.",
      sources: [Q(49, "The SPD shall submit a Contract Bank Guarantee to the User for the tenure of the PPA within 45 days from commissioning of plant")] },
  ],

  // the bid formats of Section 9 (RfS p. 119 to 197), in the order of the RfS
  formats: [
    { no: "9.1", title: "Covering letter, with the project's location, capacity and substation; Appendix-I: the design undertaking (p. 126)", page: 120, pack: "Technical" },
    { no: "9.2", title: "Bank guarantee for the tender security (EMD)", page: 128, pack: "Technical", when: "EMD by bank guarantee" },
    { no: "9.2A", title: "Letter for issuance of an FDR by the bank", page: 134, pack: "Technical", when: "EMD by FDR" },
    { no: "9.2B", title: "Undertaking on encashment or forfeiture of the EMD", page: 136, pack: "Technical", when: "JV / consortium" },
    { no: "9.3", title: "General information of the bidder", page: 137, pack: "Technical" },
    { no: "9.3A", title: "Power of attorney", page: 141, pack: "Technical", when: "Bidding company" },
    { no: "9.3B", title: "Power of attorney in favour of the lead member", page: 144, pack: "Technical", when: "Consortium" },
    { no: "9.4", title: "Board resolutions", page: 148, pack: "Technical" },
    { no: "9.5", title: "Consortium agreement", page: 151, pack: "Technical", when: "Consortium" },
    { no: "9.6", title: "Financial requirement: net worth and liquidity, certified by a chartered accountant", page: 159, pack: "Technical" },
    { no: "9.7", title: "Undertaking: not a defaulter, not blacklisted", page: 167, pack: "Technical" },
    { no: "9.8", title: "Disclosure", page: 168, pack: "Technical" },
    { no: "9.8A", title: "Declaration on procurement from land-border countries", page: 171, pack: "Technical" },
    { no: "9.9", title: "Declaration of the proposed technology tie-up", page: 173, pack: "Technical" },
    { no: "9.10", title: "Undertaking on corrupt and fraudulent practice", page: 175, pack: "Technical" },
    { no: "9.11", title: "Copyright undertaking", page: 176, pack: "Technical" },
    { no: "9.12", title: "Undertaking: not banned from business", page: 178, pack: "Technical" },
    { no: "9.13", title: "Not used", page: 180, pack: null },
    { no: "9.14", title: "Undertaking of financial stability", page: 181, pack: "Technical" },
    { no: "9.15", title: "Undertaking: not on a defaulter's list", page: 182, pack: "Technical" },
    { no: "9.16", title: "Undertaking on the downloaded tender document", page: 183, pack: "Technical" },
    { no: "9.17", title: "Bank account for the refund of the EMD", page: 185, pack: "Technical", when: "EMD by draft, cheque or bank transfer" },
    { no: "9.18", title: "Covering letter for the financial bid", page: 187, pack: "Financial" },
    { no: "9.19", title: "Performance Bank Guarantee and Contract Bank Guarantee", page: 189, pack: "After the LoA" },
    { no: "9.20", title: "Details of work executed (the experience claimed), with an affiliate's board resolution where used", page: 195, pack: "Technical" },
  ],

  clarifications: [],

  // points to raise with DMRC: where the RfS conflicts, is unclear, or leaves something open
  queries: [
    "The PPA (Section 10, p. 198) is “Provided as a separate document”, while clause 21.1 (p. 53) says a copy of the standard PPA is part of the RfS. The PPA prevails over the RfS (3.7, p. 20) and defines the Generation shortfall and the Procurement shortfall (6.2 Note ii, p. 23): confirm where it is published.",
    "“Solar Hours” and “Non-Solar Hours” are not defined in Section 6 (p. 91 to 102), though the offtake, the guarantees and the penalties are counted separately for each (9.4, p. 33). Annexure F (p. 224) shows up to 100 MW until 17:00 and up to 150 MW from 17:00, and clause 6.2 (p. 23) asks for the battery to be full by 17:00: confirm that Solar Hours are 06:00 to 17:00 throughout the year.",
    "Annexure F (p. 224) gives each hour's load as a range (for example 48-69 MW). From 06:00 to 17:00 the lower figures come to about 259 MU a year and the upper to about 328 MU, against an offtake of 250 MU in the Solar Hours (6.1, p. 22): confirm which figure the design is to follow and how DMRC schedules within 250 MU.",
    "Annexure F (p. 224), 21:00-22:00, December, Weekend, prints “124-117”, the larger figure first: confirm the range.",
    "Annexure F (p. 224) shows a load from 17:00 to 24:00 that comes to about 296 to 352 MU a year, against 250 MU through the battery (685 MWh a day; 6.1 and 6.2, p. 22). Confirm that the battery supplies no more than 685 MWh on any day, and how short notice DMRC gives of the hours (9.1, p. 32: “on a daily basis”).",
    "From 00:00 to 06:00 Annexure F prints “As per availability of balance BESS Power”. Confirm whether energy the battery supplies after midnight counts toward the 250 MU of the Non-Solar Hours and is paid at the tariff.",
    "DMRC guarantees an offtake of 200 MU in the Solar Hours (AGEO; 6.1, p. 22) while the SPD guarantees a generation of 225 MU (AGG) and DMRC “will be obliged to buy power only up to the Annual Guaranteed Energy Offtake” (21.6, p. 55). Confirm what the SPD may do with the energy between 200 and 250 MU that DMRC does not schedule, and that energy offered but not scheduled counts toward the AGG.",
    "DMRC has the first right to energy above 500 MU at 60% of the tariff (9.1, p. 32). Confirm that the SPD may sell to a third party or on an exchange whatever DMRC does not take, in the Solar Hours as well, and on what notice DMRC exercises its right.",
    "The delay penalty rises, and the tariff falls by ₹0.85/kWh for the whole term, when supply starts after 30.06.2028 (10.5.5, p. 36), while the SCSD is 15 months from the LoA (10.5.1, p. 35). Confirm what applies if the LoA is issued after 30.03.2027, so that the SCSD itself falls after 30.06.2028.",
    "The Contract Bank Guarantee is “1 Year x AGEO x Applicable PPA Tariff” (19.2, p. 50): 450 MU at the tariff, some ₹225 crore at ₹5.00/kWh, renewed for 25 years. Confirm the amount, and whether it reduces over the term.",
    "Clause 4 (p. 21) passes any VGF or subsidy for the battery into the tariff “similar to a Change in Law event”. Confirm the mechanism (the PPA's) and whether the tariff is reduced by the full benefit.",
    "The Bid Information Sheet (p. 4) asks for the tender security to be valid “120 days + 45 days (i.e. 03.05.2027)” from the submission end date. Counted from 10.12.2026, 165 days end on 24.05.2027: confirm the date the guarantee must run to.",
    "The RfS's own dates are in the past for a bid prepared now: submission closed on 10.12.2026 and the technical bids were opened on 11.12.2026 (Bid Information Sheet, p. 7). Check the CPP portal for a corrigendum extending the dates before relying on them.",
  ],
};

export const docById = Object.fromEntries(PACK.documents.map((d) => [d.id, d]));

/** The href of a quote: the PDF at its page, or null when the document is not provided. */
export function pageHref(quote) {
  const doc = docById[quote.doc];
  return doc?.file ? `${PACK.folder}${doc.file}#page=${quote.page}` : null;
}
