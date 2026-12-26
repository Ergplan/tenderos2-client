// The Arena's results as an Excel workbook, for an investment-committee pack: the most feasible
// plan per band and site, every plan that reached a band, the bands each rider missed and why, and
// the assumptions each rider raced on. Every number is an output of the app's HiGHS sizing and
// financial model at the race's inputs; the file holds values, not formulas, and does not
// recalculate. ExcelJS is passed in; no browser APIs: checked in Node by tools/check_fdrex_arena.mjs.
import { SCENARIO_FIELDS, bandLabel, bandWords, standings, stretchWords } from "./arenaModel.js";

const FONT = { name: "Arial", size: 10 };
const BOLD = { ...FONT, bold: true };
const INPUT = { ...FONT, color: { argb: "FF0000FF" } }; // blue: an assumption the race was given
const MUTED = { ...FONT, italic: true, color: { argb: "FF595959" } };
const HEAD_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9E1F2" } };
const BEST_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2EFDA" } };
const WARN_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };

const FMT = {
  tariff: '"₹"0.00', tariff3: '"₹"0.000', pct: "0.0%", pct2: "0.00%", dscr: "0.00", mw: "#,##0", cr: '"₹"#,##0" cr"',
  crPer: '"₹"0.00" cr"', years: '0" y"', int: "0", cuf: "0.0%",
};

const num = (x) => (Number.isFinite(Number(x)) && x !== null && x !== "" ? Number(x) : null);
const READERS = { cfo: "CFO / finance head", bidManager: "Bid manager" };
const LEVERS = { design: "Design only: each scenario keeps its financing", financing: "Design and financing: agents may change debt, tenor and rate within the limits" };
const BINDING = { irr: "equity IRR", dscr: "lowest DSCR" };
const isAssumedSite = (site) => site.solar?.source === "typical" || site.wind?.source === "typical" || /assumed/i.test(site.name || "");
/** Which of a site's profiles are TenderOS's typical shapes rather than site data, in words. */
const typicalWords = (site) => {
  const t = ["solar", "wind"].filter((k) => site[k]?.source === "typical");
  return t.length === 2 ? "typical solar and wind shapes" : t.length === 1 ? `typical ${t[0]} shape` : "";
};
const round = (x, d) => (x === null ? null : Math.round(x * 10 ** d) / 10 ** d);

/** A sheet with a header row (row `at`), column widths and number formats; returns add(row values). */
function table(ws, at, cols) {
  ws.columns = cols.map((c) => ({ width: c.width || 14 }));
  const head = ws.getRow(at);
  cols.forEach((c, i) => {
    const cell = head.getCell(i + 1);
    cell.value = c.head;
    cell.font = BOLD;
    cell.fill = HEAD_FILL;
    cell.alignment = { wrapText: true, vertical: "top" };
    cell.border = { bottom: { style: "thin" } };
  });
  head.height = 45;
  let r = at;
  return (values, o = {}) => {
    r += 1;
    const row = ws.getRow(r);
    cols.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      const v = values[i];
      cell.value = v === undefined ? null : v;
      cell.font = o.font || (c.input ? INPUT : FONT);
      if (c.fmt && typeof v === "number") cell.numFmt = c.fmt;
      if (c.wrap) cell.alignment = { wrapText: true, vertical: "top" };
      if (o.fill) cell.fill = o.fill;
    });
    return r;
  };
}

