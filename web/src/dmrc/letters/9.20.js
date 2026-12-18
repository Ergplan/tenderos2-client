// Format 9.20: Details of Work Executed (DMRC ORE/01 RfS pp. 195-197). Syntax:
// web/src/seci/letters/index.js. The three criteria of clause 35.1 are alternatives: the one claimed
// in the particulars is kept and the others struck out.
export default {
  omit: [],
  text: `# Format 9.20
# FORMAT FOR DETAILS OF WORK EXECUTED

| Tenderer’s Legal Name | {{legalName}} |
| Date | {{date}} |
| JV/Consortium Member’s legal name | {{memberName}} |
| Lead Member’s Name | {{leadName}} |

> (To meet the requirement as stipulated under clause 35.1 pertaining to Minimum Eligibility Criteria of the RFS Document)

## Details of Work Executed

| Contract Number | {{contractNumber}} |
| Nature / Scope of Work | {{scope}} |
| Contract Award date | {{awardDate}} |
| Employer’s Name | {{employer}} |
| Employer’s Address:\\nTelephone / Fax number:\\nE Mail: | {{employerAddress}} |
| Role in Contract & % Participation | Individual / JV/Consortium Member {{participation}}% Participation\\nWorked as {{role}} |

[if criterion=Ground-mounted grid-interactive solar project of 20 MWp or more] Details of successfully completed and commissioned atleast one Ground mounted Grid interactive Solar Power Project of capacity of 20 MWp or more as an EPC Contractor / Integrator / Aggregator / Developer in the last 7 years as on the bid submission deadline
{{details}}

[if criterion=Grid-interactive battery storage project of 20 MWh or more] Details of Successfully completed and commissioned atleast one Grid interactive Battery Energy Storage Systems Project of capacity of 20MWh or more as an EPC Contractor / Integrator / Aggregator / Developer in the last 7 years as on the bid submission deadline
{{details}}

[if criterion=Renewable Energy Implementing Agency for solar designated by MNRE] Details of designated Renewable Energy Implementation Agency as per MNRE
{{details}}

> NOTE:
> If the Bidder is a JV or Consortium, Lead Member has to fulfill the minimum eligibility criteria.
> If the Bidder/Lead Member is claiming minimum eligibility criteria through a work with different JV / Consortium, then, minimum eligibility criteria will be considered as per their % participation in such JV / Consortium.
> For meeting minimum eligibility criteria, Bidder/Lead member is permitted to use credentials of their Affiliate with requisite Board Resolutions as defined under Format 9.20.

> The supporting Certificates (as per clause 35.1) shall only be considered for evaluation, if:
> (i) Certificates having Name of Employer, and Name & Designation of person signing the certificate either stamped or typed.
> Or
> (ii) Certificates having Name of Employer, and Designation of person signing the certificate either stamped or typed.

> In case of the Bidder choosing to meet the Technical criteria through its Affiliate, then, Board Resolution from the respective Affiliate(s) undertaking to make available all their resources and technical expertise to support for successful commissioning of the said project, shall be separately submitted by the bidder as Annexure to Format-9.20 as part of the bidder’s Response to RfS. In case of non-submission of requisite Board Resolution from the respective Affiliate(s), the bid shall be considered as non-responsive.
> In this case, Successful Bidder is required to submit Board Resolution of Parent Company before signing of PPA, if required by DMRC
`,
};
