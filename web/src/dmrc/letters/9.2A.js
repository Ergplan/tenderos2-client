// Format 9.2A: Letter for issuance of an FDR by the bank (DMRC ORE/01 RfS pp. 134-135).
// Syntax: web/src/seci/letters/index.js. Issued by the bank, on its own stationery.
export default {
  omit: [],
  text: `# Format 9.2A
# FORMAT FOR LETTER FOR ISSUANCE OF FDR BY THE BANK

> (To be issued on Bank’s letter head only)

Date: {{letterDate}}

To,
The Delhi Metro Rail Corporation Limited
Metro Bhawan, Fire Brigade Lane, Barakhamba Road, New Delhi-110001

Dear Sir/Madam,

Sub: Issuance of FDR {{fdrNumber}} amounting to Rs {{amount:num}} valid till {{validTill}}

It is hereby certified that FDR bearing number {{fdrNumber}} amounting to Rs {{amount:num}} ({{amount:words}}) (Amount in figure and words) has been issued by {{bankName}} (Name of the Bank) branch address {{branchAddress}}. The maturity value is Rs {{maturityValue}} on dated {{maturityDate}}. This FDR has been issued on the request of M/s {{bidder}} (the Bidder/Contractor) under the Contract / RfS document No. {{rfsNo}}. This FDR shall be encashed/redeemed without any consent / letter from the bidder/contractor. M/s {{bidder}} (Name of the Bidder/Contractor) on the demand by M/s Delhi Metro Rail Corporation Limited. The Bidder/Contractor cannot encash/premature withdraw above FDR unless above original FDR is accompanied by the discharge letter/NOC/approval of DMRC This FDR has been issued by authorized signatory of the Bank.

For or on behalf of {{bankName}} (Name of the Bank)
Signature:
Name and Designation: {{bankSignatory}}
Stamp of Bank
`,
};
