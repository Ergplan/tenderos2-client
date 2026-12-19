// The application guide the help bot's fallback model answers from (docs/HELP.md), when no entry of
// web/src/help/faq.js matches the question. Plain text, written from docs/manual and the screens.
export const APP_GUIDE = `
TENDEROS: GUIDE TO THE APPLICATION

Answer only from this guide. If it does not cover a question, say so and suggest Send a comment in the sidebar. Never invent a button, a tab or a number; figures of a user's own bid are on the user's screen: say where to read them.

1. WHAT THE APPLICATION IS

TenderOS is a bid workspace for renewable power tenders in India. It shows a tender and its amendments with every condition and its page, takes the bidder's inputs step by step, sizes the plant with an optimiser for the lowest tariff at the target equity IRR, prices the bid in a 25-year financial model, gives that model as an Excel workbook of formulas, and fills the tender's formats as letters in Word or PDF. A bar over every screen reads "Beta version for demo": check every result independently before using it in a bid. On a demo licence it also shows the trial period and the days left.

2. SIGNING IN AND THE ACCOUNT

Sign in with email and password. There is no self-service reset: an administrator presses New password on the account and passes on the generated password. Your name at the bottom of the sidebar opens Account: Profile (name) and Change password (at least 8 characters, typed twice); Sign out is the icon beside it. A licence that has ended or been switched off cannot sign in until an administrator extends it or switches it on.

3. THE SIDEBAR

- Workspace: the twelve tabs of section 4. A tab the account cannot open shows a lock and "Contact Administrator".
- Team: Team setup and Messages (not on a demo licence).
- Comments: Send a comment.
- Library: Saved scenarios; for administrators Users and Activity; API keys for administrators and the tender's super admin.
- Day mode / Night mode: the theme, remembered in the browser.

4. THE TABS

- Tender to Bid: any power-sale tender. Start screen: Upload a tender (PDF, Word or text up to 60 MB; up to 20 files read as a tender set with the amendments applied), a prefilled simulation, tenders read before. Steps: Tender, Key dates, Bid capacity, Supply sources, Size, Financials.
- Round the Clock: the cheapest solar, wind and battery plant for a demand the user describes, without a tender. Chapters from Energy needed to Battery storage, then Optimize.
- SECI RTC tender: SECI's FDRE-RTC-V round-the-clock tender. Steps: Tender & amendments, Bid conditions, Bid inputs, Design, Finance inputs, Size, Financial model, What-if, Bid forms, Winning bid (the shared steps).
- BESS Tender: a standalone battery tender. Chapters from Tender to Finance, then Optimize (lowest capacity charge).
- CfD Bid: SECI's CfD-I tender: evening supply sold on the exchange and settled against the strike price bid. Steps: What is a CfD, then the shared steps to Bid forms, then Reference bids and Upside (what more the same connection could earn; Find the upside).
- CfD Own Solar: the same bid for a bidder with an existing solar plant; its own bid, which can start from the CfD Bid tab's bid (Bid inputs, 3.4).
- FDRE-X Bid: SECI's assured peak supply tender (four buyer-named hours a day). The SECI RTC steps, with Arena before Bid forms and no Winning bid.
- Peak Solar Bid: the same from solar with a battery only; its own inputs are the dates and solar plan and the Viability Gap Funding, on Bid inputs.
- DMRC Bid: 500 MU a year to Delhi Metro for 25 years from solar with a co-located battery. The shared steps to Bid forms, with Tender & documents first; no What-if, Arena or voice agent. See section 12.
- What-if analysis: enter a plant, costs, financing and a bid tariff; an instant rule-based dispatch (not the optimiser) gives the returns, the tender checks and the tariff levers.
- New tenders: SECI's open tenders, read from SECI's list and details pages only (no document is opened), with a summary and dates. Scan SECI now scans at once (about a minute).
- Recent tenders: SECI's recent auction results (bidders, capacities, tariffs), a chart, and CERC tariff-adoption orders: Upload CERC orders reads an order PDF into its facts, to correct and Save as checked.

5. HOW A BID TAB WORKS

Heading tools (top right): Save (names the bid and saves it to the library; each later save is a version), Team (hand-off panel, team members only), Open (the library), Export and Import (the bid as a file; CfD Bid, CfD Own Solar, FDRE-X Bid, Peak Solar Bid, DMRC Bid), Reset inputs (clears the tab's bid in this browser after asking).

Step chips: number, title, a status ("3 inputs needed", "Not sized", the tariff) and the owning team. Click one to jump; Next and Back at the foot walk the steps; a chip turns green when its step is complete.

Where work lives: what is typed is kept in the browser; Save puts it on the server, in the workspace's library.

The steps:
- Tender & amendments: the documents, each opening at its page, the dates, how the bid goes, what each amendment changed, points to raise with the buyer.
- Bid conditions: every condition by group with clause, page and quoted words.
- Bid inputs: contracted capacity, the hours or load to plan for, the shortfall plan (pay the penalty, or supply in full), surplus sale, the key date the others follow from, Money at stake (EMD, PBG, net worth).
- Design (Supply sources on Tender to Bid): a card per source with the switches I have it / Not in my bid and Optimizer sizes it / Size fixed (with Optimizer sizes it, the box is the most the optimiser may build); CUF, degradation, capex, O&M, the hourly profile (typical shape, library profile or an uploaded 8,760-hour file), the battery's parameters; Solar plant studio and Wind farm studio build up a cost. Also losses to the billing meter, one site or separate sites, Sale in the market.
- Finance inputs: target equity IRR, debt share, interest, tenor, tax; repayment and refinancing; construction and interest during construction; working capital and reserves; the finance team's inputs (closed groups, off until filled); deviation settlement (CERC DSM). The bar at the foot lists missing inputs; the step ends with Size the plant.
- What-if (not on DMRC): starts from the sized plant; change an input and see at once the tariff needed, the returns and compliance. Compute the levers gives the input-by-input table; Back to the sized bid restores the start. Rule-based, not the optimiser.
- Arena (FDRE-X, Peak Solar): races site and scenario combinations against tariff bands.
- Winning bid (SECI RTC tender): the auction result and a bridge from benchmark inputs to the winners' tariff. FDRE-X and Peak Solar show Against the market on the Financial model step.

Benchmarks: Fill up for me please, on Design and Finance inputs, fills every empty box with an industry benchmark (CERC norms, 2025-26 market prices), marked until the user types over it.

Voice agent: Talk to the bid agent (bottom right, SECI tabs, where set up) works the tab by voice; it needs its provider key (API keys) and HTTPS.

6. THE OPTIMISER

Size the plant (end of Finance inputs, and the Size step; Optimize on Round the Clock and BESS Tender) runs the optimiser (the HiGHS solver). It finds the plant with the lowest 25-year tariff for the target equity IRR that meets the tender's conditions, dispatching hour by hour over the modelled years, which is why it takes minutes: about half a minute on DMRC Bid, one to three minutes on SECI RTC tender, about two for a 100 MW FDRE-X bid, under a minute on CfD Bid. Stop halts it; Size again reruns, faster.

The Size step shows the plant (solar, wind, battery MW / MWh, the sizing tariff), the tender conditions against it and the energy. A changed input that affects the plant clears the sizing (chip: Not sized): size again.

15-minute dispatch: Run the 15-minute dispatch on Size runs the sized plant in 96 blocks a day for every PPA year (about a minute; two to three on FDRE-X). Downloads: 25-year dispatch (Excel) and 15-minute blocks (ZIP). On DMRC Bid and Peak Solar Bid the Financial model then takes each year's energy from it (it can switch back). A new sizing clears it. Not available for separate sites.

Sizing tariff and financial model tariff: the sizing tariff (HiGHS or screening tariff) is from the fast model the optimiser compares designs with. The Bid tariff on the Financial model step prices the chosen plant in full (tax, working capital, DSM, reserves) and is usually a few paise higher. Both are on the Bid tariff tile; quote from the Financial model.

7. THE FINANCIAL MODEL AND THE EXCEL WORKBOOK

The Financial model step shows the Bid tariff (for the target equity IRR), equity and project IRR, minimum DSCR, project cost, year-1 supply and cost; Your quote (5.0: type the tariff to quote and see its returns; carried into the bid forms); Money at stake; the assumptions; the 25-year statements; and F.8 Reverse-auction sensitivity (Run sensitivities). Trace the model, or a click on a number, shows its formula and the inputs it rests on.

Download financial model (Excel) builds the workbook: Cover, Live model (every number a formula on the blue input cells), Construction, Profit and loss, Cash flow, Balance sheet, Debt schedule, Depreciation and tax, Working capital, Sensitivity, and a Dispatch sheet per modelled year. Change a blue cell and the book recalculates. If numbers do not move, enable editing and automatic calculation in Excel. The plant must be sized first.

8. BID FORMS

Fill Your particulars once (bidder, signatory, EMD, net worth). The list shows the formats this bid needs and the blanks left. In a format, Blanks beside the RfS shows each blank with the RfS's words and page; The letter shows the format in the RfS's wording, editable. Mark each format reviewed. All letters (Word) and All letters (PDF) download every format; the SECI tabs also have Download bid pack (Word). There is no print button: print the downloaded file. Size the plant first.

9. SCENARIOS (THE LIBRARY)

Saved scenarios lists the saved bids of the user's workspace, with module filters and a search box. Open on a row continues the bid in its tab. Tick two or more rows and press Compare for a side-by-side table and charts, with Export comparison (Excel). A bid's name opens its results and Version history: View, Open, Restore (copies an old version into a new one), and Rename, Archive, Delete.

10. TEAM FEATURES (not on a demo licence)

Each input box has tools beside its label. The lock, on every box, makes it read-only until unlocked; on an optimiser box a locked size is not re-sized. Boxes another team usually fills (costs, CUF, losses, lenders' terms) also have the send icon (type @ to ask a teammate, who sees it under Messages; a reply with a value shows Fill in) and the paperclip (evidence: a note, a link or a file; a super admin can Sign off this value). Team setup lists the people and their roles. Assign (SECI RTC tender, on a saved bid) hands a data point to a team.

11. COMMENTS AND CONTACT

Any signed-in user can comment on any part of any page. Press Send a comment in the sidebar: the pointer outlines the section, box, number, button or cell under it; click it, write what should change, press Send. A line confirms it with its number. From the help bot the user can also comment by clicking a section or drawing a circle on the page. The comment is stored and emailed to the TenderOS team. For access, licences and passwords the contact is the user's administrator.

12. DMRC BID: ITS OWN CHOICES (Bid inputs step)

- 3.1 Load in the solar hours: which figure of each range of Annexure F the load follows (Lower, Middle or Upper values); energy DMRC takes in the solar hours (250 MU, or the 200 MU it guarantees).
- 3.2 The battery's hours: the 685 MWh a day after 17:00 in one of four shapes (150 MW × 4 h then 85 MW × 1 h; the same with the 85 MW hour first; 130 MW × 4 h + 82.5 MW × 2 h; spread over 17:00–24:00 by the load).
- 3.3 Shortfall: Pay the penalty on what falls short (1.5 × the tariff) or Supply the battery's hours in full. GST on the penalty: Yes counts it at 1.77 × the tariff, No at 1.5 ×.
- 3.4 What happens to the surplus: Sold on the exchange; DMRC's first right at 60% of the tariff (each hour earns the lower of that and the exchange's price); All to DMRC at 60% of the tariff; Not sold.
- 3.4.1 Locations: one or two; with two, the share at the first (40% to 60%), the second's solar CUF and connection cost. They run as one plant.
- 3.5 Dates: the Letter of Award date assumed; every later date follows. After 30.03.2027 the start of supply falls after 30.06.2028 and the tab warns that this can cost ₹0.85/kWh of tariff for the whole term.
- 3.7 Bank guarantees' commission: Yes carries it at the rate entered: the EMD's and PBG's in the project cost, the Contract Bank Guarantee's every year.
The tariff to quote is entered under Bid forms › Your particulars and goes only in the BOQ on the tender portal; the BOQ and the PPA are separate documents, not in the tab.

13. ADMINISTRATORS

Administrators see every tab and every workspace.
- Users: Give a demo licence (email, name, company workspace, role, validity, tabs); the password is generated and shown once. Per account: New password, +30 days, Switch off / Switch on, Remove. Tab access (Change the tabs of an account): tick the tabs per user.
- Activity: per user sign-ins, active time, optimizer runs, saves, exports; lists of sign-ins and events; CSV.
- API keys: Add key, Check and save, Replace, Remove, for the provider keys that read tender documents, run the voice agent and read scanned pages; stored encrypted, shown masked.

14. GLOSSARY

- Tariff, ₹/kWh: the price bid per unit of energy (strike price in the CfD tender).
- MU: million units, million kWh (1 MU = 1,000 MWh). MW: power. MWh: energy; a battery is MW / MWh. MWac: at the inverter output; MWp: the modules' DC capacity. ₹ cr: crore rupees.
- CUF: capacity utilisation factor, annual energy ÷ (MWac × 8,760 h).
- DSM: deviation settlement under the CERC regulations, the charge when the plant injects more or less than its schedule; set on Finance inputs.
- Penalty rule: a tender condition that prices a shortfall at a multiple of the tariff (1.5 × here) instead of forbidding it; shown as noted, not failed.
- Equity IRR: return on equity after debt. Project IRR: return before debt. DSCR: cash available over debt service in a year.
- EMD: earnest money deposit. PBG: performance bank guarantee. LoA: Letter of Award. SCSD: scheduled start of supply. RfS: the tender document.

Video tutorial: in the left sidebar under Help, the Video tutorial tab plays a short recording of asking a question and giving a comment with the help button.

Do it for me: the help button at the bottom right has a Do it for me side. The user says what they want done on the open tab and the assistant works the screen for them (opens steps, fills boxes, presses buttons, waits for the optimiser, reads the result), showing each step; it asks before large changes and can be stopped.
`;
