// The bid financial model workbook (Tender to Bid and Round the clock): cover page, the Live
// model (the whole financial model as Excel formulas, web/lib/liveModel.js), the tender's
// conditions when there is a tender, inputs, plant and capex, and the app's own numbers by year
// (revenue and costs by stream, the full financial model) for reference. The browser computes
// the model (web/src/rtc/engine.js) and sends it; this lays it out.
import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { addLiveModel, liveModelInput } from "./liveModel.js";
import * as cfdBlocks from "./cfdBlockSheets.js";

const FMT = { cr: "#,##0.00", mu: "#,##0", tariff: "0.000", pct: "0.00%", x: "0.00", mw: "#,##0", int: "0", text: "@" };
const INK = "FF111111";
const ACCENT = "FFD4FF3F";

const str = (v, n = 400) => String(v ?? "").slice(0, n);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

function header(row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INK } };
  row.alignment = { vertical: "middle" };
}

function band(row, text) {
  row.getCell(1).value = text;
  row.font = { bold: true, color: { argb: INK } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ACCENT } };
}

function addLogo(wb, ws) {
  const logoPath = path.join(process.cwd(), "public", "brand", "tenderos-logo.png");
  if (!fs.existsSync(logoPath)) return 0;
  const logo = wb.addImage({ buffer: fs.readFileSync(logoPath), extension: "png" });
  ws.addRow([]); ws.addRow([]); ws.addRow([]);
  ws.getRow(1).height = 24; ws.getRow(2).height = 24;
  ws.addImage(logo, { tl: { col: 0, row: 0 }, ext: { width: 196, height: 46 } });
  return 3;
}

/** label / value rows; value may be a number with a format key, or text. A link key names the
 * Live model cell the value comes from: the cell is then a formula on that sheet. */
function pairs(ws, items, links = {}) {
  for (const item of items || []) {
    const [label, value, fmt, note, link] = item;
    const row = ws.addRow([str(label, 120), typeof value === "number" ? value : str(value), str(note, 300)]);
    if (link && links[link]) row.getCell(2).value = { formula: links[link], result: typeof value === "number" ? value : str(value) };
    if (typeof value === "number") row.getCell(2).numFmt = FMT[fmt] || FMT.cr;
    row.getCell(2).alignment = { horizontal: "right" };
  }
}

/**
 * The workbook for a request body; throws a 400-style Error(message) with .status when empty.
 * `blockData` (the CfD bid: cfdBlockSheets.js cfdBlockData) makes the second version: the Live
 * model's energy rows are then formulas on the 15-minute dispatch sheets added at the end.
 */
