// Annexure M, Format 1: Undertaking regarding VGF Eligibility (SECI Peak Solar RfS PDF pp. 147-149),
// with the bid when VGF is claimed. Syntax: web/src/seci/letters/index.js. SECI's name and address
// stand where the format asks for them ("[SECI – Name and address]"), as Format 7.6 prints them.
// The Point System table is printed as the RfS prints it, its "Points Claimed" column left to be
// filled in by hand: the table blank `points` (one text for the whole breakdown) is the bidder's
// working note and is not printed, as Annexure-C's checklist. Item 4 keeps the RfS's
// "under Clause of the RfS" (the clause number is missing in the RfS).
export default {
  omit: ["points"],
  text: `# Annexure – M
# Format 1
# Undertaking regarding VGF Eligibility

> [To be submitted on the letter head of the Lead Bidder]

To,
Solar Energy Corporation of India Limited
F-300, Commercial Complex, World Trade Centre,
Nauroji Nagar, New Delhi-110029
Date: {{date}}

Subject: Undertaking regarding points obtained and eligibility for VGF – RfS No. {{rfsNo}} for {{title}}

We, {{bidder}}, hereby undertake and confirm as follows:

1. We [[claiming=are|are]]/ [[claiming=are not|are not]] claiming VGF under the RfS.

2. The Project is scheduled to be commissioned up to {{commissioning}}.

3. The points obtained against each component of the Point System (Annexure L) are as under:

| Sr. No. | BESS Components | Points | Points Claimed |
| 1 (a) | Battery Cell | 40 | |
| 1 (b) | BMS | 5 | |
| 2 | Battery Pack Material (excluding cell), which consists of battery pack, busbars, thermocouples, cables, enclosure, cooling plates | 12 | |
| 3(a) | Battery Container (excluding cell and battery packs) | 8 | |
| 3(b) | HVAC System | 4 | |
| 3(c) | Fire Suppression | 3 | |
| 3(d) | Electricals (HV Panels, cables\\netc.) | 4 | |
| 4 | EMS | 4 | |
| 5 | PCS | 3 | |
| 6 | Transformer, Switch Gear and associated equipment | 8 | |
| 7 | Civil Work, Land and enabling infrastructure | 9 | |
| Total | | 100 | |

4. On the above basis, the Project [[meets=meets|meets]]/ [[meets=does not meet|does not meet]] the minimum points of {{minPoints}} required for VGF eligibility under Clause of the RfS.

5. For Existing Installations where BESS is being added, Full Points will be deemed to be awarded for Sr. No 6 and Sr. No. 7 above i.e. 17 POINTS, subject to the timelines indicated above.

6. The points indicated against each item cannot be partially awarded except in Sr.No. 1 (b) (BMS) and Sr.No. 4 (EMS), where the breakup has been specifically mentioned.

7. The items mentioned at Sr.No. 5, 6 and 7 shall be excluded from the point system for commissioning after 31.03.2028. Hence, the total maximum points after this date are 80 points.

8. The VGF indicated would be eligible only for timely commissioning of the project. In the event of commissioning being delayed beyond the cut-off date, the VGF eligible would be reduced at the rate of Rs. 50,000 per MWh. The commissioning, however, would be permitted by extending this reduced VGF. The cumulative reduction in the VGF would be restricted to Rs 2,00,000/- per MWh. Delay beyond 6 months would result in ineligibility for claiming VGF.

9. A certificate of our Statutory Auditor, on its letter head, certifying the points claimed for the above components is enclosed with our bid.

10. We acknowledge that the VGF guidelines shall be binding on us, and that any misrepresentation will attract action under the RfS, including forfeiture and recovery of VGF.

For and on behalf of {{bidder}}

Authorised Signatory:
Name / Designation: {{signatory}}
Date / Place: {{date}} / {{place}}
(Company seal)
`,
};
