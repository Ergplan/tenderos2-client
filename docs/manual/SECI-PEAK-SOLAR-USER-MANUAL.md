# TenderOS user manual · SECI Peak Solar bid

*The Peak Solar Bid tab, step by step. The tender is SECI's RfS No. SECI/C&P/IPP/13/0015/26-27
dated 07.12.2026: assured peak supply of 24,000 MWh a day (6,000 MW × 4 hours) from ISTS-connected
solar projects with battery storage. No amendment has been issued yet.*

The tab works like the FDRE-X Bid tab, with the same sidebar, heading tools (Save, Team, Open,
Reset inputs), ten step chips, optimizer, financial model, What-if, Arena, voice agent and bid
forms. The FDRE-X manual (`SECI-FDRE-X-USER-MANUAL.md`) describes those screens; this manual
covers what is different for this tender.

Over every screen a bar reads **Beta version for demo**: check every result independently before
using it in a bid application; Joulewise is not accountable for mistakes in the results.

---

## What the tender asks

SECI wants firm supply in the non-solar hours: for every MW you contract, 4 MWh a day, 1 MWh in an
hour, in the four hours the Buying Entity names each morning. You sign a 25-year PPA with SECI at
one fixed tariff. Bids are 50 to 3,000 MW in whole MW.

What sets this tender apart from FDRE-X:

* **Solar and a battery only.** No wind. The battery is charged from your solar.
* **Two dates.** The battery starts supplying at its SCSD, 12 months after the PPA's Effective
  Date. The solar must be commissioned by 18 months. Until then the battery may be charged from
  bought power that is at least 51% renewable.
* **Viability Gap Funding for the battery.** SECI pays a grant of ₹12 lakh per MWh of battery
  commissioned by 31.03.2028, or ₹15 lakh per MWh by 30.06.2028 (as printed), if the battery
  scores at least 20 points on Annexure L. It is paid 30% at commissioning and 18%, 18%, 18% and
  16% over the next four years. It is cut by ₹0.5 lakh/MWh for each month late, up to ₹2 lakh, and
  is lost beyond 6 months late. The VGF does not change the ranking: the tariff alone decides it.
* **EMD and PBG** on the plant: ₹9.68 lakh per MW of solar plus ₹1.796 lakh per MWh of battery
  (EMD), and ₹24.2 lakh plus ₹4.49 lakh (PBG).

## Step 01 · Tender & amendments

The RfS and the PPA, each opening at the page cited. Also here: the schedule (pre-bid meeting
16.12.2026 and bid deadline 07.01.2027 18:00, from SECI's website), the bid process and the
queries to raise. Under amendments the step reads **None issued yet**.

## Step 03 · Bid inputs

As FDRE-X (the contracted MW, the buyer's four hours, the shortfall plan, bought power,
connectivity in the solar hours, the sale, the PSM), with two sections of its own:

**3.5 Dates and the solar plan**

| Box | What to enter |
|---|---|
| Effective Date of the PPA | Financial Closure, the battery's SCSD (12 months) and the solar's date (18 months) follow from it. |
| When your solar comes | *Solar ready with the battery (month 12)*: the plant runs as sized from the first day. *Solar at month 18*: the battery supplies from month 12 on bought charging power for six months. |
| Price of the interim charging power | With the solar at month 18: ₹/kWh at the meter for that charging power. The step shows its cost, which goes into the project cost. |

**3.6 Viability Gap Funding for the battery**

| Box | What to enter |
|---|---|
| Claim VGF | Yes (Annexure M Formats 1 and 2 go in the bid) or no (Format 3, the declaration that you do not seek it). |
| Points claimed (Annexure L) | The points your battery scores; at least 20 are needed. |
| Battery commissioned on | Blank uses the SCSD. By 31.03.2028 earns ₹12 lakh/MWh, by 30.06.2028 ₹15 lakh/MWh, later nothing. |
| Months late past the cut-off | Months past the cut-off; each cuts ₹0.5 lakh/MWh, up to ₹2 lakh, and more than 6 lose the VGF. |

The step shows the rate, the total on the sized battery and the five instalments. It also notes
that the later band paying more than the earlier one is as printed and worth a query to SECI.

## Step 04 · Design

Solar and the battery only. The wind card (and hydro, biomass and thermal) reads *Not allowed by the tender* and cannot be switched on. Each of solar and the battery is sized by the optimizer or fixed by you.

## Step 06 · Size

HiGHS sizes the solar and the battery for the least tariff. The animation's tariff surface runs
over solar × battery MW (the best battery duration at each mix).

**4.5 The 15-minute dispatch.** *Run the 15-minute dispatch* takes the sized plant through every
PPA year in 15-minute blocks (about a minute). When it finishes, the Financial model uses it.

## Step 07 · Financial model

**Energy in the model** at the top says where the years' energy is from:

* *the hourly sizing*, until the 15-minute dispatch has been run (a link takes you to Size);
* *the 15-minute dispatch*, once it has: every year's supply, market sale, bought power and
  penalised shortfall are then from the 15-minute blocks, with sales and purchases at the
  exchange's 15-minute prices. The line shows what the tariff would be on the other basis, and two
  buttons switch between them.

Run the 15-minute dispatch before you fix the tariff. A new sizing clears it; run it again.


The VGF is in the model as a capital grant. The share at commissioning replaces equity, the later
shares come in as cash, and the grant comes off the battery's depreciable cost. The step shows
**Viability Gap Funding** beside the equity, and the downloaded workbook carries the grant's
inputs and rows as formulas. On the 15-minute dispatch the workbook also has a sheet
**15-minute dispatch**: every year's figures beside the hourly sizing's. **Against the market** compares your tariff with the earlier 4-hour
assured-peak auctions. Those allowed wind and paid no VGF, as the notes say.

## Step 08 · What-if and Step 09 · Arena

As FDRE-X, without wind: the What-if has no wind size, and the Arena's riders size solar and the
battery only. The Arena keeps its own race for this tab.

## Step 10 · Bid forms

Section 7's formats, Annexures A, C, H and K, and Annexure M's three VGF formats:

* M1 (the undertaking on VGF eligibility) and M2 (the statutory auditor's certificate) when you
  claim the VGF;
* M3 (the declaration of not claiming VGF) when you do not.

The Covering Letter states the solar MW and the battery's MW and MWh. Final connectivity is
required.

## The voice bid agent

As on FDRE-X, with this tender: it explains the VGF and the two dates, takes the solar plan and
the VGF inputs, and gives the VGF and its instalments with the financials.

## Quick reference

1. **Peak Solar Bid** in the sidebar.
2. **Bid inputs**: the MW, the Effective Date, the buyer's hours, the shortfall plan, the solar
   plan and the VGF.
3. **Design**: *Fill up for me please*, then your solar and battery costs.
4. **Finance inputs**, then **Size**.
5. **Financial model**: the tariff to quote, with the VGF.
6. **Bid forms**: the particulars, each format, the export (with M1–M2 or M3).
7. **Save**.
