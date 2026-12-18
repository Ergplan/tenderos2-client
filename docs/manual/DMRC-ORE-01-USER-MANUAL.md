# DMRC Bid tab: user manual

For a bid to Delhi Metro Rail Corporation's Contract Package ORE/01 (RfS dated 19.11.2026): 500 MU of
renewable power a year for 25 years from a solar plant with a co-located battery.

Open **DMRC Bid** in the sidebar. The tab has eight steps; work them left to right. Your work is kept
in this browser as you go. **Save** puts it in the library for your team, **Export** writes a bid
file, and **Reset inputs** clears the tab.

## 1. Tender & documents

- Open the RfS from its card. The BOQ (Section 8) and the PPA (Section 10) are separate documents on
  the portal and are not here: get them before you bid.
- The dates come from the Bid Information Sheet. A date behind today is marked "Passed": check the
  CPP portal for a corrigendum.
- "Bid formats" lists Formats 9.1 to 9.20 with the package each goes in and its page.
- "Points to raise with DMRC" lists where the RfS is unclear, with the pages to cite.

## 2. Bid conditions

113 conditions, grouped. Each shows what the RfS requires, its exact words, and a link to the page.
Use the buttons at the top to see one group.

## 3. Bid inputs

| Choice | What it does |
| --- | --- |
| Which figure of each range the load follows | Annexure F gives each hour's load as a range. Choose the lower, middle or upper figures; the year is scaled to the energy DMRC takes |
| Energy DMRC takes in the solar hours | 250 MU (all it may take) or 200 MU (only what it guarantees) |
| The battery's hours | How the 685 MWh a day is placed after 17:00: four shapes |
| Shortfall | Pay 1.5 × the tariff on what the battery's hours fall short, or size to supply them in full |
| GST on the penalty | Yes counts the penalty at 1.5 × the tariff + 18% GST (1.77 ×); No at 1.5 × |
| What happens to the surplus | Sold on the exchange; DMRC's first right (each hour earns the lower of 60% of the tariff and the exchange's price); all to DMRC at 60% of the tariff; or not sold |
| Locations | One location or two. With two: the share at the first (40% to 60%), the second's solar CUF, and the second's connection cost |
| Letter of Award | Enter the date you expect. Every later date follows from it |
| Bank guarantees' commission | Yes carries it in the project at the rate you enter: the EMD and PBG in the project cost, the Contract Bank Guarantee every year |

The table under "The battery's hours" shows one day of the load the plant is sized for, beside the
annexure's range. Pick a month and Weekdays or Weekend.

If the Letter of Award is after 30.03.2027 the start of supply falls after 30.06.2028 and the tab
warns you: a start after that date can cost ₹0.85/kWh of tariff for the whole term.

## 4. Design

Solar and the battery are on; the other sources are not allowed by this tender. Enter your CUF,
costs and losses, or press **Use benchmarks**. Leave a capacity on "optimise" for HiGHS to size it,
or fix it.

## 5. Finance inputs

Debt share, interest, tenor, target equity IRR and the rest. **Use benchmarks** fills what is empty.
Press **Size the plant** when nothing is missing.

## 6. Size

HiGHS finds the solar and battery that give the lowest 25-year tariff for your target IRR, hour by
hour against DMRC's load. It takes about half a minute. The checklist under the result shows each
tender condition against the sized plant.

**Run the 15-minute dispatch** then runs the sized plant in 15-minute blocks for each of the 25
years (about a minute). It shows, year by year, the supply in the non-solar and the solar hours, the
energy short, curtailed and sold, and offers the dispatch as a workbook. A shortfall in the battery's
hours is paid for at the penalty and is not a failure; a year below the solar hours' 90% is.

## 7. Financial model

The tariff the target IRR needs, the returns, DSCR and project cost, and the 25-year statements.
Enter the tariff you mean to quote to see its returns. **Download** gives the formula workbook.

After a 15-minute dispatch the model takes every year's energy from it; the panel at the top says so
and lets you switch back to the hourly sizing. Energy DMRC takes at 60% of the tariff has its own
revenue line.

## 8. Bid forms

1. Fill **Your particulars** once: the bidder, the signatory, how the EMD is paid, the location(s)
   and substation(s), net worth, liquidity and the experience claimed. The tariff to quote is here
   too (it goes only in the BOQ on the portal).
2. The list on the left shows the formats this bid needs and how many blanks each still has.
3. Open a format: "Blanks beside the RfS" shows each blank with the RfS's words and page; "The
   letter" shows the whole format in the RfS's wording, which you can edit paragraph by paragraph.
4. Mark each format reviewed. A later change to a value it uses asks for the review again.
5. **All letters (Word)** or **(PDF)** downloads every format the bid needs.

The checks at the top compare the bid with the tender's conditions, each with its page.

## What the model does not include

- The voice agent, the What-if and the Arena.
- The delay and milestone penalties.
- A separate dispatch of each of two locations: they run as one plant, with the solar and the battery
  split in the same shares.
