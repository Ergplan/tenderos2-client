// Format 9.19: Performance Bank Guarantee and Contract Bank Guarantee (DMRC ORE/01 RfS pp. 189-194).
// Syntax: web/src/seci/letters/index.js. Printed here for the Performance Bank Guarantee (INR 59.73
// crore); the same format serves the Contract Bank Guarantee after commissioning, for one year's
// guaranteed offtake at the tariff (the blank "cbgAmount" shows it beside the format). The notes on
// the SFMS platform and DMRC's bank (pp. 192-194) are shown with the format.
export default {
  omit: ["cbgAmount", "witnesses"],
  text: `# Format 9.19
# FORMAT FOR PERFORMANCE BANK GUARANTEE AND CONTRACT BANK GUARANTEE (PBG/CBG)

> (To be on non-judicial stamp paper of appropriate value as per Stamp Act relevant to place of execution)

1. This deed of Guarantee made this {{madeOn}} (month & year) between Bank of {{bankName}} (hereinafter called the "Bank") of the one part, and Delhi Metro Rail Corporation Limited (hereinafter called "the DMRC" or “the User”) of the other part.

2. Whereas Delhi Metro Rail Corporation Limited has awarded the contract for {{workName}} (Name of work as per RfS document) (hereinafter called the "Contract") to {{developer}} (Name of the successful Bidder) (hereinafter called “the Developer”).

3. AND WHEREAS the Developer is bound by the said Contract to submit to the DMRC a Performance Security for a total amount of Rs. {{amount:num}} (Rupees {{amount:words}}) (Amount in figures and words).

4. Now we, the Undersigned {{bankSignatory}} (Name of the Bank) being fully authorized to sign and to incur obligations for and on behalf of and in the name of {{bankName}} (Full name of Bank), hereby declare that the said Bank will guarantee the DMRC the full amount of Rs. {{amount:num}} (Amount in figures and Words) as stated above.

5. NOW THEREFORE, we hereby affirm that we are the Guarantor and responsible to you, on behalf of the Developer and we hereby unconditionally, irrevocably and without demur undertake to immediately pay to the DMRC upon first written demand and without cavil or argument, any sum or sums within limits of {{amount}} (Amount of Guarantee) as aforesaid without reference to the Developer and without your needing to prove or show grounds or reasons for your demand for the sum specified therein. The Bank shall pay to the DMRC any money so demanded notwithstanding any dispute/disputes raised by the Developer in any suit or proceedings pending before any Court, Tribunal or Arbitrator/s relating thereto and the liability under this guarantee shall be absolute and unequivocal.

6. This Guarantee is valid till {{validTill}} (The initial period for which this Guarantee will be valid shall be as stated in Clause 19 of the RfS Document).

7. At any time during the period in which this Guarantee is still valid, if the DMRC agrees to grant a time extension to the Developer or if the Developer fails to complete the Project (defined in RfS document) within the time of completion as stated in the Contract, or fails to discharge himself of the liability or damages or debts as stated under Para 5, above, it is understood that the Bank will extend this Guarantee under the same conditions for the required time on demand by the DMRC and at the cost of the Developer.

8. The Bank agrees that no change, addition, modifications to the terms of the Power Purchase Agreement or to any documents, which have been or may be made between the DMRC and the Developer, will in no way release us from the liability under this Guarantee, and the Bank, hereby, waives any requirement for notice of any such change, addition or modification to the Bank.

9. The Guarantee hereinbefore contained shall not be affected by any change in the Constitution of the Bank or of the Developer.

10. The neglect or forbearance of the DMRC in enforcement of payment of any moneys, the payment whereof is intended to be hereby secured or the giving of time by the DMRC for the payment hereof shall in no way relieve the bank of their liability under this deed.

11. The expressions "the DMRC", "the Bank" and "the Developer” hereinbefore used shall include their respective successors and assigns.

12. Notwithstanding anything contained herein:
(a) Our liability under this Bank Guarantee shall not exceed Rs. {{amount:num}} (Rupees {{amount:words}})
(b) This Bank Guarantee shall be valid up to {{validTill}}
(c) We are liable to pay the guarantee amount or part thereof under this Bank Guarantee only & only if you serve upon us a written claim or demand on or before {{claimBy}}

In witness whereof I/We of the bank have signed and sealed this guarantee on the {{signedOn}} (Month & Year) being herewith duly authorized.

For and on behalf of the {{bankName}} Bank.
{{bankOfficial}}
Signature of Authorized Bank officials
Stamp/Seal of the Bank

Signed, sealed and delivered for and on behalf of the Bank by the above named. in the presence of:
{{witnesses}}
`,
};
