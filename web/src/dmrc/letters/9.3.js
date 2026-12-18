// Format 9.3: General Information Data of Bidder (DMRC ORE/01 RfS pp. 137-140).
// Syntax: web/src/seci/letters/index.js. Part B, a sheet for each member, is a JV / Consortium's only.
export default {
  omit: [],
  text: `# Format 9.3
# GENERAL INFORMATION DATA OF BIDDER

## A. TENDERER INFORMATION SHEET

| Tenderer’s Legal Name | {{legalName}} |
| Legal status of the Tenderer | {{legalStatus}} |
| In case of JV/Consortium, Legal name of each partner with percentage participation | {{members}} |
| Lead member of JV/Consortium | {{leadMember}} |
| Tenderer’s legal address in India, telephone numbers, fax numbers, email address for communication | {{legalAddress}}\\n{{phone}}\\n{{email}} |
| Tenderer’s authorized signatory (name, designation, address, contact no.) | {{signatoryDetails}} |
| Tenderer’s authorized representative (name, designation, address, contact no.) | {{representative}} |

FOLLOWING NEEDS TO BE SUBMITTED BY THE TENDERER: (by each member in case of JV/consortium) :
a) Memorandum & Article of Association in case of a Public/Private limited company.
b) In case of JV/Consortium, MOU/Agreement (duly notarized) entered into by the joint venture/ consortium members, containing intended percentage participation, nomination of Lead Member and division of responsibility to clearly define the work of each member etc.
c) Authorization/POA in favour of authorized signatory of tenderer to sign the tender, and also in favour of authorized representative of each member in case of JV/Consortium.

> Note: Tenderer’s authorized representative shall be deemed to have authority of the tenderer to receive and deliver any correspondence and attend meetings with DMRC related to the tender.

[only consortium] B. JV/CONSORTIUM MEMBER INFORMATION
{{memberInfo}}
`,
};
