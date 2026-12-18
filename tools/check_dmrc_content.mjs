// Checks for the DMRC ORE/01 content modules (web/src/dmrc/terms.js, pack.js and load.js): ids are
// unique and the keys the screens read are present; and every quote (each bid condition, each date,
// each step of the bid process) stands word for word on the PDF page it cites; each bid format's
// number is printed on its page; and the Annexure F load table has its 18 x 24 cells and the yearly
// totals the notes state.
//
// The page texts come from the PDF in web/public/tenders/dmrc-ore-01/ through PyMuPDF
// (python3 -I -c ...). When python3 or PyMuPDF is missing the quote checks are skipped with a message
// and the structure checks still run. Both sides are whitespace-normalised (a hyphen at a line end
// joins the next line; any run of whitespace is one space).
// Run from the repository root:   node tools/check_dmrc_content.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PACK, docById, pageHref } from "../web/src/dmrc/pack.js";
import { DOCUMENTS, TERMS, TENDER, termById } from "../web/src/dmrc/terms.js";
import { LOAD_MW, MONTHS, PRINT_ERRORS, buildDemand, nightShape, NIGHT_PLANS, LOAD_CASES } from "../web/src/dmrc/load.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "web", "public");
const norm = (s) => String(s).replace(/-[ \t]*\n\s*/g, "-").split(/\s+/).filter(Boolean).join(" ");

const files = Object.fromEntries(PACK.documents.filter((d) => d.file).map((d) => [d.id, path.join(PUBLIC, PACK.folder, d.file)]));
for (const [id, file] of Object.entries(files)) assert.ok(existsSync(file), `${id}: ${file} is in the repository`);
const DUMP = [
  "import json, sys",
  "try:",
  "    import pymupdf",
  "except ImportError:",
  "    import fitz as pymupdf",
  "print(json.dumps({k: [p.get_text('text') for p in pymupdf.open(v)] for k, v in json.loads(sys.argv[1]).items()}))",
].join("\n");
let pages = null;
let skipped = "";
try {
  pages = JSON.parse(execFileSync("python3", ["-I", "-c", DUMP, JSON.stringify(files)], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }));
} catch (err) {
  const why = err.code === "ENOENT" ? "python3 is not installed" : /No module named/.test(String(err.stderr)) ? "PyMuPDF is not installed (pip install pymupdf)" : String(err.stderr || err.message).trim().split("\n").pop();
  skipped = `Quote checks skipped: ${why}`;
}
const normPages = pages && Object.fromEntries(Object.entries(pages).map(([k, v]) => [k, v.map(norm)]));

let quotes = 0;
const failures = [];
function checkQuote(q, where) {
  assert.ok(q && typeof q.quote === "string" && q.quote.trim().length > 0, `${where}: a quote`);
  const doc = docById[q.doc];
  assert.ok(doc?.file, `${where}: document "${q.doc}" is provided`);
  assert.ok(Number.isInteger(q.page) && q.page >= 1 && q.page <= doc.pages, `${where}: page ${q.page} is within the ${doc.title}`);
  assert.equal(q.quote, q.quote.trim(), `${where}: no space around the quote`);
  if (!normPages) return;
  if (!normPages[q.doc][q.page - 1].includes(norm(q.quote))) failures.push(`${where}: "${q.quote.slice(0, 90)}" is not on PDF page ${q.page}`);
  quotes += 1;
}

// ---- the documents
assert.equal(DOCUMENTS.length, 1);
assert.equal(docById.rfs.pages, 224);
if (pages) assert.equal(pages.rfs.length, 224, "the RfS has 224 pages");
if (normPages) for (const n of [22, 120, 198]) assert.ok(normPages.rfs[n - 1].includes(`P a g e | ${n}`), `PDF page ${n} prints its own number`);
assert.equal(pageHref({ doc: "rfs", page: 22 }), "/tenders/dmrc-ore-01/RfS.pdf#page=22");
assert.equal(pageHref({ doc: "ppa", page: 1 }), null);

// ---- the conditions
assert.equal(new Set(TERMS.map((t) => t.id)).size, TERMS.length, "term ids are unique");
for (const t of TERMS) {
  for (const k of ["id", "group", "label", "display", "clause", "quote"]) assert.ok(typeof t[k] === "string" && t[k].length > 0, `${t.id}: ${k}`);
  checkQuote(t, `term ${t.id}`);
  if (t.status === "conflict") assert.ok(t.flag, `${t.id}: a conflict says what differs`);
}
assert.ok(TERMS.length >= 100, `${TERMS.length} conditions`);
for (const id of ["aeo", "ageo", "agg", "bessDaily", "shortfallRate", "excess", "scsd", "emd", "pbg", "cbgAmount", "netWorth", "term", "tariffCut", "connectivity150"]) assert.ok(termById[id], `term ${id}`);

