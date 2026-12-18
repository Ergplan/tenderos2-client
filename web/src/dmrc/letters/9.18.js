// Format 9.18: Covering Letter for the submission of the Financial Bid (DMRC ORE/01 RfS pp. 187-188).
// Syntax: web/src/seci/letters/index.js. The tariff is not in this letter: it is entered in the BOQ
// of Section 8 on the portal.
export default {
  omit: [],
  text: `# Format 9.18
# COVERING LETTER FOR SUBMISSION OF FINANCIAL BID

> (The Covering Letter should be submitted on the Letter Head of the Bidding Company/ Lead Member of Consortium)

Ref No. {{refNo}}
Date: {{date}}

From: {{bidder}}
{{address}}
Tel. #: {{phone}}
Fax#: {{fax}}
E-mail address# {{email}}

To
Delhi Metro Rail Corporation Ltd.
Metro Bhawan, Fire Brigade Lane, Barakhambha Road, New Delhi- 110001

Sub: Response to RfS No. {{rfsNo}} dated {{rfsDate}} for {{title}}.

Dear Sir/ Madam,

I/We, {{bidderName}} (Insert Name of the Bidder) have submitted the Financial Proposal i.e. BOQ/Pricing Document (Section 8) for selection of my/ our firm under RfS No. {{rfsNo}} issued by DMRC.

I/We agree that this offer shall remain valid for a period of 120 days from the due date of submission of the response to RfS and until the date of signing of PPA, and such further period as may be mutually agreed upon.

Dated the {{dated}}

Thanking you,
We remain,
Yours faithfully,

{{signatory}}
Name, Designation, Seal and Signature of Authorized Person in whose name Power of Attorney/ Board Resolution/ Declaration.

> Notes:
> 1. If the Bidder submits the financial bid in the Electronic Format CPP portal not in line with the instructions mentioned therein, then the bid shall be considered as non- responsive.
> 2. Tariff requirement shall be quoted as a fixed amount in Indian Rupees only. Conditional proposal shall be summarily rejected.
> 3. In the event of any discrepancy between the values entered in figures and in words, the values entered in words shall be considered.
> 4. Tariff should be in Indian Rupee upto two decimal places only.
`,
};
