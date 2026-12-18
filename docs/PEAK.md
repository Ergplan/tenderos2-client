# Peak Solar bid (SECI assured peak supply from solar)

The **Peak Solar Bid** tab works a bid for SECI's RfS No. SECI/C&P/IPP/13/0015/26-27 dated
07.12.2026: assured peak supply of 24,000 MWh a day (6,000 MW × 4 hours) from ISTS-connected solar
projects with battery storage (BESS), under a 25-year PPA with SECI. The documents are in
`web/public/tenders/seci-peak-solar/` (the RfS, 152 PDF pages, and the standard PPA, 83 pages).

The tab is the FDRE-X Bid tab (`docs/FDREX.md`) on this tender: the same Tender to Bid steps, the
plant sized by HiGHS (`engine/sizing/rtc_lp.py`) against the tender's constraints, the financial
model and its formula workbook, the What-if, the Arena, the voice agent and the bid forms. What
differs is the tender: solar with a battery only (no wind), bids of 50 to 3,000 MW, the battery's
SCSD at 12 months and the solar by 18, and **Viability Gap Funding** for the battery.

## What the tender asks (and where the tab differs from FDRE-X)

| | Peak Solar | Clause |
| --- | --- | --- |
| Supply | 4 MWh per contracted MW a day in the 4 hours the Buying Entity names from the non-solar hours, 1 MWh per MW in an hour | RfS 8.1.a–c |
| Sources | Solar PV with a battery only; the battery charged from the solar. No wind | RfS 3.1, 3.4 |
| Bid size | 50 to 3,000 MW, whole MW; 6,000 MW tendered | RfS 4.1, 5.1 |
| Dates | The battery's SCSD 12 months from the PPA's Effective Date; the solar commissioned by 18 months, the battery meanwhile charged from bought power at least 51% renewable; Financial Closure 6 months before the SCSD | RfS 9.2.a, PPA 3.4 |
| Shortfall | Monthly: 10% free, beyond it 1.5 × the tariff | RfS 8.2 |
| Bought power | Within 5% of each year's energy, priced at IEX GDAM plus charges | RfS 8.1.e |
| EMD / PBG | ₹9.68 lakh per MW of solar + ₹1.796 lakh per MWh of battery; PBG ₹24.2 lakh + ₹4.49 lakh | RfS 16, 17.1 |
| VGF | ₹12 lakh per MWh of battery commissioned by 31.03.2028 (20 of 100 points), ₹15 lakh by 30.06.2028 (20 of 80, as printed); paid 30% at commissioning and 18/18/18/16% over four years; cut ₹0.5 lakh/MWh a month late, at most ₹2 lakh, none beyond 6 months late. It does not change the ranking | RfS 1.8, 1.9, Annexures L and M |
| Amendments | None issued yet: the Documents step says so | |

The ₹15 lakh for the later cut-off against ₹12 for the earlier one is as printed; the Bid inputs
step flags it as a query for SECI.

## The steps

