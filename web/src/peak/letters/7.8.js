// Format 7.8: Disclosure, no group company bidding separately (SECI Peak Solar RfS PDF pp. 103-104). SECI's name and address
// stand where the format says "Enter Address of SECI", as Format 7.6 prints them. Syntax: web/src/seci/letters/index.js.
export default {
  omit: [],
  text: `# Format 7.8
# FORMAT FOR DISCLOSURE

> (To be submitted on the Letter Head of the Bidding Company/ Each Member of Consortium)

# DISCLOSURE

Ref.No. {{refNo}}
Date: {{date}}

From: {{bidder}}
{{address}}
Tel. #: {{phone}}
E-mail address#: {{email}}

To
Solar Energy Corporation of India Limited
F-300, Commercial Complex, World Trade Centre,
Nauroji Nagar, New Delhi-110029

Sub: Response to RfS No. {{rfsNo}} dated {{rfsDate}} for {{title}}.

Dear Sir/ Madam,

We hereby declare and confirm that only we are participating in the RfS Selection process for the RfS No. {{rfsNoBody}} and that our Parent, Affiliate or Ultimate Parent or any Group Company with which we have direct or indirect relationship are not separately participating in this selection process.

We further declare and confirm that in terms of the definitions of the RfS, M/s {{promoters}} (enter name of the Promoter/Promoters) is/are our Promoter(s), and has/have a direct/indirect Control in the bidding company as per the Companies Act 2013. No other entity has a direct/indirect Control in the bidding company except the entity(ies) mentioned above.

We further declare that the above statement is true & correct. We undertake that if at any stage it is found to be incorrect, in addition to actions applicable under the RfS/PPA including but not limited to cancellation of our response to this RfS and LoA/PPA as applicable, we, i.e. M/s {{bidderName}} (enter name of the bidding company/member in a consortium), including our Parent, Ultimate Parent, and our Affiliates shall be suspended/debarred from participating in any of the upcoming tenders issued by SECI for a period of 2 years from the date of default as notified by SECI.

We also understand that the above is in addition to the penal consequences that may follow from the relevant laws for the time being in force.

We further declare that we have read the provisions of Clause 33.4 of the RfS, and are complying with the requirements as per the referred OM dated 23.02.2023 except Sl. 17 of the OM, including subsequent amendments and clarifications thereto. Accordingly, we are also enclosing necessary certificates (Annexure to this format) in support of the above compliance under the RfS. We understand that in case of us being selected under this RfS, any of the above certificates is found false, SECI shall take appropriate action as deemed necessary.

We further declare that we are fully aware of the binding provisions of the ALMM Order and the Lists(s) thereunder, while quoting the tariff in RfS for {{rfsName}} (Enter the name of the RfS).

We further understand that the solar PV modules and solar PV cells used in the Projects under this RfS shall be from the models and manufacturers included in ALMM List-I (for solar PV modules) and ALMM List-II (for solar PV cells) as published by MNRE and valid as on the date of invoicing of such modules.

We also further understand and accept that we shall be liable for penal action, including but not limited to blacklisting and invocation of Performance Bank Guarantee, if we are found not complying with the provisions of ALMM Order, including those mentioned above.

Dated the {{dated}}
Thanking you,
We remain,
Yours faithfully,

{{signatory}}
Name, Designation, Seal and Signature of Authorized Person in whose name Power of Attorney/ Board Resolution/ Declaration.
`,
};
