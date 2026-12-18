// Format 9.9: Declaration by the bidder for the proposed technology tie-up (DMRC ORE/01 RfS
// pp. 173-174). Syntax: web/src/seci/letters/index.js.
export default {
  omit: [],
  text: `# Format 9.9
# DECLARATION BY THE BIDDER FOR THE PROPOSED TECHNOLOGY TIE-UP

> (To be Submitted on the letterhead of the Bidder)

| 1 Name of Bidding Company / Lead Member of Bidding Consortium | {{bidder}} |
| 2 Location(s) of the Project | {{location}} |
| 3 Solar Capacity (for daytime power) proposed | {{solarDayMw}} MW |
| Solar Capacity (for BESS charging) proposed | {{solarChargeMw}} MW |
| 4 BESS Capacity proposed | {{bessMw}} MW / {{bessMwh}} MWh |
| 5 Technology Proposed to be adopted for the Project | {{technology}} |
| 6 Estimated Annual Generation of Electrical Energy | {{annualKwh}} kWh |
| 7 Brief about the proposed technology\\nCrystalline Silicon Solar Cells and Modules\\nConcentrator PV Modules\\nThin Film Modules\\nBattery Energy Storage System\\nAny Other Technology | {{techBrief}} |

Dated the {{dated}}

Thanking you,
We remain,
Yours faithfully,

{{signatory}}
Name, Designation, Seal and Signature of Authorized Person in whose name Power of Attorney/ Board Resolution/ Declaration.
`,
};
