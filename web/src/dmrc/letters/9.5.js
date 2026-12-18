// Format 9.5: Consortium Agreement (DMRC ORE/01 RfS pp. 151-158). Syntax: web/src/seci/letters/index.js.
// Written for a Lead Member and one other member; further members ("Member-n") are listed in their
// own blanks, as the format asks.
export default {
  omit: ["witnesses"],
  text: `# Format 9.5
# FORMAT FOR CONSORTIUM AGREEMENT

> (To be stamped in accordance with Stamp Act, the Non-Judicial Stamp Paper of Appropriate Value)

THIS Consortium Agreement (“Agreement”) executed on this {{executedOn}} between M/s {{lead}} [Insert name of Lead Member] a Company incorporated under the laws of {{leadLaw}} and having its Registered Office at {{leadOffice}} (hereinafter called the “Member-1”, which expression shall include its successors, executors and permitted assigns) and M/s {{member2}} a Company incorporated under the laws of {{member2Law}} and having its Registered Office at {{member2Office}} (hereinafter called the “Member-2”, which expression shall include its successors, executors and permitted assigns), {{otherMembers}} [The Bidding Consortium should list the details of all the Consortium Members] for the purpose of submitting response to RfS and execution of Power Purchase Agreement (in case of award), against RfS No. {{rfsNo}} dated {{rfsDate}} issued by Delhi Metro Rail Corporation Limited (DMRC) a Company incorporated under the Companies Act, 2013, and having its Registered Office {{dmrcOffice}}

WHEREAS each Member individually shall be referred to as the “Member” and all of the Members shall be collectively referred to as the “Members” in this Agreement.

WHEREAS DMRC desires to purchase Power under RfS for {{title}} (insert title of the RfS);

WHEREAS, DMRC had invited response to RfS vide its Request for Selection (RfS) dated {{rfsDate}}

WHEREAS the RfS stipulates that in case response to RfS is being submitted by a Bidding Consortium, the Members of the Consortium will have to submit a legally enforceable Consortium Agreement in a format specified by DMRC wherein the Consortium Members have to commit equity investment of a specific percentage for the Project.

NOW THEREFORE, THIS AGREEMENT WITNESSTH AS UNDER:

In consideration of the above premises and agreements all the Members in this Bidding Consortium do hereby mutually agree as follows:

1. We, the Members of the Consortium and Members to the Agreement do hereby unequivocally agree that Member-1 (M/s {{lead}}), shall act as the Lead Member as defined in the RfS for self and agent for and on behalf of Member-2, ……., Member-n and to submit the response to the RfS.

2. The Lead Member is hereby authorized by the Members of the Consortium and Members to the Agreement to bind the Consortium and receive instructions for and on their behalf.

3. Notwithstanding anything contrary contained in this Agreement, the Lead Member shall always be liable for the equity investment obligations of all the Consortium Members i.e. for both its own liability as well as the liability of other Members.

4. The Lead Member shall be liable and responsible for ensuring the individual and collective commitment of each of the Members of the Consortium in discharging all of their respective equity obligations.

5. The Members of the Consortium hereby agree and undertake that, notwithstanding anything to the contrary contained in this Agreement, each Member shall be jointly and severally liable to DMRC for the due and punctual performance of all obligations, covenants, representations, warranties, undertakings, and responsibilities of the Consortium arising under or in connection with the RfS No. {{rfsNo}} dated {{rfsDate}}.

6. In the event of any default, breach, or non-performance by any Member of the Consortium, each of the other Members shall be equally responsible, without any limitation, for the performance and discharge of the entire obligations of the Consortium under the RfS No. {{rfsNo}} dated {{rfsDate}}.

7. The liability of the Members shall not be discharged, impaired, or otherwise affected by:
a. the insolvency, bankruptcy, dissolution, incapacity, or change in the constitution of any Member;
b. any forbearance, concession, waiver, or time granted by the DMRC to any Member; or
c. any variation, amendment, or modification of the RfS No. {{rfsNo}} dated {{rfsDate}}.

8. Each Member expressly waives any right to require the DMRC to first proceed against or enforce any other remedy against any other Member before enforcing its rights against such Member.

9. Subject to the terms of this Agreement, the share of each Member of the Consortium in the issued equity share capital of the Project Company is/shall be in the following proportion:

| Name | Percentage |
| Member 1 | {{share1}} |
| Member 2 | {{share2}} |
| Member n | {{shareN}} |
| Total | 100% |

We acknowledge that after the execution of the Transaction Document, the combined shareholding in the SPV/Project Company shall not fall below 51% at any time prior to 01 (one) year after the SCSD, except with the prior approval of DMRC.

10. The Lead Member, on behalf of the Consortium, shall inter alia undertake full responsibility for liaising with Lenders or through internal accruals and mobilizing debt resources for the Project, and ensuring that the SPD achieves Financial Closure and commencement of power supply in terms of the PPA.

11. In case of any breach of any equity investment commitment by any of the Consortium Members, the Lead Member shall be liable for the consequences thereof.

12. Except as specified in the Agreement, it is agreed that sharing of responsibilities as aforesaid and equity investment obligations thereto shall not in any way be a limitation of responsibility of the Lead Member under these presents.

13. It is further specifically agreed that the financial liability for equity contribution of the Lead Member shall not be limited in any way so as to restrict or limit its liabilities. The Lead Member shall be liable irrespective of its scope of work or financial commitments.

14. This Agreement shall be construed and interpreted in accordance with the Laws of India and courts at New Delhi alone shall have the exclusive jurisdiction in all matters relating thereto and arising thereunder.

15. It is hereby further agreed that in case of being selected as the Successful Bidder, the Members do hereby agree that they shall furnish the Performance Bank Guarantee / Contract Bank Guarantee in favour of DMRC in terms of the RfS.

16. It is further expressly agreed that the Agreement shall be irrevocable and shall form an integral part of the Power Purchase Agreement (PPA) and shall remain valid until the expiration or early termination of the PPA in terms thereof, unless expressly agreed to the contrary by DMRC.

17. The Lead Member is authorized and shall be fully responsible for the accuracy and veracity of the representations and information submitted by the Members respectively from time to time in the response to RfS.

18. It is hereby expressly understood between the Members that no Member at any given point of time, may assign or delegate its rights, duties or obligations under the PPA except with prior written consent of DMRC.

19. This Agreement
a) has been duly executed and delivered on behalf of each Member hereto and constitutes the legal, valid, binding and enforceable obligation of each such Member;
b) sets forth the entire understanding of the Members hereto with respect to the subject matter hereof; and
c) may not be amended or modified except in writing signed by each of the Members and with prior written consent of DMRC.

20. All the terms used in capitals in this Agreement but not defined herein shall have the meaning as per the RfS and PPA.

IN WITNESS WHEREOF, the Members have, through their authorized representatives, executed this present on the Day, Month and Year first mentioned above.

For M/s {{lead}} [Member 1]
{{leadSignatory}}
(Signature, Name & Designation of the person authorized vide Board Resolution Dated {{leadResolutionDate}})

For M/s {{member2}} [Member 2]
{{member2Signatory}}
(Signature, Name & Designation of the person authorized vide Board Resolution Dated {{member2ResolutionDate}})

Witnesses:
{{witnesses}}

Signature and stamp of Notary of the place of execution
`,
};
