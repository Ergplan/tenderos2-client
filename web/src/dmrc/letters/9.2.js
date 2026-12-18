// Format 9.2: Bank Guarantee towards the Tender Security / EMD (DMRC ORE/01 RfS pp. 128-133).
// Syntax: web/src/seci/letters/index.js. Issued by the bank on stamp paper; the notes on the SFMS
// platform and DMRC's bank (pp. 131-133) are shown with the format, not printed in the guarantee.
export default {
  omit: ["witnesses"],
  text: `# Format 9.2
# FORMAT FOR BANK GUARANTEE TOWARDS TENDER SECURITY / EARNEST MONEY DEPOSIT (EMD)

> (To be on non-judicial stamp paper of appropriate value as per Stamp Act relevant to place of execution)

1. KNOW ALL MEN by these presents that we {{bankName}} (Name of Bank) having our registered office at {{bankOffice}} (hereinafter called “the Bank”) are bound unto Delhi Metro Rail Corporation Limited (hereinafter called “the DMRC”) in the sum of Rs. {{amount:num}} for which payment will and truly to be made to the said DMRC, the Bank binds itself, its successors and assigns by these presents.

2. WHEREAS {{tenderer}} (Name of Tenderer) (hereinafter called “the Tenderer”) has submitted its tender dated {{tenderDate}} for {{workName}} (Name of the work as per RfS document) hereinafter called the tender.

3. AND WHEREAS the Tenderer is required to furnish a Bank Guarantee for the sum of Rs. {{amount:num}} as Tender Security against the Tenderer’s offer as aforesaid.

AND WHEREAS {{bankName}} (Name of Bank) have, at the request of the Tenderer, agreed to give this guarantee as hereinafter contained.

4. We further agree as follows:

(a) That the DMRC may without affecting this guarantee grant time or other indulgence to or negotiate further with the Tenderer in regard to the conditions contained in the said tender and thereby modify these conditions or add thereto any further conditions as may be mutually agreed upon between the DMRC and the Tenderer.

(b) That the guarantee hereinbefore contained shall not be affected by any change in the constitution of our Bank or in the constitution of the Tenderer.

(c) That this Guarantee commences from the date hereof and shall remain in force till {{validTill}} (date to be filled up as mentioned in Clause 18.2 of RfS document).

(d) That the expression ‘the Tenderer’ and ‘the Bank’ herein used shall, unless such an interpretation is repugnant to the subject or context, include their respective successors and assigns.

5. THE CONDITIONS OF THIS OBLIGATION ARE:

(a) If the Tenderer withdraws his Tender during the period of Tender validity specified in the RfS document, or

(b) If the Tenderer does not accept the correction of his tender price in terms of clause 18.7(b) of the RfS Document.

(c) If the Tenderer having been notified of the acceptance of his tender by the DMRC during the period of tender validity:
(i) Fails or refuses to furnish the Performance Security in accordance with clause 19 of the RfS Document and/or
(ii) Fails or refuses to enterer into a Power Purchase Agreement (PPA) within the time limit specified in clause 21 of the RfS Document.

We undertake to pay to the DMRC mere on demand without demur upto the above amount upon receipt of his first written demand, without the DMRC having to substantiate his demand provided that in his demand the DMRC will note that the amount claimed by him is due to him owning to the occurrence of any one or more of the conditions (a), (b), (c) mentioned above, specifying the occurred condition or conditions.

6. Notwithstanding anything contained herein:
(a) Our liability under this Bank Guarantee shall not exceed Rs. {{amount:num}} (Rupees {{amount:words}})
(b) This Bank Guarantee shall be valid upto {{validTill}}
(c) We are liable to pay the guarantee amount or part thereof under this Bank Guarantee only & only if you serve upon us a written claim or demand on or before {{claimBy}}

In witness whereof I/We of the bank have signed and sealed this guarantee on the {{signedOn}} (month & year) being herewith duly authorized.

For and on behalf of the Bank,
{{bankOfficial}}
Signature of Authorized Bank Official
Stamp/Seal of the Bank :

Signed, sealed and delivered for and on behalf of the Bank by the above named {{bankOfficial}} in the presence of:
{{witnesses}}
`,
};
