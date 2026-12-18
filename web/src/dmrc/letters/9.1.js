// Format 9.1: Covering Letter, with Appendix-I, the design undertaking (DMRC ORE/01 RfS pp. 120-126).
// Syntax: web/src/seci/letters/index.js. Para 2 lists the three ways the tender security is paid:
// the one chosen in the particulars is kept and the others struck off, as the format asks.
export default {
  omit: [],
  text: `# Format 9.1
# COVERING LETTER

> (The Covering Letter should be submitted on the Letter Head of the Bidding Company/ Lead Member of Consortium)

Ref. No. {{refNo}}
Date: {{date}}

From: {{bidder}}
{{address}}
Tel.#: {{phone}}
Fax#: {{fax}}
E-mail address# {{email}}

To
Delhi Metro Rail Corporation Ltd.
Metro Bhawan, Fire Brigade Lane, Barakhambha Road, New Delhi - 110001

Sub: Response to RfS No. {{rfsNo}} dated {{rfsDate}} for {{title}}

Dear Sir/ Madam,

We, the undersigned {{bidder}} [insert name of the ‘Bidder’] having read, examined and understood in detail the RfS including Qualification Requirements in particular, terms and conditions of the PPA for supply of power for the Term of the PPA to DMRC, hereby submit our response to RfS.

We confirm that in response to the aforesaid RfS, neither we nor any of our Ultimate Parent Company/ Parent Company/ Affiliate/ Group Company has submitted response to RfS other than this response to RfS, directly or indirectly, in response to the aforesaid RfS (as mentioned in Format 9.8 under Disclosure)

We are submitting application for the development of following Project

| Project No. | Capacity | Location(s) of Project (Village, Tehsil, Dist., State) | Interconnection Substation(s) Point Details |
| 1 | Solar – {{solarDayMw}} (MW) for daytime power\\nSolar for BESS charging - {{solarChargeMw}} (MW)\\nBESS capacity - {{bessMw}} (MW) / {{bessMwh}} (MWh) Single discharge cycle | {{location}} | {{substation}} |

1. *We give our unconditional acceptance to the RfS, dated {{acceptedRfsDate}} [Insert date in dd/mm/yyyy], and standard PPA documents attached thereto, issued by DMRC. In token of our acceptance to the RfS, and PPA documents along with the amendments and clarifications issued by DMRC, the same have been digitally signed by us and enclosed with the response to RfS. We shall ensure that the PPA is executed as per the provisions of the RfS and provisions of PPA and shall be binding on us. Further, we confirm that we will commence power supply from the full Project capacity within the deadline as per key details of Bid Information Sheet of the RfS.

2. Earnest Money Deposit (EMD):- (Please read Clause 18 carefully before filling)

[if emdRoute=Bank Guarantee (Format 9.2)] We have enclosed EMD of {{emdAmount}} (Insert Amount), in the form of Bank Guarantee No. {{emdNumber}} [Insert bank guarantee number] dated {{emdDate}} [Insert date of bank guarantee] as per Format 9.2 from {{emdIssuer}} [Insert name of bank providing bank guarantee] and valid up to {{emdValidUpTo}} in terms of Clause No. 18 of this RfS.

OR

[if emdRoute=RTGS / NEFT / IMPS] We have submitted Tender Security Amount through RTGS/NEFT/IMPS Transaction No. {{emdNumber}} of {{emdAmount}} (Insert Amount) on dated {{emdDate}} [Insert date of Transaction]. The scanned copies of transaction of this payment including e-receipt is uploaded against Format 9.2.

OR

[if emdRoute=DD / Pay Order / Banker's Cheque / FDR] We have submitted Tender Security Amount through DD/ Pay Order/ Banker’s Cheque/ FDR vide Transaction No. {{emdNumber}} of {{emdAmount}} (Insert Amount) on dated {{emdDate}} [Insert date of Transaction]. The scanned copies of transaction of this payment is uploaded against Format 9.2 and 9.2A.

> (Strike off whichever is not applicable)

3. We hereby declare that in the event our Project get selected and we are not able to submit Bank Guarantee of the requisite value towards PBG, within due time as mentioned in Clause 19 of this RfS on issue of LoA by DMRC and/ or we are not able to sign PPA with DMRC within the timeline as stipulated in the RfS, DMRC shall have the right to encash the EMD submitted by us.

4. We have submitted our response to RfS strictly in Formats prescribed in Section 9 (Sample Forms and Formats) of this RfS, without any deviations, conditions and without mentioning any assumptions or notes in the said Formats.

5. Acceptance:- We hereby unconditionally and irrevocably agree and accept that the decision made by DMRC in respect of any matter regarding or arising out of the RfS shall be binding on us. We hereby expressly waive and withdraw any deviations from the provisions of the RfS and all claims in respect of this process.

We also unconditionally and irrevocably agree and accept that the decision made by DMRC in respect of award of Project in line with the provisions of the RfS, shall be binding on us.

6. Familiarity with Relevant Indian Laws & Regulations:- We confirm that we have studied the provisions of the relevant Indian Laws and Regulations as required to enable us to submit this response to RfS and execute the PPA, in the event of our selection as Successful Bidder.

7. In case of our selection as the Successful bidder under the scheme and the project being executed by a Special Purpose Vehicle (SPV) incorporated by us which shall be our subsidiary, we shall infuse necessary equity to the requirements of RfS. Further we will submit a Board Resolution prior to signing of PPA with DMRC, committing total equity infusion in the SPV as per the provisions of RfS/ PPA.

8. We are submitting our response to the RfS with formats duly signed as desired by you in the RfS online for your consideration.

9. It is confirmed that our response to the RfS is consistent with all the requirements of submission as stated in the RfS, including all clarifications and amendments and subsequent communications from DMRC.

10. The information submitted in our response to the RfS is correct to the best of our knowledge and understanding. We would be solely responsible for any errors or omissions in our response to the RfS.

11. We confirm that all the terms and conditions of our Bid are valid for a period of 120 days from the last date of submission of response to RfS.

We confirm that in the event of issuance of LoA under the RfS, the tariff indicated in the LoA shall be valid until the signing of PPA.

12. Contact Person
Details of the representative to be contacted by DMRC are furnished as under:

| Name | {{contactName}} |
| Designation | {{contactDesignation}} |
| Company | {{contactCompany}} |
| Address | {{contactAddress}} |
| Phone Nos. | {{contactPhone}} |
| Mobile Nos. | {{contactMobile}} |
| E-mail address | {{contactEmail}} |

13. We have neither made any statement nor provided any information in this Bid, which to the best of our knowledge is materially inaccurate or misleading. Further, all the confirmations, declarations and representations made in our Bid are true and accurate. In case this is found to be incorrect after our selection as Successful Bidder, we agree that the same would be treated as our event of default under PPA and consequent provisions of PPA shall apply.

Encl.: Appendix-I of the Covering Letter.

Dated the {{dated}}

Thanking you,
We remain,
Yours faithfully,

{{signatory}}
Name, Designation, Seal and Signature of Authorized Person in whose name Power of Attorney/ Board Resolution/ Declaration.

# Appendix-I to Covering Letter
# UNDERTAKING

We hereby undertake that the Project (Solar + BESS power plant) is designed to deliver power at delivery point considering the hourly indicative monthly schedule load requirement as provided in Annexure F, and, will comply with the requirements set out in clause 6.1 and 6.2 of RFS. The requirements set out in clause 6.1 and 6.2 will prevail over the submitted project capacity defined in Format 9.9 or anywhere in the submitted Bid.

{{signatory}}
STAMP & SIGNATURE OF AUTHORISED SIGNATORY(IES)
`,
};
