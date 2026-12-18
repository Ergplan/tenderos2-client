// Annexure M, Format 2: Statutory Auditor's Certificate regarding VGF Eligibility (SECI Peak Solar
// RfS PDF pp. 150-151), on the Statutory Auditor's letter head, with the bid when VGF is claimed.
// Syntax: web/src/seci/letters/index.js. SECI's name and address stand where the format asks for
// them ("[SECI – Name and address]"), as Format 7.6 prints them. As in Format 1, the Point System
// table is printed as the RfS prints it with its "Points Claimed" column to be filled in by hand;
// the table blank `points` is a working note and is not printed. The format has no place blank:
// "Date / Place:" carries the date only.
export default {
  omit: ["points"],
  text: `# Annexure – M
# Format 2
# Statutory Auditor's Certificate regarding VGF Eligibility

> [To be submitted at the time of bid submission only, on the letter head of the Statutory Auditor]

To,
Solar Energy Corporation of India Limited
F-300, Commercial Complex, World Trade Centre,
Nauroji Nagar, New Delhi-110029
Date: {{date}}

Subject: Certificate regarding points obtained and eligibility for VGF – RfS No. {{rfsNo}} for {{title}}

We, {{auditor}}, Statutory Auditors of {{bidder}} (the "Company"), have verified the books of account, records and supporting documents of the Company [and the relevant manufacturers / suppliers, to the extent applicable] in relation to the BESS proposed to be supplied for the Project under the above RfS.

Based on our verification, we certify that the points claimed for each component is as follows:

| Sr. No. | BESS Components | Points | Points Claimed |
| 1 (a) | Battery Cell | 40 | |
| 1 (b) | BMS | 5 | |
| 2 | Battery Pack Material (excluding cell), which consists of battery pack, busbars, thermocouples, cables, enclosure, cooling plates | 12 | |
| 3(a) | Battery Container (excluding cell and battery packs) | 8 | |
| 3(b) | HVAC System | 4 | |
| 3(c) | Fire Suppression | 3 | |
| 3(d) | Electricals (HV Panels, cables etc.) | 4 | |
| 4 | EMS | 4 | |
| 5 | PCS | 3 | |
| 6 | Transformer, Switch Gear and associated equipment | 8 | |
| 7 | Civil Work, Land and enabling infrastructure | 9 | |
| Total | | 100 | |

We further certify that the points claimed above are the same as those stated in the undertaking of the Lead Bidder dated {{undertakingDate}} submitted with the bid.

For {{auditor}}

Firm Registration No.: {{firmNo}}
Name of Partner: {{partner}}
Membership No.: {{membership}}
Signature and Seal
UDIN: {{udin}}
Date / Place: {{date}}
`,
};