// the model's numbers are the quotes' numbers
const has = (id, text) => assert.ok(termById[id].quote.includes(text), `${id} states ${text}`);
has("aeo", `${TENDER.aeoMu} MUs`); has("aeo", `${TENDER.aeoSolarMu} MUs during Solar Hours`);
has("ageo", `${TENDER.ageoMu} MUs`); has("ageo", `${TENDER.ageoSolarMu} MUs during Solar Hours`);
has("agg", `${TENDER.aggMu} MUs`); has("agg", `${TENDER.aggSolarMu} MUs during Solar Hours`);
has("bessDaily", `${TENDER.bessMwhPerDay} MWh`); has("bessDaily", "150 MW x 4 hours + 85 MW x 1 hour");
assert.equal(150 * 4 + 85, TENDER.bessMwhPerDay);
has("shortfallRate", "1.5 times"); has("excess", "60 %"); has("scsd", "15 months"); has("term", "25 years");
has("emd", "23.9 Crores"); has("pbg", "59.73 Crores"); has("netWorth", "240 Crores"); has("turnover", "137.33 Crores");
has("pbdit", "27.47 Crores"); has("lineOfCredit", "34.33 Crores"); has("tariffCut", "0.85"); has("connectivity150", "150 MW");
has("delayPenalty", "1.25"); has("delayBeyond", "1.50"); has("milestonePenalty", "3,00,000");

// ---- the pack
assert.equal(new Set(PACK.schedule.map((s) => s.id)).size, PACK.schedule.length);
for (const s of PACK.schedule) { assert.ok(s.label && s.note, `date ${s.id}`); checkQuote(s.source, `date ${s.id}`); }
for (const [i, p] of PACK.bidProcess.entries()) { assert.ok(p.step && p.detail && p.sources.length, `process ${i}`); p.sources.forEach((q) => checkQuote(q, `process "${p.step}"`)); }
assert.equal(PACK.formats.length, 25);
if (normPages) for (const f of PACK.formats) assert.ok(normPages.rfs[f.page - 1].includes(`Format ${f.no}`), `Format ${f.no} is on page ${f.page}`);
assert.ok(PACK.queries.length >= 8);
if (normPages) {
  assert.ok(normPages.rfs[197].includes("Provided as a separate document."), "Section 10 is a separate document");
  assert.ok(normPages.rfs[117].includes("Provided in separate excel sheet."), "Section 8 is a separate sheet");
}

// ---- Annexure F
assert.equal(LOAD_MW.length, 18, "18 hours, 06:00 to 24:00");
assert.equal(MONTHS.length, 12);
for (const [i, row] of LOAD_MW.entries()) {
  assert.equal(row.length, 24, `hour ${6 + i}: 12 months x weekday, weekend`);
  for (const [a, b] of row) assert.ok(Number.isFinite(a) && Number.isFinite(b) && a > 0 && b <= 150, `hour ${6 + i}: ${a}-${b}`);
}
const reversed = LOAD_MW.flatMap((row, i) => row.map(([a, b], j) => (a > b ? `${6 + i}|${MONTHS[Math.floor(j / 2)]}|${j % 2 ? "Weekend" : "Weekdays"}|${a}-${b}` : null))).filter(Boolean);
assert.deepEqual(reversed, PRINT_ERRORS.map((e) => `${e.hour}|${e.month}|${e.day}|${e.printed}`), "the one cell printed the wrong way round");
// up to 17:00 no load is above 100 MW; from 17:00 the upper figure reaches 150 MW
assert.ok(LOAD_MW.slice(0, 11).every((row) => row.every(([, b]) => b <= 100)));
assert.ok(LOAD_MW.slice(11).some((row) => row.some(([, b]) => b === 150)));
if (normPages) assert.ok(normPages.rfs[223].includes("Annexure – F"), "Annexure F is page 224");
for (const c of Object.keys(LOAD_CASES)) for (const p of Object.keys(NIGHT_PLANS)) {
  const d = buildDemand({ loadCase: c, nightPlan: p });
  assert.ok(Math.abs(d.solarMwh - 250000) < 30, `${c}/${p}: 250 MU in the solar hours (${d.solarMwh})`);
  assert.ok(Math.abs(d.nightMwh - 685 * 365) < 30, `${c}/${p}: 685 MWh a day through the battery (${d.nightMwh})`);
  assert.ok(Math.max(...d.demand) <= 150 + 1e-9, `${c}/${p}: never above 150 MW`);
  for (let t = 0; t < 8760; t += 1) if (t % 24 < 6) assert.equal(d.demand[t], 0);
}
const printed = Object.fromEntries(Object.keys(LOAD_CASES).map((c) => [c, Math.round(buildDemand({ loadCase: c }).printedSolarMwh / 1000)]));
assert.deepEqual(printed, { low: 259, mid: 294, high: 328 }, "the yearly totals of the annexure, 06:00 to 17:00, in MU");
for (const p of Object.keys(NIGHT_PLANS)) for (const m of [0, 5, 11]) for (const sun of [false, true]) {
  const shape = nightShape(p, m, sun);
  assert.ok(Math.abs(shape.reduce((s, v) => s + v, 0) - 685) < 1e-6 && Math.max(...shape) <= 150 + 1e-9, `${p}: 685 MWh an evening, at most 150 MW`);
}

if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
console.log(`ok: ${TERMS.length} conditions, ${PACK.schedule.length} dates, ${PACK.bidProcess.length} steps, ${PACK.formats.length} formats, Annexure F 18 x 24${skipped ? `; ${skipped}` : `; ${quotes} quotes on their pages`}`);
