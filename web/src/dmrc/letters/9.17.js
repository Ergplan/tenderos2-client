// Format 9.17: Details of the bank account for the refund of the Tender Security / EMD (DMRC ORE/01
// RfS pp. 185-186). Syntax: web/src/seci/letters/index.js.
export default {
  omit: [],
  text: `# Format 9.17
# DETAILS OF BANK ACCOUNT FOR REFUND OF TENDER SECURITY/ EARNEST MONEY DEPOSIT (EMD)

> (Applicable if EMD/Tender Security deposited through Demand Draft/Banker’s Cheque/ RTGS/ NEFT/ IMPS)

| 1. Name of the Firm/Bidder: | {{firm}} |
| 2. Complete Address: | {{address}} |
| 3. Name of the Bank: | {{bankName}} |
| 4. Branch: | {{branch}} |
| 5. Address of the Bank Branch: | {{branchAddress}} |
| 6. Name of the account holder in bank: | {{accountHolder}} |
| 7. Account Type: | {{accountType}} |
| 8. Account Number: | {{accountNumber}} |
| 9. IFS Code of the bank branch: | {{ifsc}} |

10. Whether a copy of cancelled cheque of the bidder/firm submitted: [[cancelledCheque=Yes|Yes]] or [[cancelledCheque=No|No]] (Please tick) (A copy of cancelled cheque to be enclosed)

{{signatory}}
Signature of the Authorized person of the Bidder with seal & date

> Notes:-
> a) EMD/Tender Security will be refunded through NEFT/RTGS/IMPS/DD/Bankers Cheque / any other mode of payment, in the name of firm and bank account mentioned in this annexure, which shall be of same firm and account through which EMD/Tender Security has been paid to DMRC.
> b) EMD/Tender Security shall be paid in compliance with Clause 18 of RfS document.
`,
};