export async function buildModelWorkbook(body, { preparedBy, product, blockData = null, blockLib = cfdBlocks }) {
  // the 15-minute sheets' builder: the CfD bid's by default; another tender passes its own (web/lib/fdrexBlockSheets.js)
  const { addBlockSheets, blockBackup, opsFromBlocks } = blockLib;
  const rows = Array.isArray(body?.rows) ? body.rows.slice(0, 60) : [];
  if (!rows.length) throw Object.assign(new Error("The financial model has no years."), { status: 400 });
  const years = rows.map((r) => r.year);

  const wb = new ExcelJS.Workbook();
  wb.creator = `TenderOS · ${product}`;
  wb.created = new Date();
  // the formulas are recalculated when the file is opened; each one also carries its value
  wb.calcProperties = { fullCalcOnLoad: true };

  // ---- cover page: what is bid, the key results and the key inputs
  const cover = wb.addWorksheet("Cover", { properties: { tabColor: { argb: ACCENT } } });
  // ---- the live model: every number a formula (second tab)
  let liveInput = liveModelInput(body.live);
  if (blockData && !liveInput) throw Object.assign(new Error("The financial model has no Live model to put the 15-minute dispatch behind."), { status: 400 });
  // the years' energy as the 15-minute sheets hold it (the same bid, to the sheets' rounding)
  if (blockData) liveInput = { ...liveInput, ops: opsFromBlocks(liveInput.ops, blockData) };
  const live = liveInput ? addLiveModel(wb, { ...liveInput, title: str(body.title, 200) }, blockData ? { blocks: blockBackup(blockData) } : {}) : null;
  addLogo(wb, cover);
  cover.addRow([str(body.title, 200) || "Bid financial model"]).font = { bold: true, size: 16 };
  cover.addRow([str(body.subtitle, 300)]).font = { color: { argb: "FF555555" } };
  cover.addRow([`Prepared ${new Date().toISOString().slice(0, 10)} by ${preparedBy} · ${product} (TenderOS)`]).font = { italic: true, color: { argb: "FF777777" } };
  if (live) cover.addRow(["The key results below are linked to the Live model tab: change an input there (blue cells) and they follow."]).font = { italic: true, color: { argb: "FF0000FF" } };
  if (blockData) cover.addRow([`With the 15-minute dispatch: the Live model's contracted, supplied and sold energy are the sums of the sheets "15-min …" at the end (${blockData.days.length.toLocaleString("en-IN")} days × 96 blocks).`]).font = { italic: true, color: { argb: "FF555555" } };
  cover.addRow([]);
  band(cover.addRow([]), "Key results");
  pairs(cover, body.cover?.outputs, live?.cells);
  cover.addRow([]);
  band(cover.addRow([]), "Plant");
  pairs(cover, body.cover?.plant);
  cover.addRow([]);
  band(cover.addRow([]), "Key inputs");
  pairs(cover, body.cover?.inputs);
  cover.addRow([]);
  band(cover.addRow([]), "Tender");
  pairs(cover, body.cover?.tender);
  cover.addRow([]);
  for (const note of body.cover?.notes || []) cover.addRow([str(note, 400)]).font = { italic: true, color: { argb: "FF555555" } };
  cover.getColumn(1).width = 42;
  cover.getColumn(2).width = 22;
  cover.getColumn(3).width = 70;

  // ---- tender conditions against the plant and the bid (Tender to Bid only)
  const cond = (body.conditions || []).length ? wb.addWorksheet("Tender conditions") : null;
  if (cond) {
    header(cond.addRow(["Condition", "Tender says", "Page", "Quote", "Plant and bid", "Status"]));
    for (const c of body.conditions || []) {
      const row = cond.addRow([str(c.condition, 120), str(c.tender), num(c.page), str(c.quote, 600), str(c.result), str(c.status, 20)]);
      const color = c.status === "Met" ? "FF1E7B34" : c.status === "Not met" ? "FFB3261E" : "FF666666";
      row.getCell(6).font = { bold: true, color: { argb: color } };
      row.alignment = { vertical: "top", wrapText: true };
    }
    [30, 40, 7, 60, 44, 12].forEach((w, i) => { cond.getColumn(i + 1).width = w; });
    cond.views = [{ state: "frozen", ySplit: 1 }];
  }

  // ---- the Bid review: why the bid is not optimal (CfD bid), one finding a row
  if (Array.isArray(body.review) && body.review.length) {
    const rv = wb.addWorksheet("Bid review");
    header(rv.addRow(["Severity", "Finding", "Detail", "Where to fix"]));
    const WORD = { block: "Blocks the bid", warn: "Carries cost", note: "To note" };
    const COLOR = { block: "FFB3261E", warn: "FF9A6700", note: "FF666666" };
    for (const f of body.review.slice(0, 60)) {
      const row = rv.addRow([WORD[f.severity] || str(f.severity, 20), str(f.title, 200), str(f.detail, 1200), str(f.step, 40)]);
      row.getCell(1).font = { bold: true, color: { argb: COLOR[f.severity] || "FF666666" } };
      row.alignment = { vertical: "top", wrapText: true };
    }
    [16, 60, 110, 16].forEach((w, k) => { rv.getColumn(k + 1).width = w; });
    rv.views = [{ state: "frozen", ySplit: 1 }];
  }

  // ---- every input, with where it came from (the live model's own Inputs sheet holds the ones it reads)
  const inp = wb.addWorksheet("Inputs (list)");
  header(inp.addRow(["Group", "Input", "Value", "Unit", "Source"]));
  for (const i of body.inputs || []) {
    const row = inp.addRow([str(i.group, 60), str(i.input, 120), typeof i.value === "number" ? i.value : str(i.value), str(i.unit, 40), str(i.source, 120)]);
    if (typeof i.value === "number") row.getCell(3).numFmt = i.unit === "%" ? FMT.pct : "#,##0.####";
    if (/benchmark/i.test(i.source || "")) row.getCell(5).font = { color: { argb: "FFB26A00" } };
  }
  [18, 40, 16, 16, 46].forEach((w, i) => { inp.getColumn(i + 1).width = w; });
  inp.views = [{ state: "frozen", ySplit: 1 }];

  // ---- plant and capex
  const plant = wb.addWorksheet("Plant and capex");
  header(plant.addRow(["Item", "Value", "Note"]));
  pairs(plant, body.plant);
  plant.addRow([]);
  header(plant.addRow(["Capex", "₹ crore", "Note"]));
  pairs(plant, body.capex);
  plant.getColumn(1).width = 40; plant.getColumn(2).width = 18; plant.getColumn(3).width = 50;

  // ---- year-by-year sheets: revenue and costs by stream, and the full model
  const yearSheet = (name, sections, withTotal) => {
    const ws = wb.addWorksheet(name);
    header(ws.addRow(["₹ crore unless stated", "Unit", ...(withTotal ? ["Total"] : []), ...years.map((y) => `Year ${y}`)]));
    for (const section of sections || []) {
      band(ws.addRow([]), str(section.title, 80));
      for (const [label, key, fmt, unit, total] of section.lines || []) {
        const values = rows.map((r) => num(r[key]));
        if (values.every((v) => v === null)) continue;
        const sum = values.reduce((a, v) => a + (v || 0), 0);
        const row = ws.addRow([str(label, 120), str(unit || (fmt === "cr" ? "₹ cr" : ""), 20), ...(withTotal ? [total === false ? null : sum] : []), ...values]);
        row.eachCell((cell, col) => { if (col > 2) cell.numFmt = FMT[fmt] || FMT.cr; });
        if (/^(Total|EBITDA|Profit after tax|CFADS|Free cash to equity)/.test(label)) row.font = { bold: true };
      }
    }
    ws.getColumn(1).width = 38;
    ws.getColumn(2).width = 9;
    for (let c = 3; c <= years.length + (withTotal ? 3 : 2); c += 1) ws.getColumn(c).width = 12;
    ws.views = [{ state: "frozen", xSplit: withTotal ? 3 : 2, ySplit: 1 }];
    return ws;
  };
  // the app's own numbers, as computed in TenderOS when the workbook was made (values, not formulas)
  yearSheet("Revenue and costs (values)", body.streams, true);
  const model = yearSheet("Financial model (values)", body.statements, true);

  // equity and project cash flows with year 0 (the capex), as used for the IRRs
  model.addRow([]);
  band(model.addRow([]), "Returns (year 0 is the investment)");
  header(model.addRow(["Cash flow", "Unit", "Year 0", ...years.map((y) => `Year ${y}`)]));
  for (const [label, flows] of [["Equity cash flow", body.flows?.equity], ["Project cash flow", body.flows?.project]]) {
    if (!Array.isArray(flows)) continue;
    const row = model.addRow([label, "₹ cr", ...flows.slice(0, years.length + 1).map(num)]);
    row.eachCell((cell, col) => { if (col > 2) cell.numFmt = FMT.cr; });
  }
  pairs(model, (body.cover?.outputs || []).filter(([label]) => /IRR|DSCR|NPV|payback/i.test(label)));

  // ---- the 15-minute dispatch the model's energy is from (SECI Peak Solar): each PPA year, beside the hourly sizing
  if (body.dispatch15 && Array.isArray(body.dispatch15.years) && body.dispatch15.years.length) {
    const d = body.dispatch15;
    const ys = d.years.slice(0, 60);
    const hourly = new Map((Array.isArray(d.hourly) ? d.hourly : []).map((h) => [num(h.year), h]));
    const ws = wb.addWorksheet("15-minute dispatch", { properties: { tabColor: { argb: ACCENT } } });
    ws.addRow(["The 15-minute dispatch behind the model's energy"]).font = { bold: true, size: 14 };
    ws.addRow([`The sized plant dispatched in 15-minute time blocks (96 a day, 35,040 a year) for every PPA year, on the tender's rules${d.market ? `, with sales and purchases at IEX ${str(d.market, 20)} 15-minute prices` : ""}. The Live model's contracted, supplied, sold and bought energy and the penalised shortfall are these figures. The last columns are the hourly sizing's, for comparison.`]).font = { italic: true, color: { argb: "FF555555" } };
    ws.addRow([]);
    const COLS = [
      ["Year", (y) => num(y.year), "int"],
      ["Contracted (MU)", (y) => num(y.demandMu), "mu"],
      ["Supplied (MU)", (y) => num(y.deliveredMu), "mu"],
      ["Supplied ÷ contracted", (y) => (num(y.demandMu) > 0 ? num(y.deliveredMu) / num(y.demandMu) : null), "pct"],
      ["Worst month ÷ its requirement", (y) => num(y.worstMonth), "pct"],
      ["Penalised shortfall (MU)", (y) => num(y.penalisedMu), "mu"],
      ["Sold in the market (MU)", (y) => num(y.soldMu), "mu"],
      ["Market sale revenue (₹ cr)", (y) => num(y.soldRevenueCr), "cr"],
      ["Average sale price (₹/kWh)", (y) => (num(y.soldMu) > 0 && num(y.soldRevenueCr) !== null ? (num(y.soldRevenueCr) * 10) / num(y.soldMu) : null), "tariff"],
      ["Power bought (MU)", (y) => num(y.boughtMu), "mu"],
      ["Power bought (₹ cr)", (y) => num(y.boughtCostCr), "cr"],
      ["Solar generated (MU, at the bus)", (y) => num(y.solarMu), "mu"],
      ["Curtailed (MU)", (y) => num(y.curtailedMu), "mu"],
      ["Battery charged (MU)", (y) => num(y.chargedMu), "mu"],
      ["Battery discharged (MU)", (y) => num(y.dischargedMu), "mu"],
      ["Hourly sizing: supplied (MU)", (y) => num(hourly.get(num(y.year))?.deliveredMu), "mu"],
      ["Hourly sizing: sold (MU)", (y) => num(hourly.get(num(y.year))?.soldMu), "mu"],
      ["Hourly sizing: sale revenue (₹ cr)", (y) => num(hourly.get(num(y.year))?.soldRevenueCr), "cr"],
      ["Hourly sizing: penalised shortfall (MU)", (y) => num(hourly.get(num(y.year))?.penalisedMu), "mu"],
    ];
    header(ws.addRow(COLS.map(([label]) => label)));
    const first = ws.rowCount + 1;
    for (const y of ys) {
      const row = ws.addRow(COLS.map(([, get]) => get(y)));
      row.eachCell((cell, col) => { cell.numFmt = FMT[COLS[col - 1][2]] || FMT.cr; });
    }
    const last = ws.rowCount;
    // the totals as formulas on the years above (ratios and prices worked from the totals)
    const L = (c) => ws.getColumn(c).letter;
    const sumOf = (c) => ({ formula: `SUM(${L(c)}${first}:${L(c)}${last})`, result: ys.reduce((a, y) => a + (COLS[c - 1][1](y) || 0), 0) });
    const total = ws.addRow(COLS.map(([, , fmt], k) => (k === 0 ? "Total" : fmt === "mu" || fmt === "cr" ? sumOf(k + 1) : null)));
    const tr = total.number;
    const sums = (c) => ys.reduce((a, y) => a + (COLS[c - 1][1](y) || 0), 0);
    total.getCell(4).value = { formula: `IF(${L(2)}${tr}>0,${L(3)}${tr}/${L(2)}${tr},"")`, result: sums(2) > 0 ? sums(3) / sums(2) : "" };
    total.getCell(9).value = { formula: `IF(${L(7)}${tr}>0,${L(8)}${tr}*10/${L(7)}${tr},"")`, result: sums(7) > 0 ? (sums(8) * 10) / sums(7) : "" };
    total.font = { bold: true };
    total.eachCell((cell, col) => { if (col > 1) cell.numFmt = FMT[COLS[col - 1][2]] || FMT.cr; });
    ws.getColumn(1).width = 8;
    for (let c = 2; c <= COLS.length; c += 1) ws.getColumn(c).width = 17;
    ws.getRow(4).alignment = { wrapText: true, vertical: "top" };
    ws.views = [{ state: "frozen", xSplit: 1, ySplit: 4 }];
  }

  // ---- the What-if track (the CfD tab): the moves to the quote, their chances, the frozen levers
  if (body.whatIf && typeof body.whatIf === "object") {
    const w = body.whatIf;
    const ws = wb.addWorksheet("What-if track", { properties: { tabColor: { argb: ACCENT } } });
    ws.addRow([str(w.title, 200) || "The track to the price you want to quote"]).font = { bold: true, size: 14 };
    ws.addRow([str(w.verdict, 600)]).font = { italic: true };
    ws.addRow([]);
    band(ws.addRow([]), "Summary");
    pairs(ws, [
      ["The model needs (₹/kWh)", num(w.base), "tariff", "the strike price for the target equity IRR on the bid as it stands"],
      ["You want to quote (₹/kWh)", num(w.target), "tariff", ""],
      ["The track ends at (₹/kWh)", num(w.final), "tariff", w.reached ? "with the moves below applied" : "every lever at the end of its chance"],
      ["Chance it all comes off", num(w.chance), "pct", "the moves' chances multiplied, as if independent"],
    ]);
    ws.addRow([]);
    band(ws.addRow([]), "The moves, surest first");
    header(ws.addRow(["#", "Lever", "From", "To", "Unit", "Chance", "Price after (₹/kWh)", "Chance so far", "Who decides", "Why it works", "Frozen with evidence"]));
    (w.steps || []).slice(0, 200).forEach((s, k) => {
      const row = ws.addRow([k + 1, str(s.label, 80), num(s.from), num(s.to), str(s.unit, 40), num(s.p), num(s.price), num(s.cum), str(s.who, 120), str(s.why, 400), str(s.frozen, 120)]);
      row.getCell(6).numFmt = "0%";
      row.getCell(8).numFmt = "0.0%";
      row.getCell(7).numFmt = "0.000";
      row.alignment = { vertical: "top", wrapText: true };
    });
    ws.addRow([]);
    band(ws.addRow([]), "Frozen levers (kept as they are in every track)");
    header(ws.addRow(["Lever", "Value", "Unit", "Price impact (₹/kWh, fall)", "Frozen on", "By", "Evidence", "Note"]));
    for (const f of (w.frozen || []).slice(0, 200)) { const r = ws.addRow([str(f.label, 80), num(f.value), str(f.unit, 40), num(f.impact), str(f.at, 30), str(f.by, 80), str(f.evidence, 200), str(f.note, 400)]); r.getCell(4).numFmt = "0.000"; }
    [5, 34, 12, 12, 22, 10, 18, 13, 30, 70, 30].forEach((wd, i) => { ws.getColumn(i + 1).width = wd; });
    ws.views = [{ state: "frozen", ySplit: 0 }];
  }

  // ---- the 15-minute dispatch behind the Live model's energy (the CfD bid's second version)
  if (blockData) addBlockSheets(wb, blockData, { contractRef: live.addr.contract });

  const buffer = await wb.xlsx.writeBuffer();
  const file = `${str(body.fileName, 80).replace(/[^\w.-]+/g, "_") || "bid_financial_model"}${blockData ? "_15min" : ""}.xlsx`;
  return { buffer, file };
}

/** The download response for a built workbook. */
export function workbookResponse({ buffer, file }) {
  return new Response(buffer, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${file}"`,
    },
  });
}
