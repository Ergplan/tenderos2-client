// DMRC ORE/01: the RfS's bid formats (Section 9, RfS PDF pp. 119-197) as data: which formats a bid
// needs, who signs each, on what paper, in which package, and every blank with the words that stand
// beside it on its page. Plain JavaScript with no imports, checked in Node by
// tools/check_dmrc_forms.mjs (every heading and every blank's context is found on the PDF page it
// cites). Pages are PDF pages of web/public/tenders/dmrc-ore-01/RfS.pdf, which are the printed pages.
//
// Format 9.13 is printed "NOT USED" (p. 180), and so is Appendix-II of the Covering Letter (p. 127):
// neither is a format here. Appendix-I of the Covering Letter (the design undertaking, p. 126) is
// part of Format 9.1.
//
// A blank's `maps` names where its value comes from: a value of the bid (solarMw, bessMwh,
// emdAmount, rfsNo...) or a particular asked once and used in every format (bidder, address,
// signatory...); null is a blank only this format has. `when` leaves a blank out of a bid it does
// not concern (consortium, company, emd-bg, affiliate). `inline` prints a several-line particular
// (the address) on one line, inside a sentence. The logic that fills, counts and reviews the formats
// is ./formats.js.
//
// What this RfS has that the SECI formats do not: the tender security may be a bank guarantee
// (Format 9.2), an FDR (9.2A), or a transfer, draft or cheque (refunded to the account of Format
// 9.17); a JV / consortium whose security is in a member's name adds Format 9.2B; a bidding company
// and a consortium each have their own power of attorney (9.3A, 9.3B); DMRC's own undertakings
// (9.10 to 9.16) go with every bid; the financial bid's letter (9.18) carries no tariff, which is
// entered in the BOQ of Section 8; and one format (9.19) serves the Performance Bank Guarantee and
// the Contract Bank Guarantee after the award.

export const RFS_FILE = "/tenders/dmrc-ore-01/RfS.pdf";

/** The `applies` values the formats use. */
export const APPLIES = ["always", "company", "consortium", "emd-bg", "emd-fdr", "emd-refund", "emd-consortium", "after-award"];

/** The PDF pages the formats may cite for a blank: Section 9. */
export const FORMAT_PAGES = [119, 197];

/** How the tender security is paid, as Format 9.1's para 2 lists the three ways. */
export const EMD_ROUTES = ["Bank Guarantee (Format 9.2)", "RTGS / NEFT / IMPS", "DD / Pay Order / Banker's Cheque / FDR"];

const ctx = (page, quote) => ({ doc: "rfs", page, quote });
const F = (key, label, kind, maps, page, quote, extra = {}) => ({ key, label, kind, maps, context: ctx(page, quote), ...extra });

// the particulars every letter head shares: name and address, the RfS reference, the date
const HEAD = (page, { ref = "Ref. No.", from = "(Insert name and address of Bidding Company/ Lead Member of Consortium)", tel = "Tel.#:", sub = "Sub: Response to RfS No." } = {}) => [
  F("refNo", "Reference number", "text", null, page, ref),
  F("date", "Letter date", "date", "date", page, "Date:"),
  F("bidder", "Bidding Company / Lead Member name", "text", "bidder", page, from),
  F("address", "Bidder address", "textarea", "address", page, from),
  F("phone", "Telephone", "text", "phone", page, tel),
  F("fax", "Fax", "text", null, page, "Fax#:"),
  F("email", "E-mail", "text", "email", page, "E-mail address#"),
  F("rfsNo", "RfS number", "text", "rfsNo", page, sub),
  F("rfsDate", "RfS date", "date", "rfsDate", page, sub),
  F("title", "RfS title", "text", "title", page, sub),
];
const SIGN = (page) => [
  F("signatory", "Authorised signatory (name, designation)", "text", "signatory", page, "Name, Designation, Seal and Signature of Authorized Person in whose name Power of Attorney/ Board Resolution/ Declaration."),
];
// DMRC's own undertakings (Formats 9.10 to 9.16): the tenderer's name and the signatory
const UNDERTAKING = (page, signPage = page) => [
  F("bidder", "Name of the tenderer / joint venture", "text", "bidder", page, "(name of tenderer / joint venture)"),
  F("signatory", "Authorised signatory (name, designation)", "text", "signatory", signPage, "STAMP & SIGNATURE OF AUTHORIZED SIGNATORY"),
];
const JV_NOTES = (page1, page2 = page1) => [
  { label: "Each member signs", context: ctx(page1, "In case of JV/Consortium, the undertaking shall be submitted by each") },
  { label: "Who signs", context: ctx(page2, "The undertaking shall be signed by authorized signatory of the bidder. In case of JV/Consortium by the authorized signatory of the constituent members counter signed by the authorized signatory of bidder.") },
];
const SFMS_NOTES = (stampPage, bankPage, ifscPage, codePage) => [
  { label: "Stamp paper", context: ctx(stampPage, "shall be purchased in the name of the Bank, who issues the") },
  { label: "Issuing bank", context: ctx(bankPage, "from a branch in India of a scheduled foreign bank, acceptable to DMRC.") },
  { label: "DMRC's bank, for the copy through SFMS", context: ctx(ifscPage, "IFSC Code: ICIC0000007") },
  { label: "Other codes are not accepted", context: ctx(codePage, "Bank Guarantee issued on the SFMS platform with any other code other than mentioned above for the purpose shall not be acceptable to") },
];

const LETTERHEAD = "Letterhead of the Bidding Company/ Lead Member of Consortium";
const BIDDER_LETTERHEAD = "Letterhead of the Bidder";
const STAMP = "Non-judicial stamp paper of appropriate value";