/** Each reached plan as a flat record, best first within its band. */
export function planRecords(race, riders, progress) {
  const out = [];
  for (const row of standings(progress, riders)) {
    row.plans.forEach(({ rider, plan }, i) => {
      const s = plan.lp?.sizes || {};
      const at = plan.at || {};
      const fin = {
        debtFraction: plan.fin?.debtFraction ?? rider.scenario.debtFraction,
        tenorYears: plan.fin?.tenorYears ?? rider.scenario.tenorYears,
        interestRate: plan.fin?.interestRate ?? rider.scenario.interestRate,
      };
      out.push({
        band: row.band, rank: i + 1, best: i === 0, rider, plan,
        quote: plan.quote, required: plan.required, binding: plan.binding,
        solarMw: s.solarMw, windMw: s.windMw, bessMw: s.bessMw, bessMwh: s.bessMwh, highsTariff: plan.lp?.tariff,
        equityIrr: at.equityIrr, projectIrr: at.projectIrr, minDscr: at.minDscr, avgDscr: at.avgDscr,
        capexCr: at.capexCr, debtCr: at.debtCr, equityCr: at.equityCr, fin,
        changed: plan.changed || [], stretch: plan.stretch,
      });
    });
  }
  return out;
}

/** Every band a rider did not reach, with the tariff it would need and why. */
export function missRecords(race, riders, progress) {
  const out = [];
  for (const rider of riders) {
    for (const c of progress[rider.id]?.checkpoints || []) {
      if (c.status !== "out") continue;
      const why = c.error ? `The HiGHS run failed: ${c.error}`
        : c.resized ? "Re-sized by HiGHS on the new financing, the plant still needs more than the band allows"
          : c.fullRoom ? "Even with the financing at the limits you set, the plant needs more than the band allows"
            : race.levers === "financing" ? "Out of reach within the financing limits" : "Out of reach on its scenario's financing (design-only race)";
      out.push({ band: c.band, rider, closest: c.closest, why });
    }
  }
  return out;
}

/**
 * The workbook for a finished (or stopped) race: { race, riders, progress } as useArena holds
 * them. Returns the ExcelJS workbook (call workbook.xlsx.writeBuffer()).
 */
