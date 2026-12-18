// Format 9.6: Financial Requirement (DMRC ORE/01 RfS pp. 159-166). Syntax: web/src/seci/letters/index.js.
// The turnover and the PBDIT paragraphs are alternatives: the route chosen in the particulars is kept
// and the other struck out; on the line-of-credit route both are struck out and the sanction letter
// goes as an annexure (note iii), since the format has no paragraph for it. Exhibit (i) is a Bidding
// Company's and Exhibit (ii) a consortium's; "with the support of its Affiliates" is struck out when
// no Affiliate's finances are used.
export default {
  omit: [],
  text: `# Format 9.6
# FORMAT FOR FINANCIAL REQUIREMENT

> (This should be submitted on the Letter Head of the Bidding Company/Lead Member of Consortium)

Ref. No. {{refNo}}
Date: {{date}}

From: {{bidder}}
{{address}}
Tel.#: {{phone}}
E-mail address# {{email}}

To
Delhi Metro Rail Corporation Ltd.
Metro Bhawan, Fire Brigade Lane, Barakhambha Road, New Delhi- 110001

Sub: Response to RfS No. {{rfsNo}} dated {{rfsDate}} for {{title}}

Dear Sir/ Madam,

We certify that the Bidding Company/Member in a Bidding Consortium is meeting the financial eligibility requirements as per the provisions of the RfS. Accordingly, the Bidder[[affiliateSupport=Yes|, with the support of its Affiliates,]] (strike out if not applicable) is fulfilling the minimum Net Worth criteria, by demonstrating a Net Worth of Rs. {{netWorthCr}} Cr. ({{netWorthWords}} in words) as on the last date of Financial Year 2025-26.

This financial credentials has been calculated in accordance with instructions provided in Clause 36.1 & 36.8 of the RfS.

[only company] Exhibit (i): Applicable in case of Bidding Company
For the above calculations, we have considered the Net Worth by Bidding Company and/ or its Affiliate(s) as per following details:
Name of Bidding Company: {{bidder}}
Name of Affiliate(s)whose net worth is to be considered: {{nwAffiliates}}
Relationship with Bidding Company*: {{nwRelationship}}
Net Worth (Rs. Crore): {{netWorthCr}}

[only consortium] Exhibit (ii): Applicable in case of Bidding Consortium
(To be filled by each Member in a Bidding Consortium Separately)
Name of Member: [Insert name of the Member]
Net Worth Requirement to be met by Member: INR ------------- Crore
For the above calculations, we have considered Net Worth by Member in Bidding Consortium and/ or its Affiliate(s) per following details:
{{memberNetWorth}}

> *The column for “Relationship with Bidding Company” is to be filled only in case the financial capability of Affiliate has been used for meeting Qualification Requirements. Further, documentary evidence to establish the relationship, duly certified by a practicing company secretary/ chartered accountant is required to be attached with the format.

[if liquidityRoute=Annual turnover (RfS 36.2)] Further, we certify that the Bidding Company/ Member in the Bidding Consortium[[affiliateSupport=Yes|, with the support of its Affiliates,]] (strike out if not applicable) is fulfilling the minimum Annual Turnover Criteria, by demonstrating an Annual Turnover of INR {{turnoverCr}} Crore ({{turnoverWords}} in words) as on the end of Financial Year 2025-26.

[only company] [if liquidityRoute=Annual turnover (RfS 36.2)] Exhibit (i): Applicable in case of Bidding Company
For the above calculations, we have considered the Annual Turnover by Bidding Company and/ or its Affiliate(s) as per following details:
Name of Bidding Company: {{bidder}}
Name of Affiliate(s)whose Annual Turnover is to be Considered: {{toAffiliates}}
Relationship with Bidding Company*: {{toRelationship}}
Annual Turnover (Rs. Crore): {{turnoverCr}}

[only consortium] [if liquidityRoute=Annual turnover (RfS 36.2)] Exhibit (ii): Applicable in case of Bidding Consortium
(To be filled by each Member in a Bidding Consortium separately)
Name of Member: [Insert name of the member]
Annual Turnover Requirement to be met by Member: INR----------------------Crore
For the above calculations, we have considered Annual Turnover by Member in Bidding Consortium and/ or its Affiliate(s) as per following details:
{{memberTurnover}}

[if liquidityRoute=PBDIT (RfS 36.2)] Further, we certify that the Bidding Company/ Member in the Bidding Consortium[[affiliateSupport=Yes|, with the support of its Affiliates,]] (strike out if not applicable) is fulfilling the minimum Profit Before Depreciation Interest and Taxes (PBDIT) criteria as mentioned in the RfS, by demonstrating a PBDIT of INR {{pbditCr}} Crore ({{pbditWords}} in words) as on the end of Financial Year 2025-26.

[only company] [if liquidityRoute=PBDIT (RfS 36.2)] Exhibit (i): Applicable in case of Bidding Company
For the above calculations, we have considered the PBDIT by Bidding Company and/ or its Affiliate(s) as per following details:
Name of Bidding Company: {{bidder}}
Name of Affiliate(s) whose PBDIT Is to be considered: {{pbAffiliates}}
Relationship with Bidding Company*: {{pbRelationship}}
PBDIT (Rs. Crore): {{pbditCr}}

[only consortium] [if liquidityRoute=PBDIT (RfS 36.2)] Exhibit (ii): Applicable in case of Bidding Consortium
(To be filled by each Member in a Bidding Consortium separately)
Name of Member:[Insert name of the Member]
PBDIT Requirement to be met by Member: INR ------------- Crore
For the above calculations, we have considered PDBIT by Member in Bidding Consortium and/ or its Affiliate(s) as per following details:
{{memberPbdit}}

{{signatory}}
(Signature & Name of the Authorized Signatory)

(Signature and Stamp of CA)
Membership No.: {{caMembership}}
Regn. No. of the CA’s Firm: {{caFirm}}
UDIN: {{udin}}
Date: {{signedOn}}

> Note:
> (i) Along with the above format, in a separate sheet on the letterhead of the Chartered Accountant’s Firm, provide details of computation of Net Worth and Annual Turnover/ PBDIT (as applicable) duly certified by the Chartered Accountant.
> (ii) Certified copies of Balance sheet, Profit & Loss Account, Schedules and Cash Flow Statements are to be enclosed in complete form along with all the Notes to Accounts.
> (iii) In case of the Bidder choosing to meet the Liquidity criteria through an In-principle sanction letter, such document shall be separately submitted by the bidder as Annexure to Format-9.6 as part of the bidder’s Response to RfS.
> (iv) In case of the Bidder choosing to meet the Financial criteria through its Affiliate, then, Board Resolution from the respective Affiliate(s), undertaking to contribute the required equity funding and submit Performance Bank Guarantees & Contract Bank Guarantee (incase the Bidder fails to do so) in accordance with the RfS, shall be separately submitted by the bidder as Annexure to Format-9.6 as part of the bidder’s Response to RfS. In case of non-submission of requisite Board Resolution from the respective Affiliate(s), the bid shall be considered as non-responsive.
> In this case, Successful Bidder is required to submit Board Resolution of Parent Company before signing of PPA, if required by DMRC.
`,
};
