# DMRC bid (solar with a co-located battery, 500 MU a year)

The **DMRC Bid** tab works a bid for Delhi Metro Rail Corporation's Contract Package ORE/01, RfS
dated 19.11.2026: "Supply of RE Power from ISTS Connected Generating Plant comprising of Solar PV
System along with Co-Located Battery Energy Storage System (BESS), under Competitive Bidding". The
RfS (224 pages) is in `web/public/tenders/dmrc-ore-01/`. Its Section 8 (the BOQ, an Excel sheet) and
its Section 10 (the PPA) are separate documents and have not been provided; the tab says so.

The tab is built as the Peak Solar Bid tab (`docs/PEAK.md`): the tender's documents and conditions,
what the bid plans on, then the shared Design, Finance inputs, Size (HiGHS, `engine/sizing/rtc_lp.py`,
with the 15-minute dispatch of every year) and Financial model steps with the formula workbook, and
the bid forms. What differs is the tender: DMRC buys **energy against its own hourly load**, not a
contracted MW.

## What the tender asks

| | DMRC ORE/01 | Clause |
| --- | --- | --- |
| Energy | 500 MU a year (the Annual Energy Offtake): 250 MU in the solar hours against DMRC's hourly load of Annexure F, and 250 MU in the non-solar hours through the battery | RfS 6.1, 9.1 |
| The battery | At least 685 MWh delivered a day (150 MW × 4 h + 85 MW × 1 h) in one discharge, charged in the solar hours only and full by 17:00; DMRC names the hours day by day and may take other shapes (130 MW × 4 h + 82.5 MW × 2 h) | RfS 6.2, 9.1 |
| Guarantees | The developer generates 475 MU a year (225 solar hours + 250 non-solar); DMRC takes 450 MU (200 + 250) | RfS 6.1 |
| Shortfall | The energy short of the guaranteed generation × 1.5 × the tariff, + GST, counted apart for the solar and the non-solar hours | RfS 9.2, 9.4 |
| Excess | DMRC has the first right to energy above 500 MU, at 60% of the tariff | RfS 9.1 |
| Plant | Solar PV with a co-located battery owned by the developer, anywhere in India, at most 2 locations, at 220 kV or above on the ISTS; connectivity for 150 MW | RfS 3.1, 3.4, 6.2, 7.1 |
| Tariff | One fixed tariff in ₹/kWh, two decimals, for 25 years; the lowest tariff of the e-reverse auction wins the whole contract | RfS 5.2, 5.3, 42.2 |
| Dates | Supply starts 15 months from the Letter of Award (SCSD); PBG in 30 days, PPA in 60; a start after 30.06.2028 costs more and can cut the tariff by ₹0.85/kWh | RfS 10.5, 19.1, 22 |
| Money | EMD ₹23.9 crore; PBG ₹59.73 crore; Contract Bank Guarantee of one year's guaranteed offtake at the tariff; net worth ₹240 crore | RfS 18.1, 19, 36.1 |

## The steps

1. **Tender & documents** (`DocumentsStep.jsx`, `pack.js`): the RfS and the two parts not provided,
   the dates of the Bid Information Sheet (marked "Passed" once behind today), how the bid goes in 16
   steps, the 25 formats of Section 9 with their pages, and 12 points to raise with DMRC.
2. **Bid conditions** (`ConditionsStep.jsx`, `terms.js`): 113 conditions in 9 groups, each quoted
   word for word with its clause and a link to its page.