export function buildArenaWorkbook(ExcelJS, { race, riders, progress, writtenAt = new Date() }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "TenderOS";
  wb.title = "FDRE-X Arena results";
  const rows = standings(progress, riders);
  const plans = planRecords(race, riders, progress);
  const misses = missRecords(race, riders, progress);
  const runs = Object.values(race.runs || {});
  const done = runs.filter((r) => r.status === "done").length;
  const allowFinancing = race.levers === "financing";
  const assumedSites = race.sites.filter(isAssumedSite);

  // ---- Read me
  const readme = wb.addWorksheet("Read me", { properties: { tabColor: { argb: "FF1F3864" } } });
  readme.columns = [{ width: 34 }, { width: 100 }];
  let r = 0;
  const line = (a, b, o = {}) => {
    r += 1;
    const ca = readme.getCell(r, 1);
    const cb = readme.getCell(r, 2);
    ca.value = a ?? null;
    cb.value = b ?? null;
    ca.font = o.font || BOLD;
    cb.font = o.valueFont || FONT;
    cb.alignment = { wrapText: true, vertical: "top" };
    ca.alignment = { wrapText: !o.nowrap, vertical: "top" };
    if (o.fmt) cb.numFmt = o.fmt;
    if (o.fill) { ca.fill = o.fill; cb.fill = o.fill; }
  };
  line("FDRE-X Arena results", null, { font: { ...BOLD, size: 14 } });
  line(`Written ${writtenAt.toISOString().slice(0, 10)} from the race in the app`, null, { font: MUTED, nowrap: true });
  r += 1;
  line("Race started", race.startedAt ? new Date(race.startedAt).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "–");
  line("Race ended", race.finishedAt ? `${race.finishedAt.replace("T", " ").slice(0, 16)} UTC (finished)` : race.stoppedAt ? `${race.stoppedAt.replace("T", " ").slice(0, 16)} UTC (stopped before the end: some cells may be missing)` : "Still running when written: some cells may be missing");
  line("Written for", READERS[race.reader] || race.reader || "–");
  line("Hurdles", `Equity IRR at least ${(race.hurdles.equityIrr * 100).toFixed(1)}%, lowest annual DSCR at least ${race.hurdles.minDscr.toFixed(2)}`, { valueFont: INPUT });
  line("What the agents could change", LEVERS[race.levers] || race.levers);
  if (allowFinancing) line("Financing limits", `Debt up to ${(race.limits.debtFraction * 100).toFixed(0)}%, loan up to ${race.limits.tenorYears} years, interest down to ${(race.limits.interestRate * 100).toFixed(2)}%`, { valueFont: INPUT });
  line("Tariff bands", rows.map((x) => bandLabel(x.band)).join(", ") + " (₹/kWh)", { valueFont: INPUT });
  line("Riders", race.mode === "agentic" ? `${riders.length} agents: the best of ${race.screened} combinations of a site, a design, prices and financing by their screened chance of ₹${Number(race.target).toFixed(2)}` : `${riders.length}: ${race.sites.length} site(s) × ${race.scenarios.length} scenario(s)`);
  line("HiGHS runs", `${done} optimised plant(s) back of ${runs.length} submitted`);
  const bid = race.bid || {};
  if (bid.bid?.baseMw) line("Contracted capacity", `${bid.bid.baseMw} MW${bid.bid.greenshoe ? " plus greenshoe" : ""}`);
  if (bid.fdrex?.ppaDate) line("PPA date", bid.fdrex.ppaDate);
  if (bid.market) line("Market sales", bid.market.sell ? `On, priced at ${bid.market.source || "market"} prices` : "Off");
  line("Everything else", "The tender's rules, O&M, tax and the other inputs are the FDRE-X tab's bid as it was when the race started.");
  r += 1;
  line("Read this before using the numbers", null, { font: { ...BOLD, color: { argb: "FFC00000" } } });
  const cautions = [
    "Every number is an output of the app's HiGHS sizing and 25-year financial model at the race's inputs. The cells hold values, not formulas: changing them here recalculates nothing.",
    ...assumedSites.map((s) => `${s.name}: ${typicalWords(s) ? `uses TenderOS's ${typicalWords(s)}, not measured data from the site` : "an assumed site"}. Treat its results as indicative until the race is run on your own site profiles.`),
    "The scenario prices and lending terms are estimates (their basis is on the Assumptions sheet), not quotes from suppliers or lenders.",
    "Before quoting, open the plan in the bid (\"Open this plan in the bid\" in the Arena) and check it on the Financial model step's quote check.",
  ].filter(Boolean);
  for (const c of cautions) line("•", c, { font: FONT, fill: WARN_FILL });
  r += 1;
  line("Sheets", null);
  line("Results", "Per band and site, the most feasible plan (least stretch first) or how far the site's best rider was from the band.", { font: FONT });
  line("Plans", "Every plan that reached a band: the plant, the quote and what it earns there, the financing and the stretch.", { font: FONT });
  line("Misses", "Every band a rider did not reach, with the tariff it would need and why.", { font: FONT });
  line("Assumptions", "What each rider raced on: the site's solar and wind profiles and CUFs, the scenario's prices and lending terms. Blue cells are assumptions.", { font: FONT });
  r += 1;
  line("By band", null);
  for (const row of rows) line(bandLabel(row.band), bandWords(row, race.hurdles, allowFinancing).replace(`${bandLabel(row.band)}: `, ""), { font: FONT });

  // ---- Results: band × site
  const res = wb.addWorksheet("Results", { views: [{ state: "frozen", ySplit: 3, xSplit: 1 }] });
  res.getCell(1, 1).value = "The most feasible plan per band and site (least stretch first); green marks the band's best";
  res.getCell(1, 1).font = BOLD;
  const addRes = table(res, 3, [{ head: "Tariff band (₹/kWh)", width: 18 }, ...race.sites.map((s) => ({ head: `${s.id} · ${s.name}${typicalWords(s) ? ` (${typicalWords(s)})` : ""}`, width: 34, wrap: true }))]);
  for (const row of rows) {
    const cells = race.sites.map((s) => {
      const best = row.plans.find((p) => p.rider.site.id === s.id);
      if (best) return `${best.rider.scenario.name}: quote ₹${best.plan.quote.toFixed(2)}, ${(best.plan.at.equityIrr * 100).toFixed(1)}% equity IRR, DSCR ${Number(best.plan.at.minDscr).toFixed(2)}, stretch ${best.plan.stretch.index}${row.plans[0] === best ? " (best)" : ""}`;
      const miss = misses.filter((m) => m.band.id === row.band.id && m.rider.site.id === s.id).map((m) => m.closest).filter(Number.isFinite).sort((a, b) => a - b)[0];
      return Number.isFinite(miss) ? `Out: needs ₹${miss.toFixed(2)}` : "–";
    });
    const at = addRes([bandLabel(row.band), ...cells]);
    race.sites.forEach((s, i) => {
      const best = row.plans.find((p) => p.rider.site.id === s.id);
      if (best && row.plans[0] === best) res.getCell(at, i + 2).fill = BEST_FILL;
    });
  }

  // ---- Plans
  const pl = wb.addWorksheet("Plans", { views: [{ state: "frozen", ySplit: 1, xSplit: 3 }] });
  const addPlan = table(pl, 1, [
    { head: "Tariff band", width: 14 }, { head: "Site", width: 26, wrap: true }, { head: "Scenario", width: 14 }, { head: "Rank in band", width: 8, fmt: FMT.int },
    { head: "Quote (₹/kWh)", fmt: FMT.tariff }, { head: "Needs for both hurdles (₹/kWh)", fmt: FMT.tariff3 }, { head: "Hurdle that sets it", width: 14 },
    { head: "Solar (MWac)", fmt: FMT.mw }, { head: "Wind (MW)", fmt: FMT.mw }, { head: "Storage (MW)", fmt: FMT.mw }, { head: "Storage (MWh)", fmt: FMT.mw },
    { head: "HiGHS sizing tariff (₹/kWh)", fmt: FMT.tariff3 },
    { head: "Equity IRR at the quote", fmt: FMT.pct2 }, { head: "Project IRR at the quote", fmt: FMT.pct2 }, { head: "Lowest DSCR", fmt: FMT.dscr }, { head: "Average DSCR", fmt: FMT.dscr },
    { head: "Project cost (₹ cr)", fmt: FMT.cr }, { head: "Debt (₹ cr)", fmt: FMT.cr }, { head: "Equity (₹ cr)", fmt: FMT.cr },
    { head: "Debt share", fmt: FMT.pct }, { head: "Loan tenor (years)", fmt: FMT.int }, { head: "Interest rate", fmt: FMT.pct2 },
    { head: "Financing the agent changed", width: 40, wrap: true }, { head: "Stretch (0 Base, 100 most favourable)", fmt: FMT.int }, { head: "Stretch in words", width: 22 },
  ]);
  for (const p of plans) {
    addPlan([
      bandLabel(p.band), p.rider.site.name, p.rider.scenario.name, p.rank,
      num(p.quote), round(num(p.required), 3), BINDING[p.binding] || p.binding || "–",
      round(num(p.solarMw), 2), round(num(p.windMw), 2), round(num(p.bessMw), 2), round(num(p.bessMwh), 2), round(num(p.highsTariff), 3),
      round(num(p.equityIrr), 6), round(num(p.projectIrr), 6), round(num(p.minDscr), 4), round(num(p.avgDscr), 4),
      round(num(p.capexCr), 2), round(num(p.debtCr), 2), round(num(p.equityCr), 2),
      num(p.fin.debtFraction), num(p.fin.tenorYears), num(p.fin.interestRate),
      p.changed.length ? p.changed.map((c) => `${c.label}: ${c.key === "tenorYears" ? `${c.from} → ${c.to} years` : `${(c.from * 100).toFixed(2)}% → ${(c.to * 100).toFixed(2)}%`}`).join("; ") + "; re-sized by HiGHS on it" : "None",
      num(p.stretch?.index), p.stretch ? stretchWords(p.stretch) : "–",
    ], p.best ? { fill: BEST_FILL } : {});
  }
  if (!plans.length) pl.getCell(2, 1).value = "No rider reached any band.";

  // ---- Misses
  const ms = wb.addWorksheet("Misses", { views: [{ state: "frozen", ySplit: 1 }] });
  const addMiss = table(ms, 1, [
    { head: "Tariff band", width: 14 }, { head: "Site", width: 30, wrap: true }, { head: "Scenario", width: 14 },
    { head: "Least tariff it needs (₹/kWh)", width: 18, fmt: FMT.tariff3 }, { head: "Why it is out", width: 70, wrap: true },
  ]);
  for (const m of misses) addMiss([bandLabel(m.band), m.rider.site.name, m.rider.scenario.name, round(num(m.closest), 3), m.why]);
  if (!misses.length) ms.getCell(2, 1).value = "Every rider reached every band.";

  // ---- Assumptions
  const as = wb.addWorksheet("Assumptions", { views: [{ state: "frozen", ySplit: 1, xSplit: 2 }] });
  const fieldCols = SCENARIO_FIELDS.map((f) => ({ head: `${f.label} (${f.unit === "points" ? "CUF points" : f.unit})`, input: true, fmt: f.pct ? (f.key === "windCufUplift" ? FMT.cuf : f.key === "debtFraction" ? FMT.pct : FMT.pct2) : f.key === "tenorYears" ? FMT.int : FMT.crPer }));
  const addAs = table(as, 1, [
    { head: "Site", width: 28, wrap: true }, { head: "Scenario", width: 14 },
    { head: "Solar profile", width: 34, wrap: true, input: true }, { head: "Solar source", width: 26, input: true }, { head: "Solar CUF", input: true, fmt: FMT.cuf },
    { head: "Wind profile", width: 34, wrap: true, input: true }, { head: "Wind source", width: 26, input: true }, { head: "Wind CUF at the site", input: true, fmt: FMT.cuf },
    { head: "Wind CUF raced (site + uplift)", fmt: FMT.cuf },
    ...fieldCols,
    { head: "Basis of the scenario", width: 60, wrap: true, input: true },
  ]);
  const SOURCE = { library: "Profile library", typical: "Typical shape (not site data)" };
  for (const rider of riders) {
    const { site, scenario } = rider;
    addAs([
      site.name, scenario.name,
      site.solar?.name || "–", SOURCE[site.solar?.source] || site.solar?.source || "–", num(site.solar?.cuf),
      site.wind?.name || "–", SOURCE[site.wind?.source] || site.wind?.source || "–", num(site.wind?.cuf),
      num(site.wind?.cuf) !== null ? round(num(site.wind.cuf) + (scenario.windCufUplift || 0), 6) : null,
      ...SCENARIO_FIELDS.map((f) => num(scenario[f.key] ?? (f.key === "windCufUplift" ? 0 : null))),
      scenario.basis || "Your own scenario",
    ]);
  }
  // printed for a committee pack: landscape, each sheet one page wide, header rows repeated
  for (const ws of wb.worksheets) {
    ws.pageSetup = { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 } };
    ws.headerFooter = { oddFooter: "&L FDRE-X Arena results &C &A &R page &P of &N" };
  }
  res.pageSetup.printTitlesRow = "3:3";
  pl.pageSetup.printTitlesRow = "1:1";
  pl.pageSetup.printTitlesColumn = "A:C";
  pl.pageSetup.fitToWidth = 2; // 25 columns: two pages wide, the band, site and scenario on both
  ms.pageSetup.printTitlesRow = "1:1";
  as.pageSetup.printTitlesRow = "1:1";
  as.pageSetup.printTitlesColumn = "A:B";
  as.pageSetup.fitToWidth = 2;
  return wb;
}

/** The download's file name: no bidder or client name in it. */
export const arenaFileName = (race, now = new Date()) => `fdrex-arena-results-${(race.finishedAt || race.stoppedAt || now.toISOString()).slice(0, 10)}.xlsx`;
