# TenderOS Demo 2: functional test matrix

What is tested at each layer, how to run it, what the latest run reported, how to read a failure,
and what no automated test covers. The manual counterpart, click by click, is `CLICK-TESTS.md`.

## The layers

| Layer | Where | Runs | Needs | Time |
| --- | --- | --- | --- | --- |
| Engine unit and API tests | `tests/engine/*.py`, `tests/test_seci_pack.py`, `tests/e2e/test_nhpc_tender.py` | `make test` (`pytest -m "not slow"`) | Python 3.12 venv (`engine/requirements-dev.txt`), highspy, pymupdf, node for two tests; no services | 3–5 min |
| Slow sizing tests | `tests/engine` marked `slow` | `make test-slow` | highspy | 10–20 min (split-site solves 2–3 min each) |
| Model checks (browser code, no browser) | `tools/check_*.mjs` | `make check-web` (`node tools/check_*.mjs`, the NHPC one excepted) | Node 22; LibreOffice (`soffice`) for the Excel recalculation steps | 2–4 min |
| Browser end to end | `tests/e2e/*.py` | `make e2e` (`pytest -m slow`) against a running stack | Playwright + Chromium, the stack in demo mode, `MCP_TOKEN` for the MCP test, LibreOffice optional | 6–7 min (23 tests); plus the click tour, about 1 min |
| Deploy tests | `tests/deploy/test_patch_tool.py` | `pytest tests/deploy` (not part of `make test`) | openssl, python3; no Docker | 2 s |
| Instance checks | by hand against a started instance | once per release | an instance with `TENDEROS_ZONE=core` | minutes |
| Demo run with report | `tools/demo_run.py`, `tools/demo_report.py` | `make demo` | the stack; every long job is run | 40–60 min |

## Engine unit and API tests (`tests/engine`)

One row per file; the feature is the one in `docs/enterprise/FEATURES.md`.

| File | Tests | What it asserts | Feature |
| --- | --- | --- | --- |
| `test_extraction.py` | 21 | The tender schema compiles with unique paths and registered prompts; value coercion; cross-field rules; the quote resolver (exact, fuzzy, reordered, miss); rules-mode reading of the NHPC RfS, the BESS sample and the WBSEDCL RfP; the pre-bid queries quote the RfP word for word; model mode against a fake SDK, its fallback to rules when every call fails, the real SDK over a mock transport, refusal and truncation fail the call; withdrawn provisions are located findings without a value; derived sections are not read from pages; the jobs store rejects bad ids and cleans up; the API's status, catalog and read; a text upload; a value must be printed in its quote; `require_llm` never falls back | TI-01, TI-03, TI-12 |
| `test_output_schemas.py` | 3 | Every structured-output model the engine hands to the Anthropic SDK is one the SDK turns into a schema: the section map, the prose changes, every section of every tender type (`cfd` included) and the amended-clause re-read model (built per re-read, typed per field; an untyped value made every re-read fail before it was sent) | TI-04 |
| `test_tenderset.py` | 21 | The SECI set (RfS, two amendments, clarifications, PSA): document roles and order; clause labels; Docling-read changes cover the hand-checked pack with every quote located; change kinds and effects; the PyMuPDF fallback reads the same schedules; clarifications' verdicts and links; the clause index; amendments applied with history; an amended field that cannot be reread is flagged; a deleted clause withdraws its field; the model reread; the 20 formats and the bid process match the pack; read-set end to end; search; the Docling client polls; the layout falls back when Docling is down; LlamaParse fills only scanned pages; a prose amendment read by the model; the API's read-set then search, and bad requests refused | TI-02, TI-04 to TI-10 |
| `test_preview.py` | 6 | The scan screen's lines are the document's own text on its page; hits mark the phrases; an agent with nothing gets an empty list; headings rank below body text; text uploads have a preview; a read job shows the preview before the result | TI-03 (scan screen) |
| `test_rtc_lp.py` | 7 (2 slow) | The sizing LP: representative years, tax losses carried forward, tariff weights reduce to discounting, the LP meets the DFR and matches the engine's dispatch, bills at the 220 kV meter after transformer and line losses, a seed reaches the same optimum in fewer solves, the dispatch sheets' formulas give the LP's energy | S-01, S-05, D-07 |
| `test_bid_lp.py` | 19 | Tender supply rules with a peak window; biomass sized by its fuel limit and ramp rate; fuel cost raises the tariff; the RTC payload is unchanged; rules validated; flat and hourly market prices, market depth, PPA first versus diverting PPA energy, solar-only sales; the peak floor in any hour the procurer may pick; hydro by CUF and monthly CUF; the green share caps non-RE; non-RE never sold; plant costs reach the tariff; plant ids checked | S-02, S-03, D-01 |
| `test_block_rules.py` | 6 (2 slow) | Time-block floors (SECI Amendment-01 cl. 8.1): hard floors hold in every hour; a penalty lets the plant fall short when cheaper; inputs checked; the 15-minute dispatch holds the floors and writes the workbook; Amendment-03 caps the Solar Hours and prices their excess | S-02, S-04 |
| `test_dmrc_lp.py` | 3 | A tender that buys energy against the buyer's own load (DMRC ORE/01): the plant sized for a demand given hour by hour, never above the load, with a monthly penalty over the battery's hours and an annual floor over the rest; `saleTariffShare` caps every sale at a share of the tariff (the buyer takes it where the market pays more, in the sizing and the 15-minute dispatch; a market far above changes neither the sales nor the tariff; a market below keeps the sale); the share is checked |
| `test_dispatch15.py` | 8 | The 15-minute dispatch: the hourly split keeps each hour's energy; the battery keeps charge and delivery; never charges and discharges together; ramp, minimum and floors held; a floor the plant cannot meet is reported, not failed; requests checked; the battery charges from renewables only when thermal supplies; losses reported at the meter | S-04 |
| `test_split_sites.py` | 4 (slow) | Separate sites: split off is the co-located model; each battery charges from its own site only; separate sites cost no less; a transmission charge from an older request is ignored | D-08, D-09 |
| `test_cerc_order.py` | 4 | The CERC order reader: petition, date, petitioner, capacity and bidders with page and quote; long dates and no bidders; the route and a scan refused with a reason | TI-14 |
| `test_seci_scan.py` | 12 | The SECI scan on saved pages: the list (15 tenders) and details pages parsed (dates to the minute, EMD, documents, announcements), the facts off six titles, a page without the list refused, no document URL ever fetched, fingerprints (a second scan summarises nothing, a change is summarised again), the Claude path through `seci_scan/v1` with gaps filled by rules, the output model accepted by the SDK | NT-01 |
| `test_cfd_terms.py` | 2 | Every CfD term in `web/src/cfd/terms.js` (262) and every quote of the pack (`web/src/cfd/pack.js`: 40 amendment changes, the bid process) is a verbatim substring of its page of the public PDFs (`web/public/tenders/seci-cfd-i/`); only the CfDA's quotes are skipped (not in the repository) | CF-03, CF-04 |
| `test_fdrex_terms.py` | 1 | Every SECI-FDRE-X condition in `web/src/fdrex/terms.js` (450) is a verbatim substring of the page it cites in the public PDFs (`web/public/tenders/seci-fdre-x/`: RfS, standard PPA, standard PSA, Amendment-01), with the printed page number on the page | FDRE-X conditions |
| `test_peak_terms.py` | 3 | Every SECI Peak Solar condition in `web/src/peak/terms.js` is a verbatim substring of the page it cites in `web/public/tenders/seci-peak-solar/` (RfS, standard PPA), with the printed page number on the page | Peak Solar conditions |
| `test_fdrex_dispatch15.py` | 13; the year's market sale revenue (`soldRevenueCr`) is the blocks sold at their prices (what the financial model takes); with `saleOnMetDays` nothing sold on a day left short and the days met in full sell, the days counted; the sizing's days (`saleDayMask`) are where it starts, the days still short released; a mask that is not 365 days ignored | SECI-FDRE-X in the 15-minute dispatch: supply only in the buyer's four hours; purchases within 5%, priced at the hour's price plus charges and never resold; no sale in the solar hours; the penalised energy is what is short beyond 90% of each month, the worst month and its free share reported; the hard plan; other tenders unchanged (no purchase, no mask); the CSV and summary carry the bought power; a bad tolerance refused; 15-minute prices: each block bought and sold at its own price, more bought in the cheap quarter-hour; a price series that is not 35,040 blocks refused |
| `test_arena.py` | 11 (3 with HiGHS) | The FDRE-X Arena's run queue (`engine/sizing/arena.py`): every rider solving at once up to `ARENA_WORKERS` (the next waits; surplus workers retire when it is lowered), the machine-wide `ARENA_MAX_TOTAL`, a run held by another engine process read from its file (not `lost`; lost only when that process has gone or its pid was reused) and cancelled through a marker, a running sizing stopped within seconds by a cancel (`should_stop`), `GET /api/rtc/arena/info`, runs solved in order with progress, the result without the hourly dispatch and the log, a queued run cancelled, a failure reported, an unknown run "missing" and one left by an engine restart "lost", the routes, and a real FDRE-X sizing through the queue equal to a direct one | FDRE-X Arena |
| `test_fdrex_lp.py` | 9 (2 slow); sales only on the days the supply is met in full (`saleOnMetDays`): nothing sold on a day left short, at the tender's prices and with a late evening far above the tariff; those sales booked at the market price; the days counted per year (`saleDays`, `shortDays`); the rule off unless asked | SECI-FDRE-X in the HiGHS sizing LP: supply only in the buyer's four hours and every month met; purchases within 5% of the year's energy, priced at the hourly price plus charges; nothing sold in the solar hours and nothing bought resold; the monthly tolerance (10% free) and the penalty beyond it (penalised MWh equal the energy short beyond 90%); dear power not bought |
| `test_document_pdf.py` | 6 | The PDF writer behind the letters: each part starts a page, long parts flow, struck text and tables kept, images and scripts not loaded, limits, the endpoint | BW-08 |
| `tests/test_seci_pack.py` | 6 | The SECI pack JSON: every quote on its page in its document; conditions have sources; the sizing terms match the conditions; documents in date order and served; the RfS answers the gaps; the formats cover section 7 | TI-11 |
| `tests/e2e/test_nhpc_tender.py` | 4 (no browser) | The NHPC RfS read in rules mode: FDRE, 264 pages, every finding located; agrees with the reviewed reading; key terms have the printed values; the Tender to Bid terms are proved by located quotes (`tools/check_nhpc_terms.mjs`) | TI-03, BW-05 |