3. **Bid inputs** (`BidInputs.jsx`, `bidTerms.js`). The step opens with **the step at a glance**:
   one card a section, in order, with its icon, whether it is a choice of the bidder's or a figure
   to read, and what is chosen now; a card opens its section. Below, the sections run in four
   parts: **A What the tender buys** (3 What you bid); **B Plan the energy** (3.1 the load in the
   solar hours, 3.2 the battery's hours, with the day hour by hour behind a fold, 3.3 the
   shortfall, 3.4 the energy DMRC does not take); **C Where and when** (3.5 locations, 3.6 dates);
   **D Guarantees and money** (3.7 the bank guarantees' commission, 3.8 the money at stake).
   These are the choices the sizing and the model work to:
   - which figure of Annexure F's ranges the solar-hour load follows (lower, middle or upper);
   - the solar-hour energy the revenue is planned on (250 MU, or the 200 MU DMRC guarantees);
   - how the battery's 685 MWh is placed (four shapes);
   - the shortfall plan (pay the penalty, or supply in full), and **GST on the penalty** (yes: 1.77 ×
     the tariff; no: 1.5 ×);
   - **what happens to the surplus**: sold on the exchange; DMRC's first right at 60% of the tariff
     (each hour earns the lower of that and the exchange's price); all to DMRC at 60% of the tariff;
     or not sold;
   - **one location or two**: with two, the share at each (40% to 60%), the second's solar CUF and
     its connection cost, and the capacity at each once sized;
   - the Letter of Award's date with every date that follows it, and the money at stake;
   - **the bank guarantees' commission** (yes or no, and the rate a year): the EMD's and the PBG's in
     the project cost, the Contract Bank Guarantee's each year.
4. **Design**, 5. **Finance inputs**, 6. **Size**, 7. **Financial model**: the shared Tender to Bid
   steps (`web/src/bid/`), on this tender's terms. On the Size step the sized plant can be dispatched
   in 15-minute blocks for each of the 25 years; the Financial model then takes its energy from that
   dispatch (and can be switched back to the hourly sizing).
8. **Bid forms** (`BidForms.jsx`, `forms.js`, `formats.js`, `formatsData.js`, `letters/`): the 24
   formats of Section 9 (9.1 with Appendix-I to 9.20; 9.13 is not used). The particulars are asked
   once; the tab says which formats this bid needs (single company or consortium, how the EMD is
   paid, an affiliate's credentials), fills each format's blanks from the bid and the particulars,
   shows each as a letter in the RfS's wording to edit and review, and downloads the letters as Word
   or PDF. Thirteen checks compare the bid with the tender (net worth, liquidity, experience, the
   EMD and its validity, the two locations' shares, the tariff's two decimals).

Not in the tab yet: the voice agent, the What-if and the Arena.

## How the tender is modelled

`dmrcTerms(settings)` (`web/src/dmrc/bidTerms.js`) gives the terms the sizing and the model work to.

- **Demand** (`load.js` `buildDemand`): a year of MW hour by hour at the delivery point, passed to the
  engine as `ctx.demand` (`lpPayload` reads `terms.demand`). From 06:00 to 17:00 it is Annexure F's
  load (the chosen figure of each range, by month, Monday to Saturday or Sunday; the model's year
  starts on a Monday), scaled so that the year comes to the solar-hour energy planned on. From 17:00
  it is the battery's 685 MWh under the chosen shape. From 00:00 to 06:00 it is zero.
- **Annexure F** is a picture in the PDF: its 18 × 24 ranges were transcribed into `load.js` and
  checked against the page. One cell is printed with the larger figure first (21:00, December,
  Sunday: "124-117"); it is read as 117 to 124 and raised as a query.
- **Solar hours and non-solar hours** are not defined in the RfS. The model takes 06:00 to 17:00 as
  the solar hours: the annexure's load is at most 100 MW until 17:00 and up to 150 MW from 17:00, the
  hour by which the battery is to be full.
- **Rules**: the non-solar hours are a monthly floor of 100% over the battery's hours with a penalty
  of 1.5 × the tariff, × 1.18 when GST is counted (delivery never exceeds the load in an hour, so a
  shortfall cannot be made up later and the months' shortfalls are the year's); with "Supply in full"
  the floor is hard. The solar hours are a hard annual floor of 90% (225 of 250 MU).
- **Connectivity**: 150 MW (`state.bid.baseMw`), the most delivered or sold in an hour.
- **Surplus** (`EXCESS`): on the exchange, hour by hour at the chosen IEX market's price; or under
  DMRC's first right (the request's `saleTariffShare: 0.6`): a sale earns the lower of 60% of the
  tariff and the market's price, the buyer taking it where its share is the lower; or all to DMRC at
  60% of the tariff (no market is priced: the request carries a stand-in price far above any
  tariff, so the buyer's share is the lower in every hour); or not sold. The energy DMRC takes is the
  model's "buyer excess" (`buyerExcessMWh` × the share × the year's tariff), in the financial model
  and on the workbook's own rows.
- **Bank guarantees** (`bgCommissionOf`): at the rate a year, the EMD for 165 days and the PBG for
  15.5 months (a month after the LoA to 45 days after the SCSD) go in the project cost
  (`otherCapexCr`); the Contract Bank Guarantee, 450 MU at the quoted (else the sized) tariff, is a
  yearly line of the other fixed cost, not escalated (`terms.fixedCostLines`).
- **Two locations**: the solar profile is the two locations' by their shares, the second with its own
  CUF and its own weather (the typical year drawn with another seed); its connection cost goes in the
  project cost. The battery is split in the same shares and the dispatch runs the two as one plant:
  it does not stop one location's solar from standing in for the other's battery.
- **No VGF, no bought power**: any VGF passes into the tariff as a Change in Law (RfS 4); all of the
  energy is the project's own (RfS 9.1).
- **Not in the model**: the delay and milestone penalties, GST on the delay penalty, and a separate
  dispatch of each location.

## A first sizing (benchmark inputs, 17 December 2026)

Solar at ₹4.0 cr/MWac, the battery at ₹0.8 cr/MWh (4 hours), 75% debt at 9% over 18 years, a 14%
equity IRR, the Letter of Award on 15.03.2027, lower load figures, the battery as 150 MW × 4 h +
85 MW × 1 h, the penalty paid. The tariffs are the sizing's (the financial model's is a few paise
above, with the costs the sizing does not see):

| Case | Solar, MWac | Battery, MW / MWh | Tariff, ₹/kWh |
| --- | --- | --- | --- |
| As the tab opens: surplus on IEX GDAM, GST on the penalty, guarantees at 1% a year | 364 | 231 / 924 | 6.11 |
| Without GST on the penalty and without the guarantees' commission | 364 | 231 / 924 | 6.02 |
| DMRC's first right: the lower of 60% of the tariff and the exchange | 364 | 231 / 923 | 6.22 |
| All of the surplus to DMRC at 60% of the tariff | 370 | 227 / 910 | 5.83 |
| Surplus not sold | 312 | 232 / 930 | 7.38 |
| Two locations, 50% each, the second at a CUF of 23% | 363 | 224 / 894 | 6.15 |

In 15-minute blocks the first-right bid on two locations (55% / 45%) falls 135 MU short in the
non-solar hours over the 25 years (0.4 MU in year 1, 10.8 MU in year 25, as the battery fades), and
its financial model on that dispatch needs ₹6.41/kWh against ₹6.35 on the hourly sizing.

These are screening figures on benchmark costs, not a bid: the bidder's own CUF, costs and financing
go in on the Design and Finance inputs steps.

## Files

| File | What |
| --- | --- |
| `web/src/dmrc/terms.js` | The conditions, each with clause, page and quote; `TENDER`, the numbers the model applies |
| `web/src/dmrc/pack.js` | Documents, dates, bid process, formats, queries |
| `web/src/dmrc/load.js` | Annexure F's table and the year of demand |
| `web/src/dmrc/bidTerms.js` | `dmrcTerms`, the settings and `withSettings`, `EXCESS`, `bgCommissionOf`, `locationsOf`, `keyDates`, `moneyAtStake` |
| `web/src/dmrc/bidState.js` | The tab's state: `defaultDmrcBidState`, `fromSaved` |
| `web/src/dmrc/formatsData.js`, `formats.js`, `forms.js`, `letters/`, `BidForms.jsx` | The bid forms: the 24 formats as data, their blanks' values, the particulars and checks, a letter template per format, the step |
| `web/app/api/dmrc/letters/route.js` | The letters as one Word file |
| `web/src/dmrc/DmrcBidTab.jsx` and the step components | The tab |
| `web/db/migrations/023_dmrc_module.sql` | Saved bids of module `dmrc` |
| `tools/check_dmrc_content.mjs` | Every quote on its PDF page; the annexure's table and totals |
| `tools/check_dmrc_bid.mjs` | Terms, demand, state, the sizing request, dates, money and the four choices |
| `tools/check_dmrc_forms.mjs` | The formats and letters against the RfS pages; which formats a bid needs; the checks |
| `tests/engine/test_dmrc_lp.py` | The engine on a load-shaped demand and the buyer's share of the tariff on every sale |

Shared code changed for this tab:

- `lpPayload` takes `terms.demand`, `terms.saleTariffShare` and `terms.saleToBuyerOnly`;
  `modelInputs` adds `terms.fixedCostLines`; `resourceProfiles` blends a second solar location
  (`state.solarSecond`).
- The engine takes `saleTariffShare` (a sale earns at most that share of the tariff in every hour),
  in the sizing and the 15-minute dispatch; the sizing's tax timing values such sales at the lower of
  the two prices; the 15-minute dispatch applies an annual or monthly "offpeak" rule to the hours
  outside the peak mask, as the sizing does (it took every hour before).
- A rule may carry its own wording for the Size step and the checklist (`sizingText`, `tenderText`);
  a monthly rule with a penalty that falls short is shown as noted, not failed, there and in the
  15-minute verdict.
- The workbook's rows for energy the buyer takes at a share of the tariff take a tender's labels
  (`buyerShare`, `buyerMu`, `buyerRev`); the Financial model's revenue panel shows that revenue apart.
