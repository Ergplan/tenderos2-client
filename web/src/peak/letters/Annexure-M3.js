// Annexure M, Format 3: Declaration of Not Claiming VGF (SECI Peak Solar RfS PDF p. 152), with the
// bid in place of Formats 1 and 2 when VGF is not claimed. Syntax: web/src/seci/letters/index.js.
// SECI's name and address stand where the format asks for them ("[SECI – Name and address]"), as
// Format 7.6 prints them.
export default {
  omit: [],
  text: `# Annexure – M
# Format 3
# Declaration of Not Claiming VGF

> [To be submitted on the letter head of the Lead Bidder]

To,
Solar Energy Corporation of India Limited
F-300, Commercial Complex, World Trade Centre,
Nauroji Nagar, New Delhi-110029
Date: {{date}}

Subject: Declaration of not claiming VGF – RfS No. {{rfsNo}} for {{title}}

We, {{bidder}}, hereby declare that we are not claiming Viability Gap Funding (VGF) for the Project under the above RfS, and that we shall implement the Project without VGF. We understand that this will not affect the evaluation of our bid, which shall be on the same basis as for all other Bidders.

For and on behalf of {{bidder}}

Authorised Signatory:
Name / Designation: {{signatory}}
Date / Place: {{date}} / {{place}}
(Company seal)
`,
};