| Step | What it shows | Code |
| --- | --- | --- |
| 01 Tender & amendments | The RfS and the PPA, the schedule (website dates: pre-bid 16.12.2026, bid deadline 07.01.2027 18:00), the bid process, queries for SECI; "None issued yet" for amendments | `web/src/peak/DocumentsStep.jsx`, `pack.js` |
| 02 Bid conditions | The terms in groups, each quoted on its PDF page, with the conflicts | `ConditionsStep.jsx`, `terms.js` |
| 03 Bid inputs | The contracted MW (50 to 3,000); the buyer's 4 hours; the shortfall plan; bought power; solar-hour connectivity; the PSM; 3.5 the dates and the solar plan (with the battery, or at month 18 with the interim charging price and its cost); 3.6 the VGF (claim, Annexure L points, commissioning date, months late, the rate, the total and the instalments); 3.7 money at stake | `BidInputs.jsx`, `bidTerms.js`, `rules.js` (`vgfFor`) |
| 04 Design | Solar and the battery, each sized by the optimizer or fixed; wind, hydro, biomass and thermal shown as not allowed by the tender | `../bid/SourcesStep.jsx` |
| 05 Finance inputs | As FDRE-X | `../bid/FinanceInputsStep.jsx` |
| 06 Size | HiGHS on the Peak terms; the theatre draws a solar × battery tariff surface (`surface.js`); 4.5 the 15-minute dispatch of every PPA year, kept on the bid when it finishes | `../bid/SizeStep.jsx`, `../bid/Dispatch15.jsx` |
| 07 Financial model | The tariff for the target equity IRR with the VGF as a capital grant (a "Viability Gap Funding" figure beside equity), on the 15-minute dispatch once it has been run; against the market (`MarketCheck.jsx`, the earlier 4-hour assured-peak auctions, with their differences noted) | `../bid/FinanceStep.jsx`, `MarketCheck.jsx`, `marketCase.js` |
| 08 What-if | The instant What-if on `tender: "peak"` (no wind) | `../whatif/model.js` |
| 09 Arena | The FDRE-X Arena with `wind: false`: wind columns and scenarios hidden, riders size solar and the battery; its own saved race (`tenderos.peak.arena.v1`) | `../fdrex/arena/` |
| 10 Bid forms | Section 7's formats, Annexures A, C, H and K, and Annexure M's three VGF formats (M1 and M2 when the VGF is claimed, M3 when it is not), filled from the bid | `BidForms.jsx`, `forms.js`, `formats.js`, `formatsData.js`, `letters/` |

The tab keeps the bid under `tenderos.peak.bid.v1`. Its settings sit under `state.fdrex` (the name
the shared Arena and What-if read) with `tenderKind: "peak"`.

## The VGF in the financial model

`peakTerms(...).vgf(sizes)` gives `{ totalCr, shares }` when the VGF is claimed and earned
(`vgfOf`: the commissioning date defaults to the battery's SCSD from the Effective Date).
`web/src/bid/model.js` passes it as `fin.vgf`, and the shared engine (`web/src/rtc/engine.js`,
`vgfSchedule`) and the workbook (`web/lib/liveModel.js`) treat it as a capital grant:

* the share at commissioning funds the project cost in place of equity;
* the later shares are cash to equity in years 1 to 4 (in the project and equity cash flows, not
  income);
* the grant comes off the depreciable cost and the battery's gross block (book and tax), and the
  balance still to be received sits on the balance sheet.

`runFinancialModel` returns `vgf: { total, at[] }`. With the solar at month 18, the six months'
charging power (`interimCostCr`: 4 MWh/MW a day through the battery's round trip at the entered
price) is capitalised with SECI's charges.

## The 15-minute dispatch in the financial model

The sizing works hour by hour, on a few modelled years with the years between interpolated. The
Size step's 15-minute dispatch (`engine/sizing/dispatch15.py`, an engine job of about a minute for
25 years) takes the sized plant through every PPA year in 96 blocks a day on the same rules, with
sales and purchases at the exchange's 15-minute prices.

In this tab the finished run is kept on the bid (`state.lp.d15.years`, `useSizing.keepDispatch15`,
`model.js d15YearsOf`): each year's contracted and supplied energy, the market sale and its revenue
(`soldRevenueCr`), the power bought and its cost, the energy penalised beyond the monthly 10%, and
the worst month. `opsFromLp` then gives the financial model those years in place of the hourly
sizing's (`hasD15`, `usesD15`), so the bid tariff, the workbook, the agent's `get_financials` and
the bid forms' tariff are on the 15-minute dispatch.

* The Financial model step shows **Energy in the model**: the 15-minute dispatch or the hourly
  sizing, a switch between them (`lp.d15.use`), and the tariff on the other basis. Before a run it
  points to the Size step.
* A new sizing or a new 15-minute run drops the kept years; a run that is unfinished, short of the
  PPA years or without the sale's revenue is not used.