/** The RfS's formats in the order they are worked through. */
export const FORMATS = [
  {
    id: "9.1", title: "Covering Letter, with Appendix-I (the design undertaking)", pages: [120, 126], applies: "always",
    submittedBy: "Bidding Company / Lead Member of Consortium (authorised signatory)", paper: LETTERHEAD, envelope: "technical", when: "with the bid",
    purpose: "The bid itself: the project's solar capacity for daytime power and for charging the battery, the battery in MW and MWh, the location(s) and the ISTS substation(s), how the tender security is paid, the bidder's declarations and the contact person; Appendix-I undertakes that the plant is designed for the load of Annexure F and clauses 6.1 and 6.2",
    heading: ctx(120, "Format 9.1 COVERING LETTER"),
    fields: [
      ...HEAD(120),
      F("solarDayMw", "Solar capacity for daytime power (MW)", "number", "solarDayMw", 121, "for daytime power"),
      F("solarChargeMw", "Solar capacity for BESS charging (MW)", "number", "solarChargeMw", 121, "Solar for BESS charging -"),
      F("bessMw", "BESS capacity (MW)", "number", "bessMw", 121, "BESS capacity -"),
      F("bessMwh", "BESS capacity (MWh), single discharge cycle", "number", "bessMwh", 121, "(MWh) Single discharge cycle"),
      F("location", "Location(s) of the project (village, tehsil, district, state)", "textarea", "site", 121, "Location(s) of Project (Village, Tehsil, Dist., State)"),
      F("substation", "Interconnection substation(s) and point details", "textarea", "substation", 121, "Interconnection Substation(s) Point Details"),
      F("acceptedRfsDate", "RfS date in the acceptance (dd/mm/yyyy)", "date", "rfsDate", 121, "[Insert date in dd/mm/yyyy]"),
      F("emdRoute", "How the tender security is paid (strike off the others)", "choice", "emdRoute", 122, "(Strike off whichever is not applicable)", { options: EMD_ROUTES }),
      F("emdAmount", "EMD amount (INR)", "text", "emdAmount", 122, "We have enclosed EMD of INR …………. (Insert Amount)"),
      F("emdNumber", "Bank guarantee number, or the transaction number", "text", null, 122, "[Insert bank guarantee number]"),
      F("emdDate", "Date of the bank guarantee, or of the transaction", "date", null, 122, "[Insert date of bank guarantee]"),
      F("emdIssuer", "Bank providing the bank guarantee", "text", null, 122, "[Insert name of bank providing bank guarantee]", { when: "emd-bg" }),
      F("emdValidUpTo", "Bank guarantee valid up to", "date", null, 122, "in terms of Clause No. 18 of this RfS.", { when: "emd-bg" }),
      F("contactName", "Contact person: name", "text", "contact", 124, "Details of the representative to be contacted by DMRC are furnished as under:"),
      F("contactDesignation", "Contact person: designation", "text", null, 125, "Designation :"),
      F("contactCompany", "Contact person: company", "text", "bidder", 125, "Company :"),
      F("contactAddress", "Contact person: address", "text", "address", 125, "Address :", { inline: true }),
      F("contactPhone", "Contact person: phone", "text", "phone", 125, "Phone Nos. :"),
      F("contactMobile", "Contact person: mobile", "text", null, 125, "Mobile Nos. :"),
      F("contactEmail", "Contact person: e-mail", "text", "email", 125, "E-mail address:"),
      F("dated", "Dated", "date", "date", 125, "Dated the day of , 20…."),
      ...SIGN(125),
    ],
    attachments: [{ label: "Appendix-I of the Covering Letter: the design undertaking, stamped and signed", context: ctx(125, "Encl.: Appendix-I of the Covering Letter.") }],
    notes: [
      { label: "The RfS and the PPA, digitally signed, go with the bid", context: ctx(121, "the same have been digitally signed by us and enclosed with the response to RfS.") },
      { label: "Appendix-I prevails over the capacity declared", context: ctx(126, "The requirements set out in clause 6.1 and 6.2 will prevail over the submitted project capacity defined in Format 9.9 or anywhere in the submitted Bid.") },
    ],
  },
  {
    id: "9.2", title: "Bank Guarantee for the Tender Security (EMD)", pages: [128, 133], applies: "emd-bg",
    submittedBy: "The issuing bank: a Scheduled Commercial Bank based in India, or a branch in India of a scheduled foreign bank, on the SFMS platform", paper: `${STAMP}, as per the Stamp Act relevant to the place of execution, purchased in the bank's name`, envelope: "technical", when: "with the bid; the original at DMRC by the submission deadline",
    purpose: "The tender security of INR 23.9 crore as a bank guarantee: in force to the date of clause 18.2 (45 days beyond the 120 days of validity), payable on DMRC's first demand if the bidder withdraws, refuses the correction of its price, or fails to furnish the performance security or sign the PPA",
    heading: ctx(128, "Format 9.2 FORMAT FOR BANK GUARANTEE TOWARDS TENDER SECURITY / EARNEST MONEY DEPOSIT (EMD)"),
    fields: [
      F("bankName", "Name of the bank", "text", null, 128, "(Name of Bank)"),
      F("bankOffice", "Bank's registered office", "text", null, 128, "having our registered office at"),
      F("amount", "Guarantee amount (INR)", "text", "emdAmount", 128, "in the sum of Rs."),
      F("tenderer", "Name of the tenderer", "text", "bidder", 128, "(Name of Tenderer)"),
      F("tenderDate", "Date of the tender", "date", null, 128, "has submitted its tender dated"),
      F("workName", "Name of the work as per the RfS", "text", "title", 128, "(Name of the work as per RfS document)"),
      F("validTill", "In force till (clause 18.2)", "date", null, 129, "(date to be filled up as mentioned in Clause 18.2 of RfS document)"),
      F("claimBy", "Claim or demand to be served on or before", "date", null, 130, "if you serve upon us a written claim or demand on or before"),
      F("signedOn", "Signed and sealed on (day, month and year)", "text", null, 130, "(month & year) being herewith duly authorized."),
      F("bankOfficial", "Authorised bank official (name, designation)", "text", null, 130, "Signature of Authorized Bank Official"),
      F("witnesses", "Witnesses: name and address of each (one per line)", "table", null, 131, "in the presence of:"),
    ],
    notes: [
      { label: "No deviation in the tender security", context: ctx(131, "any deviation in tender security with regard to amount, validity and format shall be considered as material deviation and bid shall be dealt accordingly.") },
      ...SFMS_NOTES(131, 132, 132, 133),
    ],
  },
  {
    id: "9.2A", title: "Letter for issuance of an FDR by the bank", pages: [134, 135], applies: "emd-fdr",
    submittedBy: "The issuing bank's authorised signatory", paper: "The bank's own stationery, issued by the bank only", envelope: "technical", when: "with the bid; the FDR in original at DMRC by the submission deadline",
    purpose: "The tender security as a Fixed Deposit Receipt: the bank certifies the FDR, its amount and maturity, and that DMRC may encash it on demand without the bidder's consent",
    heading: ctx(134, "Format 9.2A FORMAT FOR LETTER FOR ISSUANCE OF FDR BY THE BANK"),
    fields: [
      F("letterDate", "Date of the bank's letter", "date", null, 134, "Date:"),
      F("fdrNumber", "FDR number", "text", null, 134, "It is hereby certified that FDR bearing number"),
      F("amount", "FDR amount (INR)", "text", "emdAmount", 134, "(Amount in figure and words)"),
      F("validTill", "FDR valid till", "date", null, 134, "valid till"),
      F("bankName", "Name of the bank", "text", null, 134, "(Name of the Bank)"),
      F("branchAddress", "Branch address", "text", null, 134, "branch address"),
      F("maturityValue", "Maturity value (Rs)", "text", null, 134, "The maturity value is Rs"),
      F("maturityDate", "Maturity date", "date", null, 134, "on dated"),
      F("bidder", "The bidder", "text", "bidder", 134, "(the Bidder/Contractor)"),
      F("rfsNo", "Contract / RfS document number", "text", "rfsNo", 134, "under the Contract / RfS document No."),
      F("bankSignatory", "The bank's signatory (name, designation)", "text", null, 135, "Designation:"),
    ],
  },
  {
    id: "9.2B", title: "Undertaking for encashment / forfeiture of the Tender Security (JV / Consortium)", pages: [136, 136], applies: "emd-consortium",
    submittedBy: "The authorised signatory(ies) of the JV / Consortium", paper: "Plain paper, stamped and signed", envelope: "technical", when: "with the bid",
    purpose: "Where the tender security (an FDR or a bank guarantee) is in the name of one member of the JV / Consortium: it is on behalf of the JV / Consortium, and no member objects to its encashment or forfeiture",
    heading: ctx(136, "Format 9.2B FORMAT FOR UNDERTAKING FOR ENCASHMENT/FORFEITURE OF TENDER SECURITY / EARNEST MONEY DEPOSIT (EMD)"),
    fields: [
      F("consortiumName", "Legal name of the JV / Consortium", "text", null, 136, "(Legal Name of JV/Consortium)"),
      F("instrument", "Tender security in the form of", "choice", "emdInstrument", 136, "(tick whichever is applicable", { options: ["FDR", "Bank Guarantee"] }),
      F("contractNo", "Contract number", "text", "rfsNo", 136, "(Contract No.)"),
      F("memberName", "Member in whose name the tender security is submitted", "text", null, 136, "(name of the substantial member of JV/Consortium on whose name Tender Security is submitted)"),
      F("signatory", "Authorised signatory(ies)", "text", "signatory", 136, "STAMP & SIGNATURE OF AUTHORISED SIGNATORY(IES)"),
    ],
    notes: [
      { label: "When it is needed", context: ctx(136, "The undertaking is to be submitted in case the tender security (in form of FDR/Bank Guarantee) is submitted in the name of JV/Consortium members.") },
      { label: "Whose name", context: ctx(136, "JV/Consortium Member on whose name the tender security is submitted shall be substantial member.") },
    ],
  },
  {
    id: "9.3", title: "General Information Data of Bidder", pages: [137, 140], applies: "always",
    submittedBy: "The tenderer's authorised signatory; each member of a JV / Consortium gives its own sheet", paper: "Plain paper", envelope: "technical", when: "with the bid",
    purpose: "The tenderer information sheet: legal name and status, the members of a JV / Consortium with their participation, the address, the authorised signatory and the authorised representative; with the memorandum and articles, the JV agreement and the power of attorney",
    heading: ctx(137, "Format 9.3 GENERAL INFORMATION DATA OF BIDDER"),
    fields: [
      F("legalName", "Tenderer's legal name", "text", "bidder", 137, "Tenderer’s Legal Name"),
      F("legalStatus", "Legal status of the tenderer", "choice", "legalStatus", 137, "Legal status of the Tenderer"),
      F("members", "JV / Consortium: legal name of each member with % participation (one per line)", "table", null, 137, "Legal Name of JV/Consortium member % participation", { when: "consortium" }),
      F("leadMember", "Lead member of the JV / Consortium", "text", "leadMember", 137, "Lead member of JV/Consortium", { when: "consortium" }),
      F("legalAddress", "Tenderer's legal address in India", "textarea", "address", 137, "Tenderer’s legal address in India, telephone numbers, fax numbers, email address for communication"),
      F("phone", "Telephone", "text", "phone", 137, "telephone numbers, fax numbers, email address for communication"),
      F("email", "E-mail", "text", "email", 137, "email address for communication"),
      F("signatoryDetails", "Authorised signatory (name, designation, address, contact no.)", "text", "signatory", 137, "Tenderer’s authorized signatory (name, designation, address, contact no.)"),
      F("representative", "Authorised representative (name, designation, address, contact no.)", "text", null, 138, "Tenderer’s authorized representative (name, designation, address, contact no.)"),
      F("memberInfo", "JV / Consortium: each member's legal name, status, country, address and signatory (one member per paragraph)", "table", null, 139, "JV/Consortium Member’s Legal Name", { when: "consortium" }),
    ],
    attachments: [
      { label: "Memorandum & Articles of Association (a public or private limited company)", context: ctx(138, "Memorandum & Article of Association in case of a Public/Private limited company.") },
      { label: "JV / Consortium: the MOU or agreement, notarised, with the participation, the Lead Member and the division of responsibility", context: ctx(138, "MOU/Agreement (duly notarized) entered into by the joint venture/ consortium members") },
      { label: "Authorisation / power of attorney in favour of the authorised signatory", context: ctx(138, "Authorization/POA in favour of authorized signatory of tenderer to sign the tender") },
    ],
    notes: [{ label: "The authorised representative", context: ctx(138, "Tenderer’s authorized representative shall be deemed to have authority of the tenderer to receive and deliver any correspondence and attend meetings with DMRC related to the tender.") }],
  },
  {
    id: "9.3A", title: "Power of Attorney (Bidding Company)", pages: [141, 143], applies: "company",
    submittedBy: "The person authorised by the board of the Bidding Company; accepted by the attorney; notarised", paper: `${STAMP}, stamped in accordance with the Stamp Act`, envelope: "technical", when: "with the bid",
    purpose: "The Bidding Company appoints an employee as its attorney to submit the response to the RfS; valid and irrevocable until the PPA is executed",
    heading: ctx(141, "Format 9.3A FORMAT FOR POWER OF ATTORNEY"),
    fields: [
      F("company", "Bidding Company", "text", "bidder", 141, "(Bidding Company)"),
      F("registeredOffice", "Registered office", "text", "address", 141, "having its registered office at", { inline: true }),
      F("attorney", "Attorney (name and residential address)", "text", null, 141, "(Name & residential address)"),
      F("attorneyPosition", "Attorney's position in the company", "text", null, 141, "who is presently employed with us and holding the position of"),
      F("rfsNo", "RfS number", "text", "rfsNo", 141, "in regard to submission of the response to RfS No"),
      F("executant", "Person authorised by the board (name, designation)", "text", null, 142, "(Signature of person authorized by the board)"),
      F("place", "Place", "text", "place", 142, "Place:"),
      F("date", "Date", "date", "date", 142, "Date:"),
      F("accepted", "Accepted by (name, designation and address)", "text", "signatory", 142, "(Signature, Name, Designation and Address of the person authorized by the board of the Bidding Company)"),
    ],
    notes: [
      { label: "Mode of execution", context: ctx(143, "the same should be under common seal of the executants affixed in accordance with the applicable procedure.") },
      { label: "Who may be authorised", context: ctx(143, "should be the Managing Director / whole time Director/Manager appointed under section 269 of the Companies Act, 1956/2013.") },
    ],
  },
  {
    id: "9.3B", title: "Power of Attorney (Consortium)", pages: [144, 146], applies: "consortium",
    submittedBy: "Each other member of the Consortium, in favour of the Lead Member; accepted by the Lead Member; notarised", paper: `${STAMP}, stamped in accordance with the Stamp Act`, envelope: "technical", when: "with the bid",
    purpose: "Each member of a consortium appoints the Lead Member as its attorney for the response to the RfS; valid and irrevocable until the PPA is executed",
    heading: ctx(144, "Format 9.3B FORMAT FOR POWER OF ATTORNEY"),
    fields: [
      F("members", "Members of the Consortium and their registered offices", "textarea", null, 144, "(Insert names and registered offices of all Members of the Consortium)"),
      F("consortiumName", "Name of the Consortium", "text", null, 144, "(insert name of the Consortium if finalized)"),
      F("agreementDate", "Consortium Agreement date", "date", null, 144, "vide Consortium Agreement dated"),
      F("leadMember", "Lead Member", "text", "leadMember", 144, "as the Lead Member of the said Consortium"),
      F("leadLaw", "Lead Member: incorporated under the laws of", "text", null, 144, "a company incorporated under the laws of"),
      F("leadOffice", "Lead Member: registered / head office", "text", null, 144, "and having its Registered/ Head Office at"),
      F("rfsNo", "RfS number", "text", "rfsNo", 144, "in regard to submission of the response to RfS No"),
      F("member", "Executing member (this power of attorney)", "text", null, 145, "For and on behalf of Consortium Member M/s"),
      F("executedOn", "Executed on (date)", "date", null, 145, "of the Consortium have executed these presents on this"),
      F("memberSignatory", "Member's authorised signatory (name, designation)", "text", null, 145, "(Signature of person authorized by the board)"),
      F("leadSignatory", "Accepted by: the Lead Member's authorised person (name, designation, address)", "text", "signatory", 145, "(Signature, Name, Designation and Address of the person authorized by the board of the Lead Member)"),
      F("place", "Place", "text", "place", 146, "Place:"),
      F("date", "Date", "date", "date", 146, "Date:"),
    ],
    notes: [
      { label: "Mode of execution", context: ctx(146, "the same should be under common seal of the executants affixed in accordance with the applicable procedure.") },
      { label: "Who may be authorised", context: ctx(146, "should be the Managing Director / whole time Director/Manager appointed under section 269 of the Companies Act, 1956/2013.") },
    ],
  },
  {
    id: "9.4", title: "Board Resolutions", pages: [148, 150], applies: "always",
    submittedBy: "The Company Secretary / a Director (certified true copy); the Bidding Company, or each member of the Consortium", paper: "Letterhead of the Company", envelope: "technical", when: "with the bid",
    purpose: "The board authorises the signatory and approves the equity in the project: the whole of it for a Bidding Company; for a consortium, each member its share, the consortium itself, and the Lead Member any shortfall",
    heading: ctx(148, "Format 9.4 FORMAT FOR BOARD RESOLUTIONS"),
    fields: [
      F("meetingDate", "Date of the board meeting", "date", null, 148, "at the duly convened Meeting on ……….[Insert date]"),
      F("authorised", "Person authorised (Mr / Ms)", "text", "signatory", 148, "RESOLVED THAT Mr/ Ms"),
      F("rfsNo", "RfS number", "text", "rfsNo", 148, "our response to RfS No."),
      F("title", "RfS title", "text", "title", 148, "(insert title of the RfS)"),
      F("equityPct", "Equity commitment of this member (%)", "number", null, 149, "[Insert the % equity commitment as specified in Consortium Agreement]", { when: "consortium" }),
      F("otherMembers", "Other members of the Consortium", "text", null, 149, "[Insert the name of other Members in the Consortium]", { when: "consortium" }),
      F("agreementSignatory", "Person authorised to execute the Consortium Agreement (Mr / Ms)", "text", null, 149, "be and is hereby authorized to execute the Consortium Agreement.", { when: "consortium" }),
      F("agreementDate", "Consortium Agreement date", "date", null, 149, "contained in the Consortium Agreement dated", { when: "consortium" }),
      F("secretary", "Company Secretary / Director (name)", "text", null, 149, "(Signature, Name and Stamp of Company Secretary)"),
    ],
    notes: [
      { label: "Certified true copy", context: ctx(150, "This certified true copy should be submitted on the letterhead of the Company, signed by the Company Secretary/ Director.") },
      { label: "Rewording", context: ctx(150, "The contents of the format may be suitably re-worded indicating the identity of the entity passing the resolution.") },
      { label: "A foreign entity", context: ctx(150, "the foreign entity shall submit an unqualified opinion issued by the legal counsel of such foreign entity") },
    ],
  },
  {
    id: "9.5", title: "Consortium Agreement", pages: [151, 158], applies: "consortium",
    submittedBy: "Every member of the Consortium, each by the person its board authorised, before witnesses; notarised", paper: `${STAMP}, stamped in accordance with the Stamp Act`, envelope: "technical", when: "with the bid",
    purpose: "The members appoint the Lead Member, are jointly and severally liable to DMRC, fix each member's share of the project company's equity (together at least 51% until one year after the SCSD) and agree to furnish the PBG and the CBG",
    heading: ctx(151, "Format 9.5 FORMAT FOR CONSORTIUM AGREEMENT"),
    fields: [
      F("executedOn", "Executed on (date)", "date", null, 151, "THIS Consortium Agreement (“Agreement”) executed on this"),
      F("lead", "Lead Member (Member-1)", "text", "leadMember", 151, "[Insert name of Lead Member]"),
      F("leadLaw", "Member-1: incorporated under the laws of", "text", null, 151, "a Company incorporated under the laws of"),
      F("leadOffice", "Member-1: registered office", "text", null, 151, "and having its Registered Office at"),
      F("member2", "Member-2", "text", null, 151, "(hereinafter called the “Member-2”"),
      F("member2Law", "Member-2: incorporated under the laws of", "text", null, 151, "a Company incorporated under the laws of"),
      F("member2Office", "Member-2: registered office", "text", null, 151, "and having its Registered Office at"),
      F("otherMembers", "Further members (Member-n): name, law and registered office of each (one per line)", "table", null, 151, "[The Bidding Consortium should list the details of all the Consortium Members]"),
      F("rfsNo", "RfS number", "text", "rfsNo", 151, "against RfS No."),
      F("rfsDate", "RfS date", "date", "rfsDate", 151, "issued by Delhi Metro Rail Corporation Limited (DMRC)"),
      F("dmrcOffice", "DMRC's registered office", "text", null, 151, "a Company incorporated under the Companies Act, 2013, and having its Registered Office"),
      F("title", "RfS title", "text", "title", 152, "(insert title of the RfS)"),
      F("share1", "Member 1: share of the equity (%)", "number", null, 154, "Name Percentage Member 1"),
      F("share2", "Member 2: share of the equity (%)", "number", null, 154, "Member 2"),
      F("shareN", "Further members: share of each (%) (one per line)", "table", null, 154, "Member n"),
      F("leadSignatory", "For Member 1: authorised person (name, designation)", "text", "signatory", 157, "(Signature, Name & Designation of the person authorized vide Board Resolution Dated)"),
      F("leadResolutionDate", "Member 1: date of its board resolution", "date", null, 157, "authorized vide Board Resolution Dated)"),
      F("member2Signatory", "For Member 2: authorised person (name, designation)", "text", null, 157, "(Signature, Name & Designation of the person authorized vide Board Resolution Dated"),
      F("member2ResolutionDate", "Member 2: date of its board resolution", "date", null, 157, "[Member 2]"),
      F("witnesses", "Witnesses: name and address of each (one per line)", "table", null, 157, "Witnesses:"),
    ],
    notes: [
      { label: "Joint and several liability", context: ctx(153, "each Member shall be jointly and severally liable to DMRC for the due and punctual performance of all obligations") },
      { label: "51% until a year after the SCSD", context: ctx(154, "the combined shareholding in the SPV/Project Company shall not fall below 51% at any time prior to 01 (one) year after the SCSD, except with the prior approval of DMRC.") },
      { label: "Notary", context: ctx(158, "Signature and stamp of Notary of the place of execution") },
    ],
  },
  {
    id: "9.6", title: "Financial Requirement", pages: [159, 166], applies: "always",
    submittedBy: "The authorised signatory and a Chartered Accountant (signature and stamp, membership no., firm's registration no., UDIN)", paper: LETTERHEAD, envelope: "technical", when: "with the bid",
    purpose: "The net worth of clause 36.1 (INR 240 crore at the end of FY 2025-26) and one liquidity route of clause 36.2 (turnover, PBDIT or a line of credit), the bidder's own or with its affiliates', certified by a Chartered Accountant",
    heading: ctx(159, "Format 9.6 FORMAT FOR FINANCIAL REQUIREMENT"),
    fields: [
      ...HEAD(159).filter((x) => x.key !== "fax"),
      F("affiliateSupport", "With the support of its Affiliates (strike out if not applicable)", "choice", "affiliateUsed", 159, "with the support of its Affiliates, (strike out if not applicable)"),
      F("netWorthCr", "Net worth demonstrated (₹ crore)", "number", "netWorthCr", 160, "(……..in words) as on the last date of Financial Year 2025-26."),
      F("netWorthWords", "Net worth in words", "text", null, 160, "(……..in words) as on the last date of Financial Year 2025-26."),
      F("nwAffiliates", "Net worth: affiliate(s) whose net worth is considered", "text", null, 160, "Name of Affiliate(s)whose net worth is to be considered", { when: "affiliate" }),
      F("nwRelationship", "Net worth: relationship with the Bidding Company", "text", null, 160, "Relationship with Bidding Company*", { when: "affiliate" }),
      F("memberNetWorth", "Each consortium member: name, net worth requirement, affiliates, relationship and net worth (one member per line)", "table", null, 161, "Net Worth Requirement to be met by Member: INR", { when: "consortium" }),
      F("liquidityRoute", "Liquidity criterion met through", "choice", "liquidityRoute", 161, "is fulfilling the minimum Annual Turnover Criteria"),
      F("turnoverCr", "Annual turnover demonstrated (₹ crore)", "number", "turnoverCr", 161, "by demonstrating an Annual Turnover of INR"),
      F("turnoverWords", "Annual turnover in words", "text", null, 161, "( in words) as on the end of Financial Year 2025-26."),
      F("toAffiliates", "Turnover: affiliate(s) whose annual turnover is considered", "text", null, 162, "Name of Affiliate(s)whose Annual Turnover is to be Considered", { when: "affiliate" }),
      F("toRelationship", "Turnover: relationship with the Bidding Company", "text", null, 162, "Relationship with Bidding Company*", { when: "affiliate" }),
      F("memberTurnover", "Each consortium member: name, turnover requirement, affiliates, relationship and turnover (one member per line)", "table", null, 162, "Annual Turnover Requirement to be met by Member: INR", { when: "consortium" }),
      F("pbditCr", "PBDIT demonstrated (₹ crore)", "number", "pbditCr", 163, "by demonstrating a PBDIT of INR"),
      F("pbditWords", "PBDIT in words", "text", null, 163, "(in words) as on the end of Financial Year 2025-26."),
      F("pbAffiliates", "PBDIT: affiliate(s) whose PBDIT is considered", "text", null, 164, "Name of Affiliate(s) whose PBDIT Is to be considered", { when: "affiliate" }),
      F("pbRelationship", "PBDIT: relationship with the Bidding Company", "text", null, 164, "Relationship with Bidding Company*", { when: "affiliate" }),
      F("memberPbdit", "Each consortium member: name, PBDIT requirement, affiliates, relationship and PBDIT (one member per line)", "table", null, 164, "PBDIT Requirement to be met by Member: INR", { when: "consortium" }),
      F("signatory", "Authorised signatory (name)", "text", "signatory", 165, "(Signature & Name of the Authorized Signatory)"),
      F("caMembership", "Chartered Accountant: membership no.", "text", null, 165, "Membership No.:"),
      F("caFirm", "Chartered Accountant's firm: registration no.", "text", null, 165, "Regn. No. of the CA’s Firm:"),
      F("udin", "UDIN", "text", null, 165, "UDIN:"),
      F("signedOn", "Date", "date", "date", 165, "Date:"),
    ],
    attachments: [
      { label: "Computation of net worth and annual turnover / PBDIT on the letterhead of the Chartered Accountant's firm, certified", context: ctx(166, "in a separate sheet on the letterhead of the Chartered Accountant’s Firm, provide details of computation of Net Worth and Annual Turnover/ PBDIT (as applicable) duly certified by the Chartered Accountant.") },
      { label: "Certified balance sheet, profit & loss account, schedules and cash flow statements, with all the notes to accounts", context: ctx(166, "Certified copies of Balance sheet, Profit & Loss Account, Schedules and Cash Flow Statements are to be enclosed in complete form along with all the Notes to Accounts.") },
      { label: "Line-of-credit route: the lender's in-principle sanction letter, as an annexure", context: ctx(166, "such document shall be separately submitted by the bidder as Annexure to Format-9.6 as part of the bidder’s Response to RfS.") },
      { label: "An affiliate's finances used: its board resolution to fund the equity and furnish the PBG and the CBG", context: ctx(166, "Board Resolution from the respective Affiliate(s), undertaking to contribute the required equity funding and submit Performance Bank Guarantees & Contract Bank Guarantee") },
      { label: "An affiliate's finances used: evidence of the relationship, certified by a practicing company secretary or chartered accountant", context: ctx(160, "documentary evidence to establish the relationship, duly certified by a practicing company secretary/ chartered accountant is required to be attached with the format.") },
    ],
    notes: [{ label: "Without the affiliate's resolution the bid is non-responsive", context: ctx(166, "In case of non-submission of requisite Board Resolution from the respective Affiliate(s), the bid shall be considered as non-responsive.") }],
  },
  {
    id: "9.7", title: "Undertaking: not a defaulter, not blacklisted", pages: [167, 167], applies: "always",
    submittedBy: "The authorised signatory of the bidder", paper: BIDDER_LETTERHEAD, envelope: "technical", when: "with the bid",
    purpose: "As on the last date of bid submission, neither the bidder nor an affiliate is a defaulter to any lender, and none of them, a consortium member or their directors is barred or blacklisted by a government agency, a multilateral lender or the United Nations",
    heading: ctx(167, "Format 9.7 FORMAT FORUNDERTAKING FOR NOT DEFAULTER"),
    fields: [
      F("rfsNo", "RfS number", "text", "rfsNo", 167, "in respect to our response to RfS vide RfS No."),
      F("rfsDate", "RfS date", "date", "rfsDate", 167, "in respect to our response to RfS vide RfS No. dated"),
      F("bidDeadline", "Last date of bid submission", "date", "bidDeadline", 167, "(Insert last date of bid submission)"),
      F("bidder", "Name of the bidder", "text", "bidder", 167, "(insert name of the Bidder)"),
      F("signatory", "Authorised signatory (name)", "text", "signatory", 167, "(Name and Signature of the Authorized Signatory)"),
    ],
  },
  {
    id: "9.8", title: "Disclosure", pages: [168, 170], applies: "always",
    submittedBy: "Bidding Company / each member of the Consortium (authorised signatory)", paper: "Letterhead of the Bidding Company/ Each Member of Consortium", envelope: "technical", when: "with the bid",
    purpose: "Only this bidder of its group takes part; who its promoters are; compliance with the land-border order (clause 34.4) with its certificates; and awareness of the ALMM order for modules and cells",
    heading: ctx(168, "Format 9.8 FORMAT FOR DISCLOSURE"),
    fields: [
      ...HEAD(168, { ref: "Ref No.", tel: "Tel. #:" }),
      F("promoters", "Promoter(s) with direct / indirect control", "text", null, 169, "(enter name of the Promoter/Promoters)"),
      F("bidderName", "Bidding company / member of the consortium", "text", "bidder", 169, "(enter name of the bidding company/member in a consortium)"),
      F("rfsName", "Name of the RfS", "text", "title", 170, "(Enter the name of the RfS)"),
      F("dated", "Dated", "date", "date", 170, "Dated the -------------day of-------,20---"),
      ...SIGN(170),
    ],
    attachments: [{ label: "Certificates of compliance with the order of 23.02.2023 (the annexure to this format); the registration with the Competent Authority where it applies", context: ctx(169, "we are also enclosing necessary certificates (Annexure to this format) in support of the above compliance under the RfS.") }],
    notes: [{ label: "A false statement", context: ctx(169, "shall be suspended/debarred from participating in any of the upcoming Tender issued by DMRC as per “Suspension/Banning Policy, August 2019” of") }],
  },
  {
    id: "9.8A", title: "Declaration: restriction on procurement from certain countries", pages: [171, 172], applies: "always",
    submittedBy: "Bidding Company / each member of the Consortium (authorised signatory)", paper: "Letterhead of the Bidding Company/ Each Member of Consortium", envelope: "technical", when: "with the bid",
    purpose: "The declaration under the Ministry of Finance's order of 23.02.2023: the bidder is not from a country sharing a land border with India or, if it is, is registered with the Competent Authority",
    heading: ctx(171, "Format 9.8A DECLARATION FOR RESTRICTION ON PROCUREMENT FROM CERTAIN COUNTRIES:"),
    fields: [
      ...HEAD(171, { from: "(Insert name and address of Bidding Company/ Member of Consortium)", tel: "Tel#:" }),
      F("dated", "Dated", "date", "date", 172, "Dated the day of ,20…."),
      ...SIGN(172),
    ],
    attachments: [
      { label: "The order (OM) dated 23.02.2023", context: ctx(172, "Encl: OM dated 23.02.2023, as referred above.") },
      { label: "Where it applies: evidence of valid registration with the Competent Authority", context: ctx(172, "[Where applicable, evidence of valid registration by the Competent Authority shall be attached].") },
    ],
  },
  {
    id: "9.9", title: "Declaration of the proposed technology tie-up", pages: [173, 174], applies: "always",
    submittedBy: "The authorised signatory of the bidder", paper: BIDDER_LETTERHEAD, envelope: "technical", when: "with the bid",
    purpose: "The project as proposed: its location(s), the solar capacity for daytime power and for charging the battery, the battery in MW and MWh, the technology and the estimated annual generation",
    heading: ctx(173, "Format 9.9 DECLARATION BY THE BIDDER FOR THE PROPOSED TECHNOLOGY TIE-UP"),
    fields: [
      F("bidder", "Bidding Company / Lead Member of the Bidding Consortium", "text", "bidder", 173, "Name of Bidding Company / Lead Member of Bidding Consortium"),
      F("location", "Location(s) of the project", "textarea", "site", 173, "Location(s) of the Project"),
      F("solarDayMw", "Solar capacity (for daytime power) proposed (MW)", "number", "solarDayMw", 173, "Solar Capacity (for daytime power) proposed"),
      F("solarChargeMw", "Solar capacity (for BESS charging) proposed (MW)", "number", "solarChargeMw", 173, "Solar Capacity (for BESS charging) proposed"),
      F("bessMw", "BESS capacity proposed (MW)", "number", "bessMw", 173, "BESS Capacity proposed"),
      F("bessMwh", "BESS capacity proposed (MWh)", "number", "bessMwh", 173, "BESS Capacity proposed"),
      F("technology", "Technology proposed to be adopted for the project", "text", null, 173, "Technology Proposed to be adopted for the Project"),
      F("annualKwh", "Estimated annual generation of electrical energy (kWh)", "number", null, 173, "Estimated Annual Generation of Electrical Energy"),
      F("techBrief", "Brief about the proposed technology", "textarea", null, 173, "Brief about the proposed technology"),
      F("dated", "Dated", "date", "date", 174, "Dated the day of , 20…."),
      ...SIGN(174),
    ],
    notes: [{ label: "Technologies the format lists", context: ctx(173, "Crystalline Silicon Solar Cells and Modules Concentrator PV Modules Thin Film Modules Battery Energy Storage System Any Other Technology") }],
  },
  {
    id: "9.10", title: "Undertaking: corrupt and fraudulent practice", pages: [175, 175], applies: "always",
    submittedBy: "The authorised signatory of the bidder; each member of a JV / Consortium, countersigned by the bidder's signatory", paper: BIDDER_LETTERHEAD, envelope: "technical", when: "with the bid",
    purpose: "No fraudulent or corrupt practice, no agent or middleman, and no agency commission in the tender price",
    heading: ctx(175, "Format 9.10 UNDERTAKING FOR CORRUPT & FRAUDULENT PRACTICE"),
    fields: UNDERTAKING(175),
    notes: JV_NOTES(175),
  },
  {
    id: "9.11", title: "Copyright undertaking", pages: [176, 177], applies: "always",
    submittedBy: "The authorised signatory of the bidder; each member of a JV / Consortium, countersigned by the bidder's signatory", paper: BIDDER_LETTERHEAD, envelope: "technical", when: "with the bid",
    purpose: "The downloaded tender documents are used only to prepare this tender and, if it succeeds, for the works; not on any other project",
    heading: ctx(176, "Format 9.11 COPYRIGHT UNDERTAKING"),
    fields: UNDERTAKING(176),
    notes: JV_NOTES(177),
  },
  {
    id: "9.12", title: "Undertaking: not banned from business", pages: [178, 179], applies: "always",
    submittedBy: "The authorised signatory of the bidder; each member of a JV / Consortium, countersigned by the bidder's signatory", paper: BIDDER_LETTERHEAD, envelope: "technical", when: "with the bid",
    purpose: "No ban on business by DMRC, another metro organisation or the Ministries, and no work rescinded or terminated for non-performance in the last 3 years",
    heading: ctx(178, "Format 9.12 UNDERTAKING FOR NOT BANNED BUSINESS"),
    fields: UNDERTAKING(178),
    notes: JV_NOTES(178, 179),
  },
  {
    id: "9.14", title: "Undertaking of financial stability", pages: [181, 181], applies: "always",
    submittedBy: "The authorised signatory of the bidder; each member of a JV / Consortium, countersigned by the bidder's signatory", paper: BIDDER_LETTERHEAD, envelope: "technical", when: "with the bid",
    purpose: "No bankruptcy or insolvency in the last 3 years",
    heading: ctx(181, "Format 9.14 UNDERTAKING FOR FINANCIAL STABILITY"),
    fields: UNDERTAKING(181),
    notes: JV_NOTES(181),
  },
  {
    id: "9.15", title: "Undertaking: not on a defaulter's list", pages: [182, 182], applies: "always",
    submittedBy: "The authorised signatory of the bidder; each member of a JV / Consortium, countersigned by the bidder's signatory", paper: BIDDER_LETTERHEAD, envelope: "technical", when: "with the bid",
    purpose: "Not on a defaulter's list of EPF, ESI, GST or the Labour Department in the last 3 years",
    heading: ctx(182, "Format 9.15 UNDERTAKING FOR NOT IN DEFAULTER"),
    fields: UNDERTAKING(182),
    notes: JV_NOTES(182),
  },
  {
    id: "9.16", title: "Undertaking for the downloaded tender document", pages: [183, 184], applies: "always",
    submittedBy: "The authorised signatory of the bidder; each member of a JV / Consortium, countersigned by the bidder's signatory", paper: BIDDER_LETTERHEAD, envelope: "technical", when: "with the bid",
    purpose: "The complete tender documents, addenda and clarifications on the CPP portal have been downloaded, read, accepted unconditionally and considered in the financial bid",
    heading: ctx(183, "Format 9.16 UNDERTAKING FOR DOWNLOADED TENDER DOCUMENT"),
    fields: UNDERTAKING(183),
    notes: JV_NOTES(183, 184),
  },
  {
    id: "9.17", title: "Bank account for the refund of the Tender Security (EMD)", pages: [185, 186], applies: "emd-refund",
    submittedBy: "The authorised person of the bidder, with seal and date", paper: "Plain paper", envelope: "technical", when: "with the bid",
    purpose: "Where the tender security is paid by demand draft, banker's cheque, RTGS, NEFT or IMPS: the account it is refunded to, which is the account it was paid from",
    heading: ctx(185, "Format 9.17 DETAILS OF BANK ACCOUNT FOR REFUND OF TENDER SECURITY/ EARNEST MONEY DEPOSIT (EMD)"),
    fields: [
      F("firm", "Name of the firm / bidder", "text", "bidder", 185, "Name of the Firm/Bidder:"),
      F("address", "Complete address", "text", "address", 185, "Complete Address:", { inline: true }),
      F("bankName", "Name of the bank", "text", null, 185, "Name of the Bank:"),
      F("branch", "Branch", "text", null, 185, "Branch:"),
      F("branchAddress", "Address of the bank branch", "text", null, 185, "Address of the Bank Branch:"),
      F("accountHolder", "Name of the account holder", "text", null, 185, "Name of the account holder in bank:"),
      F("accountType", "Account type", "text", null, 185, "Account Type:"),
      F("accountNumber", "Account number", "text", null, 185, "Account Number:"),
      F("ifsc", "IFS code of the bank branch", "text", null, 185, "IFS Code of the bank branch:"),
      F("cancelledCheque", "Copy of a cancelled cheque submitted", "choice", null, 185, "Yes or No (Please tick)", { options: ["Yes", "No"] }),
      F("signatory", "Authorised person of the bidder", "text", "signatory", 185, "Signature of the Authorized person of the"),
    ],
    attachments: [{ label: "A copy of a cancelled cheque of the bidder / firm", context: ctx(185, "(A copy of cancelled cheque to be enclosed)") }],
    notes: [{ label: "Refunded to the paying account", context: ctx(186, "which shall be of same firm and account through which EMD/Tender Security has been paid to DMRC.") }],
  },
  {
    id: "9.18", title: "Covering Letter for the Financial Bid", pages: [187, 188], applies: "always",
    submittedBy: "Bidding Company / Lead Member of Consortium (authorised signatory)", paper: LETTERHEAD, envelope: "financial", when: "with the bid",
    purpose: "The letter of the financial package: the BOQ / pricing document of Section 8 has been submitted and the offer stays valid 120 days and until the PPA is signed. The tariff itself, a fixed amount in rupees to two decimals, is entered only in the BOQ on the portal",
    heading: ctx(187, "Format 9.18 COVERING LETTER FOR SUBMISSION OF FINANCIAL BID"),
    fields: [
      ...HEAD(187, { ref: "Ref No.", tel: "Tel. #:" }),
      F("bidderName", "Name of the bidder", "text", "bidder", 187, "(Insert Name of the Bidder)"),
      F("dated", "Dated", "date", "date", 188, "Dated the ----------day of --------, 20-------"),
      ...SIGN(188),
    ],
    notes: [
      { label: "As the portal instructs", context: ctx(188, "If the Bidder submits the financial bid in the Electronic Format CPP portal not in line with the instructions mentioned therein, then the bid shall be considered as non- responsive.") },
      { label: "A fixed amount; no conditions", context: ctx(188, "Tariff requirement shall be quoted as a fixed amount in Indian Rupees only.") },
      { label: "Words prevail over figures", context: ctx(188, "In the event of any discrepancy between the values entered in figures and in words, the values entered in words shall be considered.") },
      { label: "Two decimals", context: ctx(188, "Tariff should be in Indian Rupee upto two decimal places only.") },
    ],
  },
  {
    id: "9.19", title: "Performance Bank Guarantee and Contract Bank Guarantee (PBG / CBG)", pages: [189, 194], applies: "after-award",
    submittedBy: "The issuing bank: a Scheduled Commercial Bank based in India, or a branch in India of a scheduled foreign bank, on the SFMS platform", paper: `${STAMP}, as per the Stamp Act relevant to the place of execution, purchased in the bank's name`, envelope: "after the LoA", when: "the PBG within 30 days of the LoA, before the PPA; the CBG within 45 days of commissioning",
    purpose: "After the award: the Performance Bank Guarantee of INR 59.73 crore, valid to 6 months after the SCSD; and, on the same format, the Contract Bank Guarantee of one year's guaranteed offtake at the tariff, for the tenure of the PPA",
    heading: ctx(189, "Format 9.19 FORMAT FOR PERFORMANCE BANK GUARANTEE AND CONTRACT BANK GUARANTEE (PBG/CBG)"),
    fields: [
      F("madeOn", "Deed made on (day, month and year)", "text", null, 189, "This deed of Guarantee made this day of"),
      F("bankName", "Name of the bank", "text", null, 189, "(Full name of Bank)"),
      F("workName", "Name of the work as per the RfS", "text", "title", 189, "(Name of work as per RfS document)"),
      F("developer", "Name of the successful bidder (the Developer)", "text", "bidder", 189, "(Name of the successful Bidder)"),
      F("amount", "Performance Security amount (INR)", "text", "pbgAmount", 189, "a Performance Security for a total amount of Rs"),
      F("cbgAmount", "Contract Bank Guarantee amount (INR), on the same format after commissioning", "text", "cbgAmount", 189, "FORMAT FOR PERFORMANCE BANK GUARANTEE AND CONTRACT BANK GUARANTEE (PBG/CBG)"),
      F("bankSignatory", "The undersigned (for the bank)", "text", null, 189, "Now we, the Undersigned"),
      F("validTill", "Guarantee valid till (clause 19)", "date", null, 190, "(The initial period for which this Guarantee will be valid shall be as stated in Clause 19 of the RfS Document)"),
      F("claimBy", "Claim or demand to be served on or before", "date", null, 191, "if you serve upon us a written claim or demand on or before"),
      F("signedOn", "Signed and sealed on (day, month and year)", "text", null, 191, "(Month & Year) being herewith duly authorized."),
      F("bankOfficial", "Authorised bank official (name, designation)", "text", null, 192, "Signature of Authorized Bank officials"),
      F("witnesses", "Witnesses: name and address of each (one per line)", "table", null, 192, "in the presence of:"),
    ],
    notes: [
      ...SFMS_NOTES(192, 192, 193, 194),
      { label: "On the SFMS platform", context: ctx(193, "must be issued on the Structured Financial Messaging System (SFMS) platform.") },
      { label: "The Contract Bank Guarantee's amount (RfS 19.2)", context: ctx(50, "1 Year x AGEO x Applicable PPA Tariff") },
    ],
  },
  {
    id: "9.20", title: "Details of Work Executed", pages: [195, 197], applies: "always",
    submittedBy: "The tenderer; for a JV / Consortium, the Lead Member", paper: "Plain paper", envelope: "technical", when: "with the bid",
    purpose: "The work that meets the minimum eligibility of clause 35.1: one solar project of 20 MWp or one battery storage project of 20 MWh, completed in the last 7 years, or the MNRE designation; with the client's completion or commissioning certificate",
    heading: ctx(195, "Format 9.20 FORMAT FOR DETAILS OF WORK EXECUTED"),
    fields: [
      F("legalName", "Tenderer's legal name", "text", "bidder", 195, "Tenderer’s Legal Name"),
      F("date", "Date", "date", "date", 195, "Date"),
      F("memberName", "JV / Consortium member's legal name", "text", null, 195, "JV/Consortium Member’s legal name", { when: "consortium" }),
      F("leadName", "Lead Member's name", "text", "leadMember", 195, "Lead Member’s Name", { when: "consortium" }),
      F("contractNumber", "Contract number", "text", null, 195, "Contract Number"),
      F("scope", "Nature / scope of work", "textarea", "experienceProject", 195, "Nature / Scope of Work"),
      F("awardDate", "Contract award date", "date", null, 195, "Contract Award date"),
      F("employer", "Employer's name", "text", null, 195, "Employer’s Name"),
      F("employerAddress", "Employer's address, telephone / fax and e-mail", "textarea", null, 195, "Employer’s Address:"),
      F("participation", "% participation (individual, or as a JV / Consortium member)", "number", "experienceShare", 195, "Individual / JV/Consortium Member …………% Participation"),
      F("role", "Worked as", "choice", "experienceRole", 195, "Worked as EPC Contractor / Integrator / Aggregator / Developer"),
      F("criterion", "Eligibility criterion met (clause 35.1)", "choice", "experienceRoute", 196, "Details of successfully completed and commissioned"),
      F("details", "Details of the project: capacity, location and date of commissioning", "textarea", null, 196, "Details of successfully completed and commissioned"),
    ],
    attachments: [
      { label: "The client's completion / commissioning / performance certificate, with the employer's name and the signing person's designation stamped or typed", context: ctx(197, "Certificates having Name of Employer, and Name & Designation of person signing the certificate either stamped or typed.") },
      { label: "An affiliate's credentials used: its board resolution to make its resources and technical expertise available", context: ctx(197, "Board Resolution from the respective Affiliate(s) undertaking to make available all their resources and technical expertise to support for successful commissioning of the said project") },
    ],
    notes: [
      { label: "A consortium: the Lead Member's experience", context: ctx(196, "If the Bidder is a JV or Consortium, Lead Member has to fulfill the minimum eligibility criteria.") },
      { label: "Experience in another JV counts by participation", context: ctx(196, "minimum eligibility criteria will be considered as per their % participation in such JV / Consortium.") },
    ],
  },
];
