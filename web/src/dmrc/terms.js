// DMRC ORE/01: supply of RE power to Delhi Metro Rail Corporation (DMRC) from an ISTS-connected
// generating plant of solar PV with a co-located battery (BESS), 500 MU a year for 25 years at one
// fixed tariff. Every term below is taken from the RfS (the only document issued so far: its Section 8,
// the BOQ, is a separate Excel sheet and its Section 10, the PPA, a separate document, neither in the
// PDF). Each term cites its clause and page and quotes it word for word (tools/check_dmrc_content.mjs
// checks every quote against its page; the PDF is in web/public/tenders/dmrc-ore-01/).
// Pages are the page numbers printed on the document ("P a g e | 22"), which are the PDF's own.
// Where the RfS pulls two ways the term is marked "conflict" and its `flag` says what differs.

export const DOCUMENTS = [
  { id: "rfs", title: "RfS No. ORE/01 dated 19.11.2026", short: "RfS", pages: 224, pdfOffset: 0, file: "RfS.pdf" },
];

export const RFS = {
  number: "ORE/01",
  date: "19.11.2026",
  title: "Supply of RE Power from ISTS Connected Generating Plant comprising of Solar PV System along with Co-Located Battery Energy Storage System (BESS), under Competitive Bidding",
  issuer: "Delhi Metro Rail Corporation Limited (DMRC)",
  portal: "https://eprocure.gov.in/eprocure/app",
};

// The numbers the model applies, each tied to the term that states it.
export const TENDER = {
  aeoMu: 500, // RfS 6.1: Annual Energy Offtake
  aeoSolarMu: 250,
  aeoNightMu: 250,
  ageoMu: 450, // RfS 6.1: Annual Guaranteed Energy Offtake (DMRC's)
  ageoSolarMu: 200,
  ageoNightMu: 250,
  aggMu: 475, // RfS 6.1: Annual Guaranteed Energy Generation (the SPD's)
  aggSolarMu: 225,
  aggNightMu: 250,
  bessMwhPerDay: 685, // RfS 6.2: 150 MW x 4 hours + 85 MW x 1 hour, one discharge cycle
  maxMw: 150, // RfS 6.2: 150 MW (max.); connectivity for a load of 150 MW
  chargedByHour: 17, // RfS 6.2: the battery fully charged by 17:00
  gnareMw: 99, // RfS 8.9: DMRC's present GNARE
  penaltyMultiple: 1.5, // RfS 9.2: shortfall x 1.5 x tariff (+ GST)
  excessTariffShare: 0.6, // RfS 9.1: DMRC's first right on energy above the AEO, at 60% of the tariff
  termYears: 25, // RfS 21.2
  scsdMonths: 15, // RfS 10.5.1: from the Letter of Award
  delayMonthsMax: 9, // RfS 10.5.3
  ppaDaysFromLoa: 60, // RfS 22 (i)
  pbgDaysFromLoa: 30, // RfS 19.1
  pbgRescindDays: 60, // RfS 19.1
  connectivityMonthsFromPpa: 6, // RfS 22 (ii)
  approvalsMonthsFromPpa: 9, // RfS 22 (iii)
  locationChangeMonths: 3, // RfS 8.5
  istsDate: "2028-06-30", // RfS 8.4, 10.5.5: the date the ISTS waiver turns on
  delayMultiple: 1.25, // RfS 10.5.5 (a)
  delayMultipleBeyond: 1.5, // RfS 10.5.5 (b)
  tariffCutRsPerKwh: 0.85, // RfS 10.5.5: if the ISTS waiver is lost
  milestonePenaltyRsPerDay: 300000, // RfS 23.2
  emdCr: 23.9, // RfS 18.1
  pbgCr: 59.73, // RfS 19.1
  cbgDaysFromCod: 45, // RfS 19.2
  tenderFeeRs: 20000, // Bid Information Sheet, + GST
  netWorthCr: 240, // RfS 36.1
  turnoverCr: 137.33, // RfS 36.2
  pbditCr: 27.47,
  lineOfCreditCr: 34.33,
  validityDays: 120, // Bid Information Sheet
  bidDeadline: "2026-12-10",
  maxLocations: 2, // RfS 7.1
  locationShare: [0.4, 0.6],
  minVoltageKv: 220,
  eraDecrementRs: 0.01, // Section 7
  spvShareMin: 0.51, // RfS 24.5
};

const T = (id, group, label, display, clause, page, quote, extra = {}) => ({ id, group, label, display, doc: "rfs", clause, page, quote, ...extra });