* The workbook says so on its cover, heads the Live model's energy "the 15-minute dispatch of
  every year", and adds the sheet **15-minute dispatch**: every year beside the hourly sizing.

On the 150 MW bid of 9 December 2026 (solar ₹3.70 cr/MWac at 29% CUF, battery ₹0.78 cr/MWh, 70%
debt at 8.75%, 16% equity IRR): ₹7.573/kWh on the 15-minute dispatch against ₹7.613 on the hourly
sizing (the interpolated years overstate the late shortfall); with sales in the solar hours and
256 MWac of solar, ₹6.344 against ₹6.286 (the 15-minute prices pay about 1% less for the sale).

## A benchmark bid (8 December 2026)

A 150 MW bid on the tab's benchmarks (solar ₹4.0 cr/MWac, battery ₹0.80 cr/MWh, debt 75% for 18
years at 9%, a 14% equity IRR, the buyer's four costliest hours, the penalty beyond 10%): HiGHS
sizes 124 MWac of solar (0.83 × the contracted MW) and a 182 MW / 729 MWh battery, ₹8.543/kWh
screening; the Financial model needs ₹8.119/kWh with ₹87.5 cr of VGF (₹12 lakh/MWh), minimum DSCR
1.06. On a 100 MW bid the same plant shape needs ₹8.67 without the VGF and ₹8.12 with it; at a 12%
equity IRR ₹7.65 with it. Against the market check this sits about ₹2 above SECI-FDRE-IX's ₹6.00,
which allowed wind and sold surplus: here almost nothing is left to sell (the plant is sized to
the four hours, and nothing may be sold in the solar hours without that connectivity), and the
solar is at the ₹4 cr/MW benchmark. Your own costs decide the bid.

Before the sizing the What-if step asks you to size first: the What-if's own default case is an
RTC plant with wind, not this tender's. The Arena's built-in sites without wind are Beed (PVsyst
solar) and two typical solar shapes named by their CUF.

## Registration

Tab id and library module `peak` (`web/src/main.jsx`, `web/lib/tabs.js` with the engine's `rtc`
and `bid` routes, `web/lib/scenarios.js`, `web/lib/tenders.js`, the scenario library, the team's
Finance desk, `summaryFields.js`). Library module `peak` needs migration `web/db/migrations/022_peak_module.sql` (the scenarios table's
module check). Routes: `/api/peak/forms` and `/api/peak/letters` (the bid
forms' Word and PDF), and `/api/seci/live` with `tab: "peak"` for the voice agent.

## Checks

* `tools/check_peak_content.mjs`: the pack and the 26 formats; every quote (422) on its PDF page;
  every Section 7 heading found; the page footers.
* `tests/engine/test_peak_terms.py`: the terms, each quote on its page.
* `tools/check_peak_bid.mjs`: the terms (four non-solar hours, monthly rule, 5% bought, sale mask,
  no wind, 50–3,000 MW); the VGF rule at both cut-offs, the points, the delay cut and its limits;
  the interim charging; the sizing request (wind fixed at nought); the finance with and without
  the VGF (the grant lowers the tariff, is paid in full, 30% at commissioning, off the gross block
  in every year; the workbook carries it); the dates, the money at stake, the forms' view, a saved
  bid; the tariff surface; the What-if; the voice agent's tools.
* `tools/check_live_model.mjs`: two VGF cases (SLM and WDV) and a case on the 15-minute dispatch
  (with the VGF and a market-priced sale) where the workbook's every value equals the app's.
* `tools/check_peak_bid.mjs` 4b and `tests/engine/test_fdrex_dispatch15.py`: the kept run's years
  in the model, the fall-backs, the switch, the agent's basis; the sale revenue of the 15-minute
  blocks.
* `tools/check_peak_forms.mjs`: the 26 formats and letters (M1 and M2 with the VGF claimed, M3
  without), the EMD, PBG and Success Charges in them, and 513 stretches of the letters' wording
  found on the RfS pages.