## Model checks (`tools/check_*.mjs`)

Node scripts over the browser's own modules (`web/src`, `web/lib`), with `node:assert`. `make
check-web` runs every one except `check_nhpc_terms.mjs`, which takes a reading file and is run by
`test_nhpc_tender.py`.

| Script | What it asserts | Feature |
| --- | --- | --- |
| `check_rtc_engine.mjs` | The RTC engine: synthetic profiles calibrated to their CUF; the demand sums to the annual energy; generation, delivery and curtailment balances; the battery discharge bounded by its RTE; no export when sales are off, and sold + curtailed = surplus when on; the CSV profile parser | S-01, D-04 |
| `check_bid_model.mjs` | Tender to Bid: the terms from the built-in WBSEDCL reading, the inputs the bidder must give, the HiGHS request and the financial-model inputs | BW-03, BW-04 |
| `check_seci.mjs` | The SECI tab: Amendment-03's three time-block floors with the 1.5× penalty, the HiGHS request, the dates and money at stake, the bid-form checks, the bid agent's script and its reading of spoken or typed answers | TI-11, F-15, BW-08 |
| `check_seci_agent.mjs` | The bid agent's tools against a stand-in tab, the guided order of questions, the tender lookup, the GPT-Live event loop answering the backend's function calls | TI-13 |
| `check_seci_letters.mjs` | Every letter template places every blank of its format, no stray placeholder, every alternative on a choice blank; a filled bid renders every letter it needs with no blank left | BW-08 |
| `check_peak_prices.mjs` | The "6 costliest hours" plan on the served IEX file: six Peak Hours in each day's 18:00–10:00 window, the highest priced, reaching the sizing mask, the agent's charts and the What-if dispatch | S-02 |
| `check_scan_agents.mjs` | The scan screen's five agents on the WBSEDCL reading: every finding is a field with its page, sections map to agents, an unread agent says so | TI-03 |
| `check_live_model.mjs` | The Live model sheet rebuilds the app's 25-year model as formulas on three bids that use every branch (six sources with a flat market price, WDV tax and annual augmentation; separate sites with hourly market revenue, balloon repayment with quarterly instalments refinanced in year 6, straight-line tax, one-time augmentation, escalation, a shortfall penalty and tax losses, working capital and DSRA, DSM; solar alone with no debt): (1) the sheet's values match the app; (2) **LibreOffice recalculates every formula** to the value each cell carries, with no error; (3) a changed input (tariff, capex) recalculates to the app run on the changed input, so the sheet is live. Steps 2 and 3 are reported "not run" without `soffice` | F-02, F-05, F-06, F-07, F-09, F-10, F-12, F-14 |
| `check_dispatch_sheets.mjs` | The hour-by-hour dispatch sheets of the workbook: the energy by PPA year is formulas on the modelled years' 17,520 hours, they carry the app's values, and **LibreOffice recalculates every formula** to the same numbers | S-05 |
| `check_trace.mjs` | The traceable model: the in-app grid is the Live model sheet; every reference resolves; every key result traces back to inputs; precedents and dependents mirror each other | F-04 |
| `check_generation.mjs` | Generation as MW × CUF × 365 × 24 equals the hourly dispatch year by year; the annual CUF is the days-weighted mean of the months; the twelve months add to year 1; the 15-minute blocks keep each hour's energy | F-04 (CFO's check) |
| `check_whatif.mjs` | The What-if model: energy books balance, the battery is held for the peak, floors counted hour by hour, the returns move the right way with tariff and size, the tariff for the target IRR gives that IRR, the tender checks catch a refused plant, the levers (`levers.js`), the trace agrees | W-01, W-02 |
| `check_dsm.mjs` | Deviation settlement: the charge per MWh scheduled is a line in the contract rate; bands and X factor follow the year; a battery firms the schedule; the steps beyond the band cost what the norms say; the model carries the year's charge as an operating cost | D-11, F-14 |
| `check_plant.mjs` | The solar studio's layout (string voltage, inverter blocks), cost build-up and unit conversions (₹/Wp, ₹ cr/MWp, ₹ cr/MWac), string versus central inverters; the wind turbines' curves and capacity factors; the farm's cost | D-02, D-03 |
| `check_cuf_file.mjs` | The CUF file download (8,760 rows, header comments, the profile's and the uploaded file's values), the by-year CSV with the degradation factor, the 25-year justification's headings, year-25 CUF, P90 and ranges | D-05, D-06 |
| `check_evidence.mjs` | The evidence register: grouping by tab and box, item names, the sign-off state of an item, the CSV | E-02 |
| `check_team.mjs` | Team sharing: where each kind of data point lives in the bid and how an accepted answer is written into it | E-03 |
| `check_team_messages.mjs` | @mentions: handles, who a message mentions, the word being typed, suggestions with the tab's owners first, thread keys | E-04 |
| `check_market.mjs` | The SECI results in Recent tenders add up the way an e-reverse auction does and point at their notice | TI-14 |
| `check_mcp.mjs` | The MCP server: the JSON-RPC handshake and tool list, each tool's schema, the tender tools with their page links, the What-if check, the winning-bid bridge, and a whole bid in one session on a stand-in engine | TI-15 |
| `check_theme.mjs` | Day mode's chart colours (night untouched; ink and greys flip, the lime signal turns olive, data hues darken) and the hour Sankey in each mode | P-07 |
| `check_cfd_model.mjs` | The CfD model: terms and dates with quotes, the RfS's securities and amounts, the day-by-day operation within the sourcing limits, the weekly penalty, the Letter of Credit, the strike price, the battery's usable capacity under each augmentation choice (annual, none, one-time, schedule) | CF-05, CF-08 |
| `check_cfd_finance.mjs` | The CfD bid through the shared financial engine: the adapter's sizes and capex (SECI's charges, the guarantees), the operating years' energy equals the simulation, the LC and the weekly penalty depend on the strike price, RECs at 50%, the solved strike price, the tariff lock, the quote, the after-term years, the live-model request, the levers | CF-09, CF-10 |
| `check_cfd_forms.mjs` | The CfD bid forms: every format's heading and all 224 blanks verbatim on their RfS page, every template token a blank, a company and a consortium bid leave no token or "undefined" in the 17 letters, struck and omitted paragraphs, the eleven checks on a good and a bad bid | CF-11 |
| `check_cfd_agent.mjs` | The CfD bid agent: 67 inputs round-trip, the 37-item voice script, the 16 tools | CF-14 |
| `check_bess_engine.mjs` | The BESS engine: every strategy keeps the contracted energy every year; oversize 0 is just enough for year 1; the optimizer's answer is no worse than any strategy on its grid | BESS tab |
| `check_nhpc_terms.mjs` | The Tender to Bid terms derived from an NHPC reading are each proved by a located quote (run by `test_nhpc_tender.py`) | BW-05 |
| `check_cfd_dispatch15.mjs` | The CfD 15-minute dispatch: the hour-to-block split keeps the energy and stays within bounds; a day's 96 blocks reconcile with the hourly day (generation, charging by source, delivered, sold, eight peak blocks, charging within the generation); the term's 525,888 blocks reconcile with every Contract Year's totals; the battery within its power and window | CF-07 |
| `check_hooks.mjs` | Every React component under `web/src`: no hook called after an early return (React error #310, the page gone); fails naming the file, line and component | all |
| `check_cfd_winning.mjs` | What wins: the evening price of the chosen hours above every evening hour's average, the Pool's net flow rising with the strike price and crossing zero at the evening price, the verdict at a low, a near and a far quote, the risks with the DSM charge sized | CF-11 |
| `check_cfd_review.mjs` | The Bid review: the uploaded 150 MW bid draws its findings (the price against the peak-power awards, own solar not at its best, the extra battery, the SoC window, the fade, inputs above the benchmark, the year-1 refinancing); the optimised benchmark bid draws none of the plant findings | CF-07 |
| `check_cfd_track.mjs` | The track to a quote: the chance function (sure, likely 50%, stretch 10%, zero; the tax rate fixed), the lever effects, a reachable quote (surest moves first, the chance the product, the last move on the quote), an impossible quote (out of reach, floor, chance 0), a quote above the model's price | CF-10a |
| `check_cfd_optimiser.mjs` | The own-RE optimiser (CfD): 800 synthetic searches find the exhaustive best; on six real 50 MW bids (no green market with group RE at ₹1, group RE as a bilateral agreement in the first 36 months, an existing plant, surplus sale on and off, the RE at month 21 so nothing meets every day, both policies) the optimiser's size is the best of every whole MW from 0 to 4 × the capacity; short days never rise with more solar; a locked size is kept | Size, own-RE sizing |
| `check_bid_file.mjs` | The bid file (Export and Import in the CfD Bid, CfD Own Solar and FDRE-X Bid tabs): a state written and read back is the same state and runs the same; a file that is not JSON, not a TenderOS bid, a bid of another tab or of a newer version is refused with the reason | Heading tools |
| `check_bid_input_sheet.mjs` | The Excel bid-input template (Download input template, Upload bid inputs) in the CfD Bid and CfD Own Solar tabs: every row has a yellow input cell with a note, a dropdown or range check and its key, groups once each; the template read back as written changes nothing; every input takes a value (percent typed and in a percentage cell, choices by label, dates as text); text in a number, out of range, not whole, a choice not in the list, an impossible date, a frozen input changed and an unnamed cost line each load nothing and name the cell; another tab's template, a non-template and a non-xlsx are refused; the battery augmentation and cost-line sheets are read | Fill bars |
| `check_cfd_own_solar.mjs` | The CfD Own Solar tab: an existing plant under a bilateral agreement charges the battery for its months only and inside the bought-power allowance; own RE's cost spent, and its debt drawn, in the year it is commissioned; with nothing late the tab's bid is the CfD Bid tab's; the summary, the comparison and the copy of one bid into the other | CfD Own Solar |
| `check_fdrex_bid.mjs` | The FDRE-X Bid tab (on the Tender to Bid steps, HiGHS sizing): the terms (four hours a night from the non-solar window, costliest or evening; the monthly rule with 10% free and 1.5 × tariff beyond, or the whole month; 5% bought at GDAM + charges; no sale in the solar hours without that connectivity; the PSM), the sizing request (demand only in those hours, the optimizer's switches, a fixed size kept), the finance on a sizing result (power bought, the PSM discount, the penalty, SECI's charges, the workbook's rows and names), dates, money at stake, the bid forms' view, a saved bid | FDRE-X |
| `check_licences.mjs` | Demo licences (`web/lib/workspace.js`, docs/LICENCES.md): who is a client, the per-viewer SQL condition (administrators see every workspace, built-in rows all), a licence switched off or ended, the end from days or a date, 200 generated passwords (format, no look-alikes, no repeats), the migration creating the administrator by hash only, the credentials card's lines. Browser flow, run by hand with `DEMO_MODE` off: the administrator signs in, gives two client licences (Copy puts the card on the clipboard), a client sees only its tab, no team or feedback, its licence under its name; a tab's route it was not given is refused (403); the other client cannot list, open or delete its bid (404); switching off ends its session (401) and sign-in says why; an ended licence says when; +30 days restores it | Licences |
| `check_tracked_documents.mjs` | The amended documents in track-change form (`web/src/tender/trackChanges.js`): every change row of the SECI RTC, CfD and FDRE-X packs placed in the document's text (struck and replaced, or added after its clause, a new clause after the one before it) or listed with the reason; at least 80% placed per pack (now 57 of 60: SECI RTC RfS 27 of 30, CfD RfS 24 of 24, FDRE-X PPA 6 of 6 and PSA 6 of 6); the Original view gives back the page's text and the track view loses none | Amended documents |
| `check_fdrex_whatif.mjs` | The FDRE-X Bid tab's What-if (a case seeded from an FDRE-X bid): demand only in the buyer's four hours, the battery and the purchases only in them, no sale in the solar hours without that connectivity, bought power within 5% and below the tariff, the penalised energy beyond 90% of each month at 1.5 × tariff, the PSM, buying off, the hard plan, no prices, SECI's charges and the live model's rows; an RTC case unchanged; under the sale rule nothing is counted as sold on a day left short, and power is bought first to complete a day that has surplus to sell | FDRE-X What-if |
| `check_fdrex_arena.mjs` | The FDRE-X Arena (`web/src/fdrex/arena/arenaModel.js`) on a fixed plant: bands dearest first; the four questions gate the race; a rider's bid (site CUF, scenario prices and financing, sizes to the optimizer, hurdle IRR); the required tariff clears both hurdles and no less does; stretch 0 at Base, 100 at the most favourable, below 0 for Conservative; the financing search buys tariff within the limits, least stretch first; a rider through the bands without and with financing (the re-size it asks for, a re-sized plant that falls short is out); the standings and the words; the returns at a quote equal the Finance step's quote check (capex on the sized plant included) and the quote the Arena says clears both hurdles clears them there; the effort words; the race's pace (all riders together, the time left, a solving bike that climbs with its time and finished iterations); the results workbook (five sheets, every plan and miss, number formats, assumptions in blue, the cautions, no formulas, the file name) | FDRE-X Arena |
| `check_fdrex_bid_agent.mjs` | The FDRE-X Bid tab's voice agent (`web/src/fdrex/bidAgent.js`): 22 tools with strict schemas, the market check (four auctions, the latest with its source, six bridge steps each taking the tariff down, the estimates named) and the market case (its inputs set as the bidder's, the sizing cleared), the tender brief and lookup with pages, the guided order, inputs and their limits, the sizing, results (the monthly rule, bought power, SECI's charges), the financials, the quote, the instant what-if, the traced energy, the bid forms, and the GPT-Live loop changing the screen | FDRE-X agent |
| `check_fdrex_model.mjs` | The earlier FDRE-X tab's model (kept while the bid forms use `rfsAmounts`): the tender's numbers and the model's own readings, the inputs, the dates from the Effective Date of the PPA, EMD, PBG and Success Charges, the day-by-day operation (four evening hours, 1 MWh per MW in an hour, bought power within 5%, nothing injected in the solar hours without that connectivity, the billing months), the PPA's own penalty example, the financial model (the tariff for the target IRR, the PSM discount, the monthly penalty at 1.5 × the tariff), the optimiser, the workbook request free of CfD-I | FDRE-X model |
| `check_peak_bid.mjs` | The Peak Solar Bid tab: the terms (four non-solar hours, the monthly rule, 5% bought, the sale mask, solar and the battery only, 50–3,000 MW); the VGF rule (₹12 / ₹15 lakh/MWh by the two cut-offs, 20 points, the delay cut to ₹2 lakh and none past 6 months, not claimed); the interim charging when the solar comes at month 18; the sizing request (wind fixed at nought); the finance with and without the VGF (a lower tariff, paid in full, 30% at commissioning, off the gross block in every year, carried to the workbook); dates, money at stake, the forms' view, a saved bid; the solar × battery tariff surface; the What-if; the voice agent's tools | Peak Solar; 4b the 15-minute dispatch in the financial model: the kept run's years (supply, sale and its revenue, bought power, penalised shortfall, worst month) replace the hourly sizing's, a run that is unfinished, short of the PPA years or without the sale's revenue is not used, the switch returns the hourly tariff to the paisa, the workbook request carries the years and says so, the agent states the basis |
| `check_peak_content.mjs` | The Peak Solar pack and its 26 formats (Section 7, Annexures A, C, H, K and M's three VGF formats): every quote on its PDF page, every Section 7 heading found, the page footers, no amendment yet | Peak Solar documents |
| `check_peak_forms.mjs` | The Peak Solar bid forms: which formats a bid needs (M1 and M2 with the VGF claimed, M3 without), every blank's value (EMD and PBG on solar MW and battery MWh), the letters' wording on the RfS pages (513 stretches), the bid checks and the pack; the bidder's letterhead only on the bidder's own letters | Peak Solar forms |
| `check_dmrc_content.mjs` | The DMRC ORE/01 conditions and pack: 113 conditions, 10 dates and 16 bid steps, every quote on its PDF page (139); each of the 25 formats on its page; the numbers the model applies are those of the quotes; Annexure F's 18 × 24 ranges, the one cell printed the wrong way round, and the yearly totals (259 / 294 / 328 MU from 06:00 to 17:00) | DMRC documents |
| `check_dmrc_bid.mjs` | The DMRC Bid tab's model side: the year of demand (250 MU in the solar hours, 685 MWh a day through the battery, never above 150 MW), the two rules (the battery's hours monthly with the 1.5 × penalty, or hard; the solar hours a 90% annual floor), the offtake and shape choices, the state and a saved bid read back, the sizing request (demand, masks, no wind, no bought power, the sale), the dates from the Letter of Award and the money at stake; the choices: the surplus on the exchange, under DMRC's first right at 60% of the tariff, all to DMRC or not sold; GST on the penalty (1.77 × the tariff); the guarantees' commission in the project cost and as a yearly line; two locations (shares 40% to 60%, the blended CUF and profile, the second's connection) | DMRC bid |
| `check_dmrc_forms.mjs` | The DMRC bid forms: the 24 formats of Section 9 (255 blanks, 63 enclosures and notes), every heading and blank context on its PDF page (342), the letters' wording on the RfS pages (356 stretches), which formats each choice brings (company or consortium, EMD by bank guarantee, FDR, transfer or draft, an affiliate), every blank's value on four filled bids, and the 13 checks on a good bid and on bad ones | DMRC forms |
| `check_agent.mjs` | The agent box's service, with a stand-in for Claude Code and for the deployer: a request becomes a checked commit on its own branch, in its own working copy; a protected file, a failing check, a question and a crash are each handled; a follow-up resumes the same session; preview, apply, undo and discard only in the order the box allows; one request at a time; only the token opens the service | Agent box |
| `check_comments.mjs` | Comments on any section: the email a comment becomes (who, where, on what, the words); the Resend call (key, recipients, sender, reply-to); what is kept when the key or the recipient is missing, when Resend refuses and when it cannot be reached; that any signed-in user may comment, the settings reach the web app, and the agent box is off unless asked for | Comments |
| `check_help.mjs` | The help bot: the prebuilt questions and answers are well formed; each entry's own phrasings find it, a reworded question per entry finds its entry and questions outside the set find none; the request the model gets when no prebuilt answer fits (cached system text, model, effort, earlier turns) and what becomes of no answer, a refusal, a failed call, the day's limit and a missing key; the Claude Code prompt, the picture and the attachments in a comment's email | Help bot |
| `check_fdrex_content.mjs` | The FDRE-X pack and bid formats: every quote of the documents, the twelve rows of Amendment-01, the schedule, the bid process and all 307 blanks of the 23 formats on their PDF pages | FDRE-X documents |
| `check_fdrex_forms.mjs` | The FDRE-X bid forms: which formats a bid needs (the three EMD and PBG instruments, a consortium, another entity's connectivity), every blank's value, the 23 letters' wording on the RfS pages, the bid checks and the bid pack; the RfS's notes on a blank dropped once it is filled (after a unit, in round brackets, the RfS's unclosed bracket cut at its comma) and kept while it is empty, the bidder's name never followed by its note in the rendered letters | FDRE-X forms |
| `check_fdrex_agent.mjs` | The FDRE-X agents: every input round-trips, the voice script, the tools through a scripted session, the tariff check on the full model, the tender lookup over the 450 terms, the analyst's tools and loop against a stand-in model; no network call; no CfD-I wording | FDRE-X agents |
| `check_fdrex_review.mjs` | The FDRE-X Bid review's findings on three bids and the 15-minute dispatch (sixteen peak blocks a day, the days' and years' sums equal to the model's) | FDRE-X size |
| `check_fdrex_blocks.mjs` | The FDRE-X workbook with the 15-minute dispatch behind its energy: the sheets equal the model's years, the Live model reads them, LibreOffice recalculates every formula (about 2.3 lakh), the contracted capacity doubled on the Inputs sheet doubles the supply due | FDRE-X workbook |
| `check_finance_v3.mjs` | The finance team's inputs of 4 November, one block per feature with every other input off: carbon adds the expected ₹ cr to revenue; a 6-month part delay halves year-1's operating share; the cash sweep lowers the closing debt and lifts later DSCRs; quasi-equity interest accrues below the lender's DSCR floor; mezzanine in the funding lowers the equity cheque; the peak DSRA is at least the next-year DSRA; SLM and WDV book rows both present and SLM equals the old book depreciation; thin capitalisation disallows and carries; the lender's XIRR sits at the senior rate without fees; the sensitivity table has every axis; with half-yearly, quarterly or monthly instalments (step-up, equal, annuity, balloon) the year's interest is the rate on the average balance and never negative; and the fingerprint of every pre-existing case unchanged | FMV-03 to FMV-34 |
| `check_live_model.mjs` (v3 cases) | One workbook case per finance v3 feature, recalculated by LibreOffice and compared with the app: the Inputs sheet, the dated year row, every new row and sheet | FMV-02, workbook column of the FMV rows |

## Browser end to end (`tests/e2e`)

Playwright in Chromium, 1500 × 1000, against a running stack in demo mode (`TENDEROS_DEMO=1`), or
with a login (`TENDEROS_EMAIL`, `TENDEROS_PASSWORD`). Every test fails on any uncaught page error
(`page.on("pageerror")`).

| File :: test | The flow | Feature |
| --- | --- | --- |
| `test_tender_to_bid.py::test_nhpc_tender_to_bid` | Upload the NHPC RfS; the scan screen (five agents, every scrolled line on its page, the key dates with their page, "264 pages"); capacity 600 MW in the 50–600 range; sources solar, wind, battery; benchmarks; HiGHS sizing; every tender condition Met (the two 2-hour windows held in each of the 10 hours); Financials: tariff, equity IRR 14%, DSCR; the Excel downloads and its Live model matches before and after LibreOffice recalculates it | TI-01, TI-03, BW-04, BW-05, S-01, F-02, F-03, F-05 |
| `::test_prefilled_simulation` | The prefilled WBSEDCL tender opens straight in the workflow; 1,500 MW; back to the start screen which offers Continue | BW-01 |
| `::test_skip_and_reduced_motion` (×2) | Skip and `prefers-reduced-motion` both reach the workflow without the animation | TI-03 |
| `::test_tender_set` | The five SECI documents uploaded at once: amendments applied (100 → 50 MW), Documents, Changes with the target filter and a change's detail, Clarifications, Formats with a detail, Process, Search | TI-02, TI-06 to TI-10 |
| `::test_bess_tender_goes_to_the_bess_tab` | A standalone battery RfS: the scope notice and the hand-off to the BESS tab, which reads it | TI-01, BESS tab |
| `test_seci_tab.py::test_documents_and_conditions` | Six documents, the process, the queries, the changes with the Amendment-02 filter, a quote's PDF link opens its page, 50+ conditions with the RfS's original wording, specific conditions' texts | TI-11 |
| `::test_bid_on_screen` | 200 MW, costliest-hours Peak, penalty, Amendment-03 profile, the PPA date's derived dates; benchmarks; the loss-kind tabs; the one-line schematic; the steps' teams; Finance inputs (debt terms, construction, DSM); HiGHS sizing; the compliance table and the hour Sankey; the agent's charts and the typed energy check with the trace; money at stake; the quote check below target; the particulars; Format 7.1 beside the RfS, blanks, context page, review and re-review; 7.10, 7.2 not needed; the letter with an edit, revert, Word and PDF (single and all); the bid pack; the Excel with the dispatch sheets, read back in the trace; the What-if step seeded from the sizing with the levers; the 15-minute dispatch of 25 years and its workbook; saved and reopened from the library with the letter edit | BW-01 to BW-05, BW-08, D-07, D-09, D-10, F-01 to F-05, F-14, S-04, S-06, W-01, W-02 |
| `::test_agent_panel` | The GPT-Live panel: without a key it says how to set it up and Start is disabled; with one, Start sends the WebRTC offer and shows the voice service's answer | TI-13 |
| `test_round_the_clock.py::test_rtc_workbook` | The RTC tab's default plant: tariff and equity IRR read, the Excel's Live model matches before and after LibreOffice | F-05 |
| `::test_rtc_separate_sites` | Separate sites in the Battery chapter: nothing to enter, each battery from its own site, the split shown; the workbook still matches | D-08, D-09 |
| `test_demo2.py::test_traceable_model_round_the_clock` | Equity IRR opens the trace with `IRR(`; follow a reference and back; every input under it; a cell of the 25-year table opens at its year | F-04 |
| `::test_plant_studios_fill_the_bid` | The solar studio's module price moves the cost and Apply writes the capex; the wind studio's turbine writes the CUF; the profile on screen | D-02, D-03, D-04 |
| `::test_what_if` | Bid at the needed tariff gives the 14% IRR; no battery fails the storage check; Reset; a return opens the trace | W-01 |
| `::test_generation_traces_to_15_minutes` | Delivered → bus total → solar's year as MW × CUF × 365 × 24 → months → 21 June's 96 blocks → 35,040 blocks | F-04 |
| `::test_recent_tenders_and_cerc_upload` | The SECI results; a synthetic CERC order uploaded, read into petition, date, petitioner and winners; checked; the PDF served; deleted | TI-14 |
| `::test_winning_bid_step` | The bridge of 8 rows from ₹6.50 to ₹5.25, the head, the disclosed winners | BW-09 |
| `test_team.py::test_assign_answer_accept_and_return` | A saved bid; three assignments (capex to procurement, Format 7.1 to finance, a condition to legal); each desk answers (value, signed PDF, note) from its own View as; accept, return with a note, answer again, accept; each acceptance a saved version; the demo outbox; the answers in the bid; the server's 404s | E-03, E-07, BW-06 |
| `test_team_mode.py::test_ping_a_teammate_for_a_box_and_fill_in_the_answer` | Send icons only on the boxes other teams fill (fewer than the boxes); the send icon beside the lock of What-if › Interest rate; @finance.desk suggested; the ping; the Finance desk's inbox, Open field, a reply with 9.25; Fill in as the manager; Team setup's seats and a saved title | E-04, E-05 |
| `test_evidence.py::test_attach_evidence_sign_off_and_download_the_register` | A paperclip beside each send icon; a note and a link on What-if › Interest rate (count 2); sign-off green; a changed value amber; the note removed; the register CSV; the demo left as it was | E-01, E-02 |
| `test_theme.py::test_day_and_night` | Night by default; day mode: background, logo, the chart's fills; kept across a reload and on the library pages; night again | P-07 |
| `::test_switch_redraws_open_charts` | Switching with a chart on screen redraws it at once | P-07 |
| `test_mcp.py::test_mcp_server` | Initialize, tools/list, `tender_lookup` with an Amendment-03 page link, `check_bid`, a wrong token 404, a GET 405 (needs `MCP_TOKEN`) | TI-15 |
| `test_cfd_bid.py` (2 tests, about 3 min) | A whole SECI CfD-I bid: the eleven steps with their teams, the explainer, the six documents and 40 changes with the filter, 249 conditions in force, 100 MW with the key dates, Fill up, the repayment select, Size the plant with the optimiser, the sized plant and its seven checks, the financial model's tiles and the traceable model, the workbook with its nine sheets, the levers, the particulars, Format 7.1 and the letters as Word, the reference bids, Save and reopen from the library; Tender to Bid reads the CfD-I set, types it as a Contract for Difference tender and hands off to the CfD Bid tab | CF-01 to CF-13, TB-CfD |
| `test_finance_v3.py::test_finance_team_inputs_and_statements` | The finance team's inputs: on the SECI tab's Finance inputs step the ten groups (timeline, construction, generation, operating cost, debt, quasi-equity and mezzanine, guarantees, tax, returns, sensitivity) open and close, a COD date is typed, an EMD guarantee preset adds a row, carbon credits are switched on; on Round the Clock (the model is instant there) the F.1 toggle shows the same groups, carbon on adds the "Carbon credits" line to F.4 and lifts total revenue, a COD date puts month names on the year headers, F.5 Returns, F.7 Balance sheet and cash-flow statement are present, F.8 runs the sensitivities and lists the axes; the CfD tab's Finance inputs step carries the ten groups too | FMV-03, FMV-09, FMV-26, FMV-29 to FMV-34 |
| `test_click_tour.py` (6 tests, about 1 min) | The fast tour: every sidebar tab, the zone badge, day/night; Tender to Bid's six steps on the prefilled tender with Fill up, One site / Separate sites, the before-sizing states; the SECI tab's ten steps with their teams, the amendment filter, the RfS wording, the bid choices, Fill up, the loss-kind tabs, the schematic on one and two sites, the solar studio, the repayment methods, construction months, the drawdown profile, the DSM switch, the What-if levers, the formats and the letter view, the winning bid, the Save dialog, the agent panel, the lock alone on the bid size (the bid team's own choice), Reset; the standalone What-if (Bid at this tariff, levers, trace, the paperclip and the send icon on Interest rate, the lock alone on Contracted capacity, Reset); Round the Clock's chapters, separate sites, the repayment select, the construction view; BESS chapters; the CfD tab's eleven steps with their teams, the worked example, the amendment filter, 200+ conditions, Fill up, the finance terms, the financial model tiles, the formats, the reference bids; Recent tenders; Team setup; Messages. No long job; no 5xx from the API; no page error | the quick path of every feature above |

## Deploy tests (`tests/deploy`)

| Test | What it asserts |
| --- | --- |
| `test_patch_tool.py` (9) | The enterprise patch tool's verify path without Docker: the manifest lists every file with its sha256; tamper and stray files are reported; the changelog section; the manifest CLI; `tenderos-patch verify` accepts a good bundle and rejects a tampered file, a file outside the manifest, a bad signature and a manifest edited after signing (a test keypair made with openssl) |

## Instance checks (by hand, once per release)

| Check | How | Expected |
| --- | --- | --- |
| Core zone | Start an instance with `TENDEROS_ZONE=core`; call the voice agent, a tender-read route and a sizing | The voice agent 403; the tender-reading routes (`bid/tender/read`, `read-set`, `bid/cerc-order`, `bess/parse`) 403 with "Not in the core zone…"; sizing allowed; the badge reads "Core zone" |
| `next build` | `make build` | Builds with no error |

## How to run each level

```
# unit and API tests (3–5 min; no services)
make test                      # .venv/bin/python -m pytest -q -m "not slow" tests/engine tests/test_seci_pack.py tests/e2e/test_nhpc_tender.py
make test-slow                 # the slow sizing LPs (10–20 min)
.venv/bin/python -m pytest -q tests/deploy      # the patch tool (2 s)
make lint                      # ruff over engine, tests and the two demo tools

# model checks (2–4 min; LibreOffice for the recalculation steps)
make check-web                 # node tools/check_*.mjs, except the NHPC one
node tools/check_live_model.mjs            # one of them on its own

# the browser suite (6–7 min) against a running stack
bash tools/dev.sh              # or docker compose up -d; DEMO_MODE=1 for the demo
TENDEROS_URL=http://127.0.0.1:3000 TENDEROS_DEMO=1 MCP_TOKEN=<the server's> make e2e
# one file, with a Chromium binary and screenshots
TENDEROS_URL=http://127.0.0.1:3000 TENDEROS_DEMO=1 PLAYWRIGHT_CHROMIUM=/opt/pw-browsers/chromium-1194/chrome-linux/chrome \
  SCREENSHOTS=/tmp/shots .venv/bin/python -m pytest -q -m slow tests/e2e/test_click_tour.py -p no:cacheprovider

# the whole demo with the PDF report (40–60 min; every long job)
make demo
```

Environment variables:

| Variable | Used by | Meaning |
| --- | --- | --- |
| `TENDEROS_URL` | e2e | The web app (`http://127.0.0.1:3000`) |
| `TENDEROS_DEMO=1` | e2e | A demo deployment: no sign-in; the team's seats are switched with View as (the team, evidence and click-tour tests need it) |
| `TENDEROS_EMAIL`, `TENDEROS_PASSWORD` | e2e | A sign-in instead of demo mode, for the tests that do not need View as |
| `MCP_TOKEN` | `test_mcp.py` | The server's token; without it the MCP test is skipped |
| `PLAYWRIGHT_CHROMIUM` | e2e | A Chromium binary when Playwright's own is not installed |
| `E2E_SHOTS`, `SCREENSHOTS` | e2e | Folders for screenshots (the journey tests; the team, evidence and click-tour tests) |
| `E2E_IGNORE_HTTPS_ERRORS=1` | e2e | A self-signed certificate (Caddy on localhost) |
| `CFD_DOCS_DIR` | `test_cfd_terms.py` | A folder with the CfD Agreement PDF, to check its quotes too (the RfS and the amendments are in `web/public/tenders/seci-cfd-i/`) |
| `EXTRACTION_WBSEDCL_RFP` | `test_extraction.py` | The WBSEDCL RfP when it is not in `samples/` |
| `TENDEROS_ZONE=core` | the instance check | A core-zone instance |

Markers: `slow` = needs the running stack (browser) or takes minutes (the sizing LPs). `make test`
deselects it; `make e2e` and `make test-slow` select it.

## Latest results

As reported by the latest full run (5 November 2026, the finance v3 build, demo stack on the development machine):

| Level | Result |
| --- | --- |
| `next build` | OK |
| `make test` (unit suite) | passed, no failures (the three optional-input skips as before) |
| `make check-web` | `check_finance_v3` (26 blocks), `check_rtc_engine`, `check_live_model` (15 cases, LibreOffice recalculation, 35 ok lines), `check_cfd_finance`, `check_cfd_model`, `check_trace` (10,684 cells), `check_dispatch_sheets`, `check_mcp`: all passed |
| `tests/e2e/test_finance_v3.py` | 1 passed in 19 s |
| Browser suites (round the clock, SECI tab, click tour, demo 2, feedback, evidence, theme, team, team mode, API keys, MCP) | 25 passed, 1 skipped in 4 min 38 s |
| `tests/e2e/test_cfd_bid.py` and `test_tender_to_bid.py` | 8 passed in 2 min 19 s |

## How to read a failure

* **pytest (engine, pack, deploy).** The `FAILED path::test - message` line names the test; the
  assertion above it prints both sides. A `skipped` is a missing optional input (highspy, pymupdf,
  the CfD documents, node), never a failure; `-rs` prints the reason.
* **Model checks.** Each `check_*.mjs` stops at its first failed `assert` with the message in the
  script (for example "solar CUF calibrated") and a stack trace to the line; the script's header
  comment says what it covers. `check_live_model.mjs` prints "not run" for steps 2 and 3 when
  `soffice` is missing: install LibreOffice rather than treat it as a pass.
* **Browser tests.** A `TimeoutError: … waiting for locator("[data-testid=…]")` means the screen
  did not reach that state in time: open the app by hand at that step (the test's docstring names
  the flow) and look for an error toast or a blank section. An `AssertionError` prints the text the
  page showed, which usually says what differs from the expected (a count, a label, a value). The
  session's exit asserts `not errors`: a list of uncaught browser errors, with the message of
  each, is an app bug, not a test problem. `_tour()` in the click tour also lists any API answer
  of 500 or more as `status METHOD url`. Set `SCREENSHOTS` or `E2E_SHOTS` to keep a picture of
  each step. Timeouts: sizing waits up to 30 min, the stack's first page 60 s, the RTC finance stats
  120 s; a slower VM needs no change.
* **Flakiness known and handled.** The format review button can move under the pointer while the
  RfS page loads (`_review` in `test_seci_tab.py` clicks again); the send and paperclip icons take
  clicks only while their box is hovered (`_icon_for`, `_box_dot`, `_clip` hover first). The team,
  evidence and ping tests write to the shared demo database and tidy up after themselves; a run
  interrupted half way can leave a thread, an evidence item or a saved "Team test bid …" behind,
  which does not fail the next run.

## Not covered by automation

Read from the tests; each is a manual case in `CLICK-TESTS.md` where it is clickable.

* **Long jobs in the browser, other than the SECI and NHPC sizings:** the Round the Clock
  optimizer (the theatre, the worker, the Settings panel), the BESS "Optimize the bid", the CfD
  "Optimise own RE" and Stop. Their models are checked by `tools/check_rtc_engine.mjs`,
  `check_bess_engine.mjs` and `check_cfd_model.mjs`, and `tests/engine/test_rtc_lp.py`.
* **Uploads in the browser other than tenders and the CERC order:** CSV demand, solar and wind
  profiles in Round the Clock and on the source cards; a BESS RfS uploaded on the BESS tab itself
  (only the hand-off from Tender to Bid is driven); evidence of kind *file* (the tests attach a
  note and a link); the Tender step's model reading of an open tender (`bid-fill-model`).
* **Downloads not asserted:** the CfD workbook, the Round the Clock CSV export, the profile CUF
  file and justification from the browser (their content is checked in `check_cuf_file.mjs`), the
  pre-bid queries Word file, the letter offered to print in the Team panel.
* **Finance inputs the model checks cover but no browser test clicks:** refinancing, instalments a
  year, the moratorium, the DSM steps table, the drawdown profiles' effect on IDC (the click tour
  changes the selects and months but does not read the model's answer).
* **Finance team's inputs (v3) the engine and workbook checks cover but the browser test does not
  fill:** phasing, parts, bridge, life extension, repowering, augmentation schedule, O&M splits,
  other fixed lines, step-down, top-up, prepayment, sweep, DSRA basis, quasi-equity, mezzanine,
  tax basis and lives, HoldCo and lender inputs (the browser test opens every group and fills the
  COD, carbon and one guarantee; `tools/check_finance_v3.mjs` proves each input's effect).
* **What-if:** Apply on a lever row; the solar and wind studios opened from the What-if tab; the
  week slider.
* **Library:** the scenario versions page and Compare; saving on Round the Clock and BESS;
  "Save as new scenario" on a linked bid.
* **Team:** "Add to team", deactivating a member, the send-icon mode (Always / On hover), "Mark
  all read"; a user signed in with an account (not View as); email through real SMTP (the demo
  outbox only).
* **Accounts and access:** the login page, first-run setup, Users and Activity admin pages, tab
  access and the Restricted screen (`allowedTabs`), the app chooser of the shared VM (only passed
  through when present).
* **Cloud services live:** the Anthropic model reading of a tender (a fake SDK and a mock
  transport), Docling and LlamaParse (recorded fixtures and mock transports), the GPT-Live voice
  agent with a real key (the refusal path is driven; a conversation is not), email delivery.
* **Zones and deployment:** the core zone's 403s are an instance check by hand, not a test;
  `tenderos-patch apply`, `rollback` and `status`, `install.sh`, `build-bundle.sh`, the enterprise
  compose overlay, `backup.sh` and a restore (all need a Docker daemon or a second machine).
* **Browser matrix:** Chromium only, one viewport (1500 × 1000), night mode except the theme
  test; no Firefox, Safari, phone widths, keyboard-only navigation or accessibility checks; day
  mode is checked by colour sampling on one chart, not visually.
* **Non-functional:** concurrency (two people on one bid), performance under load, memory of
  long sessions, the 6-hour MCP session expiry, the 15-second team refresh timing.
* **Content:** the wording of every condition, change and clarification is checked for its quote
  on its page, not for its meaning; the benchmarks' figures (CERC norms, 2025–26 prices) and the
  DSM norms are asserted as the app's own numbers, not against the notified texts.