export const TERMS = [
  // ---- Scheme and bid
  T("quantum", "Scheme and bid", "What DMRC buys", "500 MU of renewable energy a year, for its connections in Delhi, Uttar Pradesh and Haryana", "1.5", 15,
    "DMRC invites proposal for the selection of Bidders for the procurement of 500 MUs of renewable energy from developers for its electricity connections in Delhi, Uttar Pradesh, and Haryana."),
  T("consumption", "Scheme and bid", "DMRC's consumption", "About 1,234 MU a year (FY 2025-26), rising to about 1,525 MU with Phase IV", "1.2", 14,
    "With an approximate consumption of 1,234 million units (MU) of electricity annually (FY2025-26), Delhi Metro is one of the largest energy-intensive mass transit systems in the country."),
  T("reShare", "Scheme and bid", "Why", "To take the renewable share of DMRC's power from 33% to more than 50%", "1.4", 14,
    "For increasing share of RE power from 33% to greater than 50% in DMRC’s power portfolio"),
  T("scope", "Scheme and bid", "The project", "An ISTS-connected plant of solar PV with a co-located battery, anywhere in India, with its line to the delivery point, at the developer's cost", "3.1", 19,
    "the SPD shall be required to set up an ISTS connected RE generating plant comprising of Solar PV system along with co-located Battery Energy Storage System (BESS) anywhere in India"),
  T("existing", "Scheme and bid", "Existing projects", "A project already commissioned or under construction, with untied capacity, may bid", "3.1", 19,
    "Bidders who have already commissioned or are in process of constructing such Projects and have untied capacity may also participate under this RfS."),
  T("procedure", "Scheme and bid", "Bidding procedure", "Single stage, two envelopes (technical and financial), then an e-reverse auction", "2.1", 16,
    "A Single Stage, Two-Envelope Bidding Procedure followed by eReverse auction will be adopted"),
  T("portal", "Scheme and bid", "Portal", "The Central Public Procurement portal, eprocure.gov.in; registration is necessary", "2.2", 16,
    "Interested bidders will have to necessarily register themselves on the e-tendering portal https://eprocure.gov.in/eprocure/app (“CPP portal”)"),
  T("spv", "Scheme and bid", "Who signs the PPA", "The successful bidder or a project company (SPV) it forms: the Solar Power Developer (SPD); DMRC is the User", "1.9", 15,
    "The Successful Bidder may form a Special Purpose Vehicle (SPV) or Company required to supply power to DMRC which will be referred as Solar Power Developer (SPD)"),
  T("zeroDeviation", "Scheme and bid", "Deviations", "None: a bid with any deviation is liable to be rejected", "39", 87,
    "This is a ZERO Deviation Bidding Process."),
  T("validity", "Scheme and bid", "Bid validity", "120 days from the last date of submission (to 09.04.2027)", "Bid Information Sheet", 8,
    "120 days from the last date of submission of tender"),
  T("precedence", "Scheme and bid", "Which document prevails", "The PPA, then the LoA, then the pre- and post-bid proceedings, then the RfS", "3.7", 20,
    "For any conflict in scope of work / conditions, priority of documents will be as follows"),
  T("ppaCopy", "Scheme and bid", "The PPA", "DMRC signs a PPA with the SPD; the RfS says a copy of the standard PPA is part of it", "21.1", 53,
    "A copy of standard PPA to be executed is the part of this RfS document.",
    { status: "conflict", badge: "Not in the RfS", flag: "Section 10 (p. 198) says the PPA is “Provided as a separate document”, and it is not in the RfS PDF. The PPA prevails over the RfS (3.7) and defines the shortfall, the procurement shortfall and the payment terms: get it from the portal before bidding." }),
  T("ppaSeparate", "Scheme and bid", "Section 10: the PPA", "A separate document, not in the RfS PDF", "Section 10", 198,
    "Provided as a separate document."),

  // ---- Eligibility
  T("bidderForm", "Eligibility", "Who may bid", "A company, a joint venture or a bidding consortium (a foreign company too)", "34.1", 73,
    "The Bidder shall be a Company or Joint Venture or Bidding Consortium as defined."),
  T("notEligible", "Eligibility", "Who may not", "Proprietorships, partnerships, trusts, NGOs and LLPs, alone or in a consortium", "34.4", 76,
    "Proprietorships, Partnerships, Trusts, NGOs, and Limited Liability Partnership (LLPs) are not eligible for participation on an individual basis or as a part of a Consortium."),
  T("landBorder", "Eligibility", "Land-border countries", "A bidder from a country sharing a land border with India must be registered with the Competent Authority (Formats 9.8 and 9.8A)", "34.4", 74,
    "Any Bidder from a country which shares a land border with India will be eligible to bid in this tender only if the bidder is registered with the Competent Authority"),
  T("notDefaulter", "Eligibility", "No default, no blacklisting", "Neither the bidder nor an affiliate is a defaulter to a lender or barred by a government agency (Format 9.7)", "34.7", 77,
    "As on the bid submission deadline, the Bidder or any of its Affiliates should not be a defaulter to any lender."),
  T("technicalSolar", "Eligibility", "Experience: solar", "One ground-mounted grid-interactive solar project of 20 MWp or more, completed in the last 7 years, as EPC contractor, integrator, aggregator or developer; or", "35.1 (i)", 77,
    "Has successfully completed and commissioned atleast one Ground mounted Grid interactive Solar Power Project of capacity of 20 MWp or"),
  T("technicalBess", "Eligibility", "Experience: storage", "One grid-interactive battery storage project of 20 MWh or more in the last 7 years; or a Renewable Energy Implementing Agency for solar designated by MNRE", "35.1 (ii)", 78,
    "Has successfully completed and commissioned atleast one Grid interactive Battery Energy Storage Systems Project of capacity of 20MWh or more as an EPC Contractor / Integrator / Aggregator / Developer in the last 7 years as on the bid submission deadline."),
  T("leadMember", "Eligibility", "Consortium", "The lead member meets the experience criterion", "35.1", 78,
    "If the Bidder is a JV or Consortium, Lead Member has to fulfill the minimum eligibility criteria."),
  T("affiliateCredentials", "Eligibility", "An affiliate's experience", "May be used, with the board resolutions of Format 9.20", "35.1", 78,
    "For meeting minimum eligibility criteria, Bidder/Lead member is permitted to use credentials of their Affiliate with requisite Board Resolutions as defined under Format 9.20."),
  T("netWorth", "Eligibility", "Net worth", "At least ₹240 crore on 31.03.2026", "36.1", 80,
    "The Net-Worth of the Bidder should be equal to or greater than INR 240 Crores (Indian Rupees Two Hundred Forty Crores), as on the last date of previous Financial Year, i.e. FY 2025-26."),
  T("turnover", "Eligibility", "Liquidity: turnover", "One of three: an annual turnover of at least ₹137.33 crore in FY 2025-26 (other income not counted); or", "36.2", 81,
    "A minimum annual turnover of INR 137.33 Crores (Indian Rupees One Hundred Thirty Seven Crores and Thirty Three Lakhs) during the previous financial year, 2025-26."),
  T("pbdit", "Eligibility", "Liquidity: PBDIT", "PBDIT of at least ₹27.47 crore, without other and exceptional income; or", "36.2", 81,
    "Internal resource generation capability, in the form of Profit Before Depreciation Interest and Taxes (PBDIT) excluding other and exceptional income for a minimum amount of INR 27.47 Crores"),
  T("lineOfCredit", "Eligibility", "Liquidity: line of credit", "A lender's in-principle sanction of a line of credit of at least ₹34.33 crore for the project's working capital", "36.2", 81,
    "committing a Line of Credit for a minimum amount of INR 34.33 Crores"),
  T("affiliateFinance", "Eligibility", "An affiliate's finances", "May be used for the net worth and the liquidity, with the affiliate's board resolution to fund the equity and the guarantees", "36.3", 82,
    "The Bidder may seek qualification on the basis of financial capability of its Affiliate(s) for the purpose of meeting the qualification requirements as per Clauses 36.1 and 36.2 above."),
  T("consortiumFinance", "Eligibility", "Consortium finances", "Weighted by each member's percentage participation", "36.8", 84,
    "the financial requirement (both the Net-Worth and Liquidity requirements) to be met by the Consortium shall be based on the percentage participation of each Member."),
  T("verification", "Eligibility", "Credentials verified", "The L1 bidder's credentials are sent to its clients for verification", "35.2", 79,
    "The Credentials of L-1 bidder (discovered through eReverse Auction) shall be sent for verification and certification to the concerned Client(s)/ Authority."),

  // ---- Auction
  T("tariffBasis", "Auction", "The quote", "₹/kWh to two decimals; further digits are ignored, not rounded (2.337 counts as 2.33)", "5.2", 21,
    "The tariff has to be quoted in Indian Rupee per kWh up to two places of decimal only."),
  T("fixed25", "Auction", "One fixed tariff", "A single fixed tariff for the whole 25 years, in the BOQ of the financial package", "5.3", 21,
    "The Bidder is required to quote the ‘Fixed tariff (in Rs./kWh)’ as mentioned above in BOQ / Pricing Document of Section 8 in the ‘Financial Package’ of the RfS Document for the entire Term of 25 Years."),
  T("startPrice", "Auction", "Auction start price", "Normally the lowest tariff of the financial bids; DMRC may change it", "41.3", 88,
    "The initial L1 price received during Financial bid opening would normally be used as eReverse Auction Start Price"),
  T("h1", "Auction", "Highest bidder out", "The highest bidder does not enter the auction, when at least 5 bidders qualify", "41.2", 88,
    "the H1 bidder(s) whose quote is highest during tender will not be allowed to participate as per H1 elimination policy (H1 Elimination Policy is applicable only when minimum 5 Bidders are Qualified)."),
  T("decrement", "Auction", "Bid steps", "At least 1 paisa a step; at most 40% below the current price in one step", "Section 7, 7.8", 112,
    "Max Seal % for eReverse Auction is 40% with minimum bid decrement value of Rs. 0.01 (One Paise)"),
  T("extension", "Auction", "Auto-extension", "A bid accepted as the lowest in the last 10 minutes extends the auction by 15 minutes", "Section 7, 10", 114,
    "If a bidder places a bid in the last {10} minutes of closing of the Reverse Auction and if that bid gets accepted, then the auction’s duration shall get extended automatically for another {15} minutes"),
  T("winner", "Auction", "Who wins", "One winner: the bidder with the lowest tariff in the e-reverse auction", "42.2", 89,
    "The bidder who shall quote the L1 price during the e-Reverse Auction process, shall be declared the Successful Bidder."),
  T("confirmPrice", "Auction", "Price confirmation", "The L1 bidder confirms its price by letter within 7 days of the auction", "42.3", 89,
    "shall submit a letter for price confirmation within seven (7) days after completion of Reverse Auction event"),
  T("noNegotiation", "Auction", "No negotiation", "The quoted tariff is not negotiated", "43.2", 89,
    "There shall be no negotiation on the quoted tariff between the DMRC and the Bidder(s), during the process of evaluation."),
  T("cancelHigh", "Auction", "DMRC may cancel", "DMRC may cancel the bids if the tariff discovered is high", "43.2", 89,
    "DMRC reserves the right to cancel any or all of the Bid in view of higher tariff discovered after e-RA."),
  T("loaAccept", "Auction", "Letter of Award", "Returned accepted unconditionally within 7 days of issue", "43.3", 90,
    "within Seven (7) days of issue of LOA"),

  // ---- Bid security and charges
  T("emd", "Bid security and charges", "EMD", "₹23.9 crore, with the bid: bank guarantee, FDR, demand draft, banker's cheque or RTGS / NEFT / IMPS", "18.1", 42,
    "Earnest Money Deposit (EMD) for an amount of INR 23.9 Crores (Indian Rupees Twenty Three Crores and Ninety Lakhs Only)"),
  T("emdValidity", "Bid security and charges", "EMD validity", "As a bank guarantee or FDR: 45 days beyond the bid's 120 days of validity; the RfS prints 03.05.2027", "Bid Information Sheet", 4,
    "for a period of minimum 45 days beyond the validity period of the tender i.e. 120 days + 45 days (i.e. 03.05.2027) from the tender submission end date.",
    { status: "conflict", badge: "Date differs", flag: "120 + 45 days from the submission end date of 10.12.2026 is 24.05.2027, not the 03.05.2027 printed. Take the guarantee to 24.05.2027 or later, and ask DMRC which it means." }),
  T("emdForfeit", "Bid security and charges", "EMD forfeited", "On withdrawing the bid within its validity, refusing the contract, or failing to furnish the PBG or sign the PPA in time", "18.7", 47,
    "If the bidder withdraws the bid after due date and time of bid submission and during the validity of bid"),
  T("debar", "Bid security and charges", "Debarred as well", "Withdrawing after the financial package is opened also bars the bidder from DMRC's tenders for a year", "18.7 (f)", 48,
    "will be debarred from participating in any tender of DMRC for a period of one year"),
  T("tenderFee", "Bid security and charges", "Tender fee", "₹20,000 + GST, not refundable, by RTGS / NEFT / IMPS only", "Bid Information Sheet", 6,
    "INR 20,000/- + Applicable GST (Non- Refundable)"),
  T("pbg", "Bid security and charges", "Performance Bank Guarantee", "₹59.73 crore before the PPA is signed, valid to 6 months after the SCSD with a 6-month claim period; the EMD is returned once it is verified and the PPA signed", "19.1", 48,
    "for an amount equal to INR 59.73 Crores (Indian Rupees Fifty Nine Crores and Seventy Three Lakhs Only), prior to signing of PPA."),
  T("pbgTime", "Bid security and charges", "PBG: when", "Within 30 days of the LoA; later, 15% a year + GST from the date of the LoA", "19.1", 49,
    "PBG shall be submitted to the DMRC within 30 days from the date of issuance of Letter of Award (LoA), failing which a penal interest of 15% per annum + Applicable GST shall be charged by DMRC"),
  T("pbgRescind", "Bid security and charges", "PBG: 60 days", "DMRC may rescind the LoA if the PBG is not in within 60 days", "19.1", 49,
    "DMRC may rescind the LOA in case PBG is not submitted within 60 days from the date of such LoA."),
  T("cbg", "Bid security and charges", "Contract Bank Guarantee", "For the tenure of the PPA, within 45 days of commissioning; the PBG is released after it", "19.2", 49,
    "The SPD shall submit a Contract Bank Guarantee to the User for the tenure of the PPA within 45 days from commissioning of plant"),
  T("cbgAmount", "Bid security and charges", "CBG: amount", "One year of the guaranteed offtake at the tariff: 450 MU × the PPA tariff (₹225 crore at ₹5.00/kWh)", "19.2", 50,
    "1 Year x AGEO x Applicable PPA Tariff"),
  T("cbgValidity", "Bid security and charges", "CBG: validity", "At least 3 years from the COD, then extended every 3 years to the end of the 25 years; late, 15% a year + GST", "19.2", 50,
    "The CBG shall be valid for a minimum period of three years from the COD."),
  T("vgf", "Bid security and charges", "VGF or subsidy", "If any is available for the battery, the SPD tries for it with DMRC, and the saving is passed into the tariff like a Change in Law", "4", 21,
    "The reduced Project Cost on account of VGF or subsidy will be accounted in Tariff by treating it similar to a “Change in Law” event and using the mechanism specified in the PPA."),

  // ---- Dates
  T("scsd", "Dates", "Supply starts (SCSD)", "15 months from the Letter of Award", "10.5.1", 35,
    "Scheduled Commencement of Supply Date (SCSD) which is 15 months from the date of issue of LoA."),
  T("ppaSigning", "Dates", "PPA signed", "Within 60 days of the LoA (milestone i)", "22 (i)", 56,
    "Signing of Power Purchase Agreement (PPA) (within 60 days from the date of issue of LOA)"),
  T("connectivityMilestone", "Dates", "CTU connectivity", "Within 6 months of the PPA (milestone ii)", "22 (ii)", 56,
    "Obtaining CTU Connectivity from the concerned authority (within 6 months from the date of PPA)"),
  T("approvals", "Dates", "Approvals and clearances", "Within 9 months of the PPA (milestone iii)", "22 (iii)", 56,
    "Obtaining all statutory approvals and clearances (within 9 months from PPA date)"),
  T("milestonePenalty", "Dates", "Milestone penalty", "₹3 lakh a day for each milestone missed, + GST; not levied if the supply starts by the SCSD", "23.2", 56,
    "the SPD shall be liable to pay penalty of INR 3,00,000 per day per milestone to DMRC along with applicable GST for any breach of timelines for individual milestones defined in Clause 22."),
  T("substationDate", "Dates", "The substation's own date", "The ISTS substation chosen must be due for commissioning by the SCSD or 30.06.2028, whichever is earlier", "8.4 (v)", 27,
    "should have a scheduled commissioning date on or before Scheduled Commencement of Supply Date (SCSD) or 30 June 2028, whichever is earlier."),
  T("locationChange", "Dates", "Changing the location", "The location or delivery point may be changed, with DMRC's consent, within 3 months of the LoA", "8.5", 27,
    "The Bidder may request for DMRC’s consent to change the Project location and / or Delivery Point (given during the bidding stage) within 03 months from LOA"),
  T("maxDelay", "Dates", "Latest start", "9 months after the SCSD, with the delay penalty", "10.5.3", 35,
    "shall be limited to the date as on 9 months from the SCSD or the extended SCSD (if applicable)."),
  T("terminate", "Dates", "Beyond 9 months", "DMRC may terminate the PPA as a developer's default", "10.5.4", 35,
    "DMRC shall have the right to terminate the PPA and associated contract"),
  T("early", "Dates", "Early commissioning", "Only with DMRC's written consent, sought 60 days ahead; DMRC then pays the tariff and the term starts", "12.1", 37,
    "The Commissioning of the entire Contracted Capacity of the Project before the SCSD, shall be subject to the prior written consent of DMRC."),
  T("term", "Dates", "PPA term", "25 years from the COD", "21.2", 54,
    "The PPA shall be valid for a period of 25 years from the COD."),
  T("contractYear", "Dates", "Contract year", "From the COD to the next 31 March, then April to March", "44.15", 94,
    "“CONTRACT YEAR” shall mean the period beginning from the COD and ending on the immediately succeeding March 31"),

  // ---- Plant
  T("locations", "Plant", "Locations", "At most 2 locations, one SPD owning both", "7.1", 23,
    "The Developer may design and install Units at max. 2 locations"),
  T("locationShare", "Plant", "Split between two locations", "Each holds 40% to 60% of the designed solar and battery capacity; the locations are declared in Format 9.1", "7.1", 24,
    "the range of 40% to 60% of total Project Designed Capacity for Solar + co-located BESS."),
  T("voltage", "Plant", "Delivery point", "One point for each location, at 220 kV or above at an ISTS substation (CTU level)", "7.1", 24,
    "Minimum voltage level for interconnection at the ISTS shall be 220 kV."),
  T("bessOwned", "Plant", "The battery is the SPD's", "Owned by the SPD, never owned or tied up separately by a third party", "3.4", 20,
    "BESS shall be owned by the SPD and in no case shall be owned or tied-up separately by any third party."),
  T("colocated", "Plant", "Co-located", "The battery is co-located with the solar, as the ISTS waiver for storage requires", "7.3", 25,
    "The BESS component needs to be co-located with the Project"),
  T("connectivity150", "Plant", "Connectivity", "CTU connectivity for a load of 150 MW", "6.2, Note (i)", 23,
    "Bidder has to take CTU connectivity with load requirement of 150 MW."),
  T("connectivityCost", "Plant", "Connectivity is the SPD's", "Obtained by the SPD at its cost; the line to the interconnection point and its upkeep too", "8.2", 25,
    "The responsibility of getting the ISTS connectivity shall entirely be of the SPD and shall be at the cost of the SPD"),
  T("gnare", "Plant", "Open access (GNARE)", "The SPD applies and pays the fees on DMRC's behalf; DMRC has 99 MW of GNARE today, used in the solar hours only, so more may be needed", "8.9", 29,
    "DMRC presently have GNARE of 99 MW (RTC) and draws power only in solar hours"),
  T("losses", "Plant", "Losses to the delivery point", "All charges and losses to the delivery point, the battery's charging and discharging losses included, are the SPD's", "8.8", 29,
    "All charges and losses including charging and discharging loss of the BESS component up to Delivery Point shall be borne by the SPD."),
  T("istsAfterCod", "Plant", "Transmission after the COD", "DMRC bears the ISTS and intra-State transmission charges and losses on the GNARE quantum once supply has started", "8.10", 30,
    "the actual ongoing monthly ISTS and InSTS transmission charges and applicable transmission losses associated with the GNARE quantum shall be borne by the DMRC."),
  T("preCodCharges", "Plant", "Transmission before the COD", "Any transmission charges, idling penalties or hoarding fees from a delay are the SPD's", "8.10", 29,
    "any and all transmission charges, grid idling penalties, capacity hoarding fees levied by CTUIL or any load dispatch centre due to project or transmission delays shall be borne exclusively by SPD."),
  T("istsWaiver", "Plant", "ISTS waiver", "The SPD must commission in time for DMRC to get the waiver of ISTS charges", "3.6", 20,
    "It is the responsibility of the SPD to ensure that ISTS Charge exemption"),
  T("scheduling", "Plant", "Scheduling", "The SPD schedules the power, with every RLDC on the path, and bears what follows from it", "8.6", 28,
    "The scheduling of power from the Project as per the applicable regulation shall be the responsibility of the SPD and any financial implication on account thereof shall be borne by the SPD."),
  T("dsm", "Plant", "Deviation and reactive charges", "Deviation Settlement, reactive power and grid-drawal charges are the SPD's", "8.7", 28,
    "Reactive power charges, Deviation Settlement charges, charges against power drawn from grid and any other charges as per CERC/SERC regulations, shall be payable by SPD."),
  T("almm", "Plant", "Modules and cells", "From ALMM List-I (modules) and List-II (cells), valid on the date of invoicing", "35.5", 80,
    "The solar PV modules and solar PV cells used in the Project under this RfS shall be from the models and manufacturers included in ALMM List-I (for solar PV modules) and ALMM List-II (for solar PV cells) under the above Order, valid as on the date of invoicing of such modules."),
  T("repower", "Plant", "Repowering and augmentation", "The SPD repowers, augments or refurbishes at its own cost to keep meeting the guaranteed generation", "21.6", 55,
    "The SPD will be responsible to repower/augment/refurbish the Project from time to time to meet Annual Guaranteed Energy Generation (AGG) during the PPA duration at its own risk and cost"),
  T("control", "Plant", "Controlling shareholding", "No change from the bid to the signing of the PPA (not for a listed company)", "24.2", 57,
    "No change in the controlling shareholding of the Bidding Company or Bidding Consortium shall be permitted from the date of submission of response to RfS till the execution of the PPA."),
  T("shareholding", "Plant", "Shareholding in the SPV", "The successful bidder keeps at least 51% of the SPV until one year after the SCSD", "24.5", 58,
    "shall not fall below 51% at any time prior to 01 (one) year after the SCSD, except with the prior approval of DMRC."),

  // ---- Energy supply
  T("aeo", "Energy supply", "Annual Energy Offtake (AEO)", "500 MU a year: 250 MU in the solar hours and 250 MU in the non-solar hours through the battery", "6.1", 22,
    "Annual Energy Off take of 500 MUs i.e. 250 MUs during Solar Hours and 250 MUs during Non-Solar Hours through BESS"),
  T("ageo", "Energy supply", "DMRC's guaranteed offtake (AGEO)", "450 MU a year: 200 MU in the solar hours and 250 MU through the battery", "6.1", 22,
    "Annual Guaranteed Energy Offtake of 450 MUs i.e. 200 MUs during Solar Hours and 250 MUs during Non-Solar Hours through BESS"),
  T("agg", "Energy supply", "The SPD's guaranteed generation (AGG)", "475 MU a year: 225 MU in the solar hours and 250 MU in the non-solar hours", "6.1", 22,
    "Annual Guaranteed Energy Generation of 475 MUs i.e. 225 MUs during Solar Hours and 250 MUs during Non-Solar Hours"),
  T("atDelivery", "Energy supply", "Where it is measured", "All three at the CTU delivery (interconnection) point", "6.1, Note", 22,
    "All above requirements of Annual Energy Off take, Annual Guaranteed Energy Offtake and Annual Guaranteed Energy Generation are at CTU Delivery / Interconnection Point."),
  T("solarLoad", "Energy supply", "Solar hours: DMRC's load", "The solar meets DMRC's hourly load of Annexure F, month by month, weekdays and weekends", "6.2", 22,
    "To meet hourly indicative monthly schedule load requirement of DMRC for weekdays and weekends as per Annexure F."),
  T("weekdays", "Energy supply", "Weekdays and weekends", "Weekdays are Monday to Saturday; the weekend is Sunday", "6.2", 22,
    "Weekdays consist of Monday to Saturday and Weekends consist of Sunday."),
  T("chargeSolarHours", "Energy supply", "Charging the battery", "In the solar hours only", "6.2", 22,
    "Bidder has to Design the Project so that BESS can be charged during Solar Hours only."),
  T("bessDaily", "Energy supply", "Non-solar hours: the battery", "At least 685 MWh delivered a day (150 MW × 4 hours + 85 MW × 1 hour) in one discharge cycle, after the charging and discharging losses", "6.2", 22,
    "Minimum delivered 685 MWh (150 MW x 4 hours + 85 MW x 1 hour through single discharge cycle)"),
  T("bessProportion", "Energy supply", "DMRC picks the shape", "DMRC may schedule the battery in other shapes (130 MW × 4 hours + 82.5 MW × 2 hours, or any other) totalling 250 MU a year", "6.2", 23,
    "130 MW x 4 hours + 82.5 MW x 2 hours cycle or in any other proportion totaling to 250 MUs per year through BESS."),
  T("charged17", "Energy supply", "Full by 17:00", "The battery is to be fully charged by 17:00", "6.2", 23,
    "Project to be designed so that BESS to be fully charged by 17.00 hrs"),
  T("dailyHours", "Energy supply", "The battery's hours", "DMRC names each day the hours, non-solar or lean solar, in which it draws from the battery", "9.1", 32,
    "DMRC shall intimate the hours (non-solar as well as lean solar hours) during which it intends to draw the energy from BESS on a daily basis."),
  T("leanSolar", "Energy supply", "Battery power in lean solar hours", "Counts toward the non-solar guarantees", "Annexure F, Note 2", 224,
    "such scheduled BESS Power will be accounted for fulfillment of AGG and AGEO of non-solar hours."),
  T("loadLower", "Energy supply", "The load is indicative", "The actual schedule may be lower than the annexure's loads; it is settled day-ahead", "Annexure F, Note 1", 224,
    "The actual schedule may be lower from indicative loads mentioned in above Schedule during solar/ non-solar hours or during exigencies and special holidays."),
  T("designOnly", "Energy supply", "Loads for design, energy for penalties", "The MW loads are for designing the project; penalties are on the year's energy", "6.2, Note (ii)", 23,
    "The load requirements provided above is only for Designing of the Project. Being energy based Project, any penalty will be based on Generation shortfall and/or Procurement shortfall defined in PPA."),
  T("bessLosses", "Energy supply", "Sizing the battery", "For the charging and discharging losses and the degradation, to the delivery point", "6.2, Note (iii)", 23,
    "Bidder to design Battery capacity taking into account charging and discharging losses including Degradation of BESS etc. upto CTU delivery point."),
  T("offtakeLimit", "Energy supply", "What DMRC must buy", "Only up to its guaranteed offtake (450 MU)", "21.6", 55,
    "DMRC will be obliged to buy power only up to the Annual Guaranteed Energy Offtake as per the PPA."),
  T("allRe", "Energy supply", "All renewable", "The whole of the energy offered is renewable power generated", "9.1", 32,
    "The SPD shall offer power such that 100% of the annual energy offered corresponds to RE power generated."),
  T("rpo", "Energy supply", "RPO and storage obligation", "The energy counts for DMRC's RPO and the battery for its Energy Storage Obligation; the SPD claims neither", "9.1", 31,
    "The Solar power (including BESS component charged with solar power) bought under this RfS shall be eligible for RPO compliance by DMRC."),
  T("proRata", "Energy supply", "First and last year", "The AEO and the AGEO pro rata", "9.1", 31,
    "the AEO shall be considered on pro-rata basis."),
  T("undertaking", "Energy supply", "The design undertaking", "The bidder undertakes that the plant is designed for Annexure F's load and clauses 6.1 and 6.2, which prevail over the capacity it declares", "Format 9.1, Appendix-I", 126,
    "The requirements set out in clause 6.1 and 6.2 will prevail over the submitted project capacity defined in Format 9.9 or anywhere in the submitted Bid."),

  // ---- Tariff and payment
  T("tariffPaid", "Tariff and payment", "What DMRC pays", "The tariff discovered in the e-reverse auction, in rupees", "1.8", 15,
    "DMRC shall pay to the Successful Bidder the quoted tariff at which energy shall be procured by DMRC as discovered through e-Reverse Auction."),
  T("excess", "Tariff and payment", "Energy above 500 MU", "DMRC has the first right to it, at 60% of the tariff", "9.1", 32,
    "DMRC shall also have the first right to procure excess energy generated over and above AEO (500 MUs), and such excess units shall be chargeable @ 60 % of PPA tariff."),
  T("afterExpiry", "Tariff and payment", "After the 25 years", "The SPD may run on; DMRC has the right of first refusal at 60% of the tariff, and no obligation", "21.7", 55,
    "the right of first refusal shall be exercised by the User to purchase such power at 60% of Tariff."),
  T("earlyPower", "Tariff and payment", "Power before the SCSD", "If DMRC does not take early power, the SPD may sell it to a third party until the SCSD", "12.3", 38,
    "the SPD shall be entitled to sell such power to any third party until the SCSD."),

  // ---- Penalties and security
  T("shortfall", "Penalties and security", "Shortfall in generation", "A year's generation short of the guarantee is compensated to DMRC", "9.2", 32,
    "the SPD shall pay compensation in form of “Shortfall Generation Penalty” to DMRC."),
  T("shortfallRate", "Penalties and security", "Shortfall penalty", "The energy short × 1.5 × the tariff, + GST", "9.2", 33,
    "multiplied by 1.5 times of the Tariff payable under this Agreement + Applicable GST."),
  T("outages", "Penalties and security", "Outages", "Do not reduce the guarantee; only Force Majeure does", "9.2", 33,
    "any outages which has potential impact of reduction in generation and/or non-availability of plant shall not constitute any reduction in the Annual Guaranteed Energy Generation of the plant."),
  T("grid", "Penalties and security", "Grid unavailability", "Curtailment from grid unavailability or constraint is taken off both guarantees for that year", "9.3", 33,
    "such curtailment shall be reduced from the Annual Guaranteed Energy Generation (AGG) as well as Annual Guaranteed Energy Offtake (AGEO)"),
  T("separate", "Penalties and security", "Solar and non-solar apart", "The penalties are worked out separately for the solar hours and the non-solar hours", "9.4", 33,
    "The Penalty for Shortfall Generation / Shortfall Procurement will be calculated separately for Solar Hours and Non-Solar Hours."),
  T("delayPenalty", "Penalties and security", "Late start, to 30.06.2028", "A day's guaranteed offtake at the tariff × 1.25 for each day late, + GST", "10.5.5 (a)", 36,
    "AGEO/365 x PPA Tariff x 1.25 x No. of Delayed Days + GST (as applicable)"),
  T("delayBeyond", "Penalties and security", "Late start, beyond 30.06.2028", "In addition, × 1.50 for each day beyond 30.06.2028", "10.5.5 (b)", 36,
    "AGEO/365 x PPA Tariff x 1.50 x No. of Delayed Days beyond 30.06.2028 + GST (as applicable)"),
  T("tariffCut", "Penalties and security", "Tariff cut if the ISTS waiver is lost", "₹0.85/kWh off the tariff for the whole term, unless the delay costs DMRC no higher ISTS charges", "10.5.5", 36,
    "the tariff for the entire term of PPA will be reduced by Rs. 0.85 per unit to compensate the User, for the full or partial non-availability of the waiver of ISTS charges"),
];

export const TERM_GROUPS = [...new Set(TERMS.map((t) => t.group))];
export const termById = Object.fromEntries(TERMS.map((t) => [t.id, t]));
export const docById = Object.fromEntries(DOCUMENTS.map((d) => [d.id, d]));

/** "RfS 6.1, p. 22": a term's clause and page, for notes. */
export const cite = (id) => {
  const t = termById[id];
  return t ? `${docById[t.doc].short} ${t.clause}, p. ${t.page}` : "";
};
