// Checks for the DMRC ORE/01 bid forms (web/src/dmrc/formatsData.js, formats.js, forms.js,
// letters/*):
//   - the data: every format of Section 9 is here (9.13 is "Not used"), each with its heading, its
//     blanks and their contexts, its enclosures and notes, each found on the PDF page it cites
//     (letters and digits compared, so the dotted and dashed blanks of the print do not matter);
//   - the templates: one letter per format, every {{key}} a blank of its format and every blank
//     placed, each alternative naming an option;
//   - the wording: each stretch of a letter between two blanks stands on the format's PDF pages;
//   - a filled bid leaves no blank, token or "undefined" in any letter, for a single company and a
//     consortium and for each way of paying the tender security;
//   - which formats a bid needs for each choice, where each blank's value comes from, and the
//     checks of a good bid and a bad one against the tender.
// The page texts come from the PDF through PyMuPDF (python3 -I -c ...); without it the page checks
// are skipped with a message and the rest still runs.
// Run from the repository root:   node tools/check_dmrc_forms.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APPLIES, EMD_ROUTES, FORMATS, FORMAT_PAGES, RFS_FILE } from "../web/src/dmrc/formatsData.js";
import { NOT_APPLICABLE, applies, blankValue, fieldApplies, formatGroups, formatName, formatPrint, formatStatus, formatsSummary, modelValues } from "../web/src/dmrc/formats.js";
import { EMD_EXTRA_DAYS, EMD_VALID_PRINTED, EXPERIENCE, FORM_FIELDS, INSTRUMENTS, bidChecks, bidOf, formIssues, formsView, termProv, visibleFields } from "../web/src/dmrc/forms.js";
import { NA_IN_LETTER, TEMPLATES, letterHtml, letterOf, lettersForBid, parseTemplate } from "../web/src/dmrc/letters/index.js";
import { FILE_PREFIX, LETTERS_ROUTE } from "../web/src/dmrc/letters/export.js";
import { inlineOf, tokensOf } from "../web/src/seci/letters/index.js";
import { letterPayload } from "../web/src/seci/letters/export.js";
import { PACK } from "../web/src/dmrc/pack.js";
import { RFS, TENDER, termById } from "../web/src/dmrc/terms.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const byId = (id) => FORMATS.find((f) => f.id === id);
const field = (id, key) => byId(id).fields.find((x) => x.key === key);
const shared = new Set(FORM_FIELDS.map((x) => x.key));
/** The options a choice blank shows: the particular's labels when it maps to one, else its own. */
const optionsOf = (x) => (x.maps && shared.has(x.maps) ? FORM_FIELDS.find((y) => y.key === x.maps).options.map(([, l]) => l) : x.options);
const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "");

// ---- the page texts of the RfS, when PyMuPDF is at hand
const DUMP = ["import json, sys", "try:", "    import pymupdf", "except ImportError:", "    import fitz as pymupdf",
  "print(json.dumps([p.get_text('text') for p in pymupdf.open(sys.argv[1])]))"].join("\n");
let rfsPages = null;
let skipped = "";
try {
  rfsPages = JSON.parse(execFileSync("python3", ["-I", "-c", DUMP, path.join(ROOT, "web", "public", RFS_FILE)], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }));
} catch (err) {
  skipped = `Page checks skipped: ${err.code === "ENOENT" ? "python3 is not installed" : /No module named/.test(String(err.stderr)) ? "PyMuPDF is not installed (pip install pymupdf)" : String(err.stderr || err.message).trim().split("\n").pop()}`;
}
// a page without its running header ("... RFS No: DMRC/../.. P a g e | 120"), so text runs on over a page break
const body = (p) => rfsPages[p - 1].replace(/^[\s\S]*?P a g e \| \d+/, "");

// ---- the data: formats, blanks, enclosures and notes
assert.equal(RFS_FILE, `${PACK.folder}RfS.pdf`, "the formats cite the pack's RfS");
assert.equal(FORMATS.length, 24, "Formats 9.1 to 9.20 (9.2A, 9.2B, 9.3A, 9.3B, 9.8A; 9.13 is not used)");
assert.equal(new Set(FORMATS.map((f) => f.id)).size, FORMATS.length, "unique format ids");
assert.deepEqual(FORMATS.map((f) => f.id), PACK.formats.filter((f) => f.pack).map((f) => f.no), "the formats of the pack's list, in its order");
let blanks = 0;
let own = 0;
let extras = 0;
let quotes = 0;
const notFound = [];
function checkQuote(c, where, pages) {
  assert.ok(c && c.doc === "rfs" && typeof c.quote === "string" && c.quote.trim() === c.quote && c.quote.length > 0, `${where}: a quote of the RfS`);
  assert.ok(Number.isInteger(c.page) && c.page >= 1 && c.page <= 224, `${where}: a page of the RfS`);
  if (pages) assert.ok(c.page >= pages[0] && c.page <= pages[1], `${where}: p. ${c.page} is on the format's pages ${pages.join("-")}`);
  if (!rfsPages) return;
  if (!squash(rfsPages[c.page - 1]).includes(squash(c.quote))) notFound.push(`${where}: "${c.quote.slice(0, 90)}" is not on PDF page ${c.page}`);
  quotes += 1;
}
for (const f of FORMATS) {
  for (const k of ["id", "title", "pages", "applies", "submittedBy", "paper", "envelope", "when", "purpose", "heading", "fields"]) assert.ok(f[k], `${f.id}.${k}`);
  assert.ok(APPLIES.includes(f.applies), `${f.id}: applies "${f.applies}"`);
  assert.ok(["technical", "financial", "after the LoA"].includes(f.envelope), `${f.id}: package "${f.envelope}"`);
  assert.ok(f.pages[0] >= FORMAT_PAGES[0] && f.pages[1] <= FORMAT_PAGES[1] && f.pages[0] <= f.pages[1], `${f.id}: pages within Section 9`);
  assert.equal(PACK.formats.find((x) => x.no === f.id).page, f.pages[0], `${f.id}: starts on the page the pack's list gives`);
  assert.equal(f.heading.page, f.pages[0], `${f.id}: the heading is on the first page`);
  assert.ok(f.heading.quote.startsWith(`Format ${f.id} `), `${f.id}: the heading names the format`);
  checkQuote(f.heading, `${f.id} heading`, f.pages);
  assert.ok(f.purpose.length > 30, `${f.id}: a line on what the format is for`);
  assert.equal(new Set(f.fields.map((x) => x.key)).size, f.fields.length, `${f.id}: unique blank keys`);
  for (const x of f.fields) {
    for (const k of ["key", "label", "kind", "context"]) assert.ok(x[k], `${f.id}.${x.key}.${k}`);
    assert.ok(["text", "textarea", "number", "date", "choice", "table"].includes(x.kind), `${f.id}.${x.key}: kind "${x.kind}"`);
    assert.ok(x.maps === null || typeof x.maps === "string", `${f.id}.${x.key}: maps`);
    assert.ok(x.when === undefined || ["consortium", "company", "emd-bg", "affiliate"].includes(x.when), `${f.id}.${x.key}: when "${x.when}"`);
    if (x.kind === "choice") assert.ok(Array.isArray(optionsOf(x)) && optionsOf(x).length >= 2, `${f.id}.${x.key}: a choice has options`);
    checkQuote(x.context, `${f.id}.${x.key}`, f.pages);
    blanks += 1;
    if (x.maps === null) own += 1;
  }
  for (const a of f.attachments || []) { assert.ok(a.label, `${f.id}: an enclosure has a label`); checkQuote(a.context, `${f.id} enclosure "${a.label.slice(0, 40)}"`, f.pages); extras += 1; }
  // a note may cite the clause behind the format (the Contract Bank Guarantee's amount, RfS 19.2)
  for (const n of f.notes || []) { assert.ok(n.label, `${f.id}: a note has a label`); checkQuote(n.context, `${f.id} note "${n.label}"`, null); extras += 1; }
}
assert.deepEqual(notFound, [], `not on the page cited:\n${notFound.join("\n")}`);
if (rfsPages) {
  assert.equal(rfsPages.length, 224, "the RfS PDF of the pack");
  // no format of Section 9 is left out: every page headed "Format 9.x" starts a format here, but 9.13
  for (let p = FORMAT_PAGES[0]; p <= FORMAT_PAGES[1]; p += 1) {
    const m = body(p).trim().match(/^Format\s+(9\.\d+[AB]?)\b/);
    if (!m) continue;
    if (m[1] === "9.13") { assert.match(body(p), /NOT USED/, "Format 9.13 is printed NOT USED"); continue; }
    assert.equal(byId(m[1])?.pages[0], p, `PDF page ${p}: Format ${m[1]} is among the formats`);
  }
  assert.match(body(127), /Appendix-II to Covering Letter\s+NOT USED/, "Appendix-II of the Covering Letter is not used");
}
// what goes where
assert.deepEqual(FORMATS.filter((f) => f.envelope === "financial").map((f) => f.id), ["9.18"], "the financial package holds Format 9.18");
assert.deepEqual(FORMATS.filter((f) => f.envelope === "after the LoA").map((f) => f.id), ["9.19"], "Format 9.19 comes after the award");
assert.deepEqual(field("9.1", "emdRoute").options, EMD_ROUTES, "9.1: the three ways the tender security is paid");
assert.deepEqual(optionsOf(field("9.6", "liquidityRoute")), FORM_FIELDS.find((x) => x.key === "liquidityRoute").options.map(([, l]) => l), "9.6: the three liquidity routes");
assert.equal(LETTERS_ROUTE, "/api/dmrc/letters");
assert.equal(FILE_PREFIX, "DMRC_ORE_01");
assert.equal(formatName("9.2A"), "Format 9.2A");

// ---- templates: one per format; every token a blank, every blank placed, every alternative an option
assert.deepEqual(Object.keys(TEMPLATES).sort(), FORMATS.map((f) => f.id).sort(), "a letter for every format, and no other");
let tokens = 0;
for (const f of FORMATS) {
  const t = TEMPLATES[f.id];
  const keys = new Set(f.fields.map((x) => x.key));
  const blocks = parseTemplate(t.text);
  assert.ok(blocks.length >= 3 && blocks[0].type === "heading" && blocks[0].text === `Format ${f.id}`, `${f.id}: parses to blocks headed by the format name`);
  const used = new Set();
  for (const b of blocks) {
    const texts = b.type === "table" ? b.rows.flat() : [b.text];
    for (const text of texts) for (const k of tokensOf(text)) {
      assert.ok(keys.has(k), `${f.id}: {{${k}}} is a blank of the format`);
      used.add(k);
      tokens += 1;
    }
    for (const alt of [...(b.cond ? [{ key: b.cond.key, option: b.cond.value }] : []), ...texts.flatMap((text) => inlineOf(text))]) {
      const x = f.fields.find((y) => y.key === alt.key);
      assert.ok(x && x.kind === "choice", `${f.id}: the alternative on ${alt.key} is a choice blank`);
      assert.ok(optionsOf(x).includes(alt.option), `${f.id}: ${alt.key}=${alt.option} names an option (${optionsOf(x).join(" | ")})`);
      used.add(alt.key);
    }
  }
  const omit = new Set(t.omit || []);
  for (const k of omit) assert.ok(keys.has(k), `${f.id}: omit ${k} is a field`);
  for (const x of f.fields) assert.ok(used.has(x.key) || omit.has(x.key) || x.kind === "choice", `${f.id}: blank ${x.key} has a place in the letter`);
}

// ---- the letters' wording is the RfS's: each stretch between blanks stands on the format's pages
let stretches = 0;
const notRfs = [];
if (rfsPages) {
  for (const f of FORMATS) {
    const pages = [];
    for (let p = f.pages[0]; p <= f.pages[1]; p += 1) pages.push(p);
    const hay = squash(pages.map(body).join(" "));
    for (const b of parseTemplate(TEMPLATES[f.id].text)) {
      for (const text of b.type === "table" ? b.rows.flat() : [b.text]) {
        // the wording without the template's own marks: the inline alternatives keep their text, the blanks cut it
        const plain = text.replace(/\[\[[A-Za-z0-9_]+=[^|\]]+\|([^\]]*)\]\]/g, "$1");
        for (const part of plain.split(/\{\{[A-Za-z0-9_:]+\}\}/)) {
          // the unit after an amount the bid holds in ₹ crore, where the format leaves the unit open (Format 9.6)
          const stretch = part.replace(/^ Crore\b/, "");
          if (squash(stretch).length < 24) continue; // too short to tell: "Date:", "MW", "Dated the"
          const found = hay.includes(squash(stretch)) || stretch.split("\n").every((line) => squash(line).length < 24 || hay.includes(squash(line)));
          if (!found) notRfs.push(`${f.id} (PDF pp. ${f.pages.join("-")}): "${stretch.trim().slice(0, 200)}"`);
          stretches += 1;
        }
      }
    }
  }
  assert.deepEqual(notRfs, [], `not the RfS's wording:\n${notRfs.join("\n")}`);
}

// ---- a filled bid: no blank, no "undefined", every letter complete
const newState = () => ({ forms: {}, formsReview: {}, letters: {}, signed: {}, quoteTariff: null, lp: null, dmrc: { loaDate: null, split: false, splitShare: 0.5 } });
assert.equal(formsView(newState()).forms !== undefined, true, "the forms read the tab's state as it is");
assert.ok(formIssues(newState()).length >= 15, "a new bid has its particulars still to fill");
assert.equal(bidOf(newState()).solarMw, null);
const state = newState();
state.lp = { sizes: { solarMw: 363.8, windMw: 0, bessMw: 231.0, bessMwh: 923.9 }, tariff: 6.02 };
state.quoteTariff = 6.03;
state.dmrc = { loaDate: "2027-03-15", split: false, splitShare: 0.5 };
state.forms = {
  bidder: "Arkaja Renewables Private Limited", bidderType: "company", legalStatus: "private", address: "12 Energy Park\nPune 411001", contact: "Priya Sharma", email: "bids@arkaja.example", phone: "+91 20 1234 5678",
  signatory: "Priya Sharma, Director", letterDate: "2026-12-08", place: "Pune", bidDeadline: "2026-12-10", emdForm: "bg",
  site: "Ramgarh, Jaisalmer, Rajasthan", substation: "Bhadla-III PS (400 kV)", solarDayMw: 120,
  netWorthCr: 520, liquidityRoute: "turnover", turnoverCr: 300, affiliateUsed: "no",
  experienceRoute: "solar", experienceProject: "50 MWp ground-mounted solar plant, EPC", experienceCapacity: 50, experienceDate: "2023-03-31", experienceRole: "epc", experienceShare: 100,
};
const mv = modelValues(state);
assert.deepEqual([mv.solarMw, mv.solarChargeMw, mv.bessMw, mv.bessMwh], ["364", "244", "231", "924"], "the sized plant, the solar for charging being the rest of it");
assert.equal(mv.emdAmount, "INR 23,90,00,000", "EMD: INR 23.9 crore (RfS 18.1)");
assert.equal(mv.pbgAmount, "INR 59,73,00,000", "PBG: INR 59.73 crore (RfS 19.1)");
assert.equal(mv.cbgAmount, `INR ${(450e6 * 6.03).toLocaleString("en-IN")}`, "CBG: 1 year x AGEO (450 MU) x the tariff (RfS 19.2)");
assert.equal(modelValues({ ...state, quoteTariff: null }).cbgAmount, "", "no CBG amount until a tariff is quoted");
assert.deepEqual([mv.rfsNo, mv.rfsDate, mv.title], [RFS.number, "19.11.2026", RFS.title]);
assert.equal(mv.emdRoute, EMD_ROUTES[0]);
assert.deepEqual(["transfer", "fdr", "draft"].map((k) => modelValues({ ...state, forms: { ...state.forms, emdForm: k } }).emdRoute), [EMD_ROUTES[1], EMD_ROUTES[2], EMD_ROUTES[2]], "an FDR and a draft share the format's third way");
assert.equal(modelValues({ ...state, forms: { ...state.forms, solarDayMw: 500 } }).solarChargeMw, "", "more for daytime power than the sized solar leaves nothing to declare");
assert.equal(blankValue(state, byId("9.1"), field("9.1", "contactAddress")).value, "12 Energy Park, Pune 411001", "an address inside a line is printed on one line");
assert.equal(blankValue(state, byId("9.6"), field("9.6", "netWorthWords")).value, "Rupees Five Hundred Twenty Crore only", "the net worth in words follows the figure");
assert.equal(blankValue(state, byId("9.6"), field("9.6", "pbditCr")).value, NOT_APPLICABLE, "the PBDIT is not asked on the turnover route");
assert.equal(fieldApplies(state, field("9.6", "pbditWords")), false, "nor its words");
assert.equal(blankValue(state, byId("9.3"), field("9.3", "leadMember")).source, "na", "a single company has no lead member");
assert.equal(blankValue(state, byId("9.2B"), field("9.2B", "instrument")).value, "Bank Guarantee");
const fill = (st) => {
  for (const f of FORMATS) {
    for (const x of f.fields) {
      const b = blankValue(st, f, x);
      if (b.source === "own" && !b.value) st.forms[b.key] = x.kind === "date" ? "2026-12-05" : x.kind === "number" ? 10 : x.kind === "choice" ? x.options[0] : x.kind === "table" ? "Row one\nRow two" : `Test ${x.key}`;
    }
  }
  return st;
};
const clone = (st, forms = {}, extra = {}) => fill({ ...st, ...extra, forms: { ...st.forms, ...forms } });
fill(state);
state.forms["9.1.emdValidUpTo"] = "2027-05-24";
state.forms["9.2.validTill"] = "2027-05-24";
assert.deepEqual(formIssues(state), [], "every required particular is in");
// a consortium with an FDR, an affiliate's finances and the PBDIT route; a transfer; a draft on the line-of-credit route
const consortium = clone(state, { bidderType: "consortium", legalStatus: "consortium", leadMember: "Arkaja Renewables Private Limited", emdForm: "fdr", affiliateUsed: "yes", liquidityRoute: "pbdit", pbditCr: 60 });
const transfer = clone(state, { emdForm: "transfer", experienceRoute: "bess", experienceProject: "40 MWh grid-interactive BESS, developer", experienceCapacity: 40 });
const draft = clone(state, { emdForm: "draft", liquidityRoute: "loc", lineOfCreditCr: 40, experienceRoute: "agency" });
assert.deepEqual(formIssues(consortium), []);
assert.deepEqual(formIssues(draft), [], "an MNRE agency is not asked for a project");
for (const f of FORMATS) {
  const st = [state, consortium, transfer, draft].find((x) => applies(x, f) !== "no");
  assert.ok(st, `${f.id}: needed by one of the four test bids`);
  const letter = letterOf(st, f);
  assert.ok(letter, `${f.id}: letter`);
  const html = letterHtml(letter);
  assert.ok(!html.includes("{{") && !html.includes("undefined") && !html.includes("[[") && !html.includes(NOT_APPLICABLE), `${f.id}: no token, "undefined" or screen note left in the letter`);
  assert.deepEqual(letter.missing, [], `${f.id}: nothing missing`);
  assert.ok(!letter.blocks.some((b) => b.choose), `${f.id}: no alternative left to choose`);
  const payload = letterPayload(letter);
  assert.ok(payload.blocks.length >= 2 && payload.blocks.every((b) => b.type === "table" || Array.isArray(b.runs)), `${f.id}: Word payload`);
  // the bidder's letterhead only on the bidder's own letters: not on the bank's, nor on stamp or plain paper
  assert.equal(letter.letterhead, /letterhead/i.test(f.paper), `${f.id}: letterhead`);
  assert.equal(letter.letterhead, ["9.1", "9.4", "9.6", "9.7", "9.8", "9.8A", "9.9", "9.10", "9.11", "9.12", "9.14", "9.15", "9.16", "9.18"].includes(f.id), `${f.id}: on the bidder's letterhead or not, as the RfS says`);
  assert.equal(formatStatus(st, f).missing.length, 0, `${f.id}: every blank that applies is filled`);
}
// Format 9.1: the three ways of para 2, one kept
const emdParas = (st) => letterOf(st, byId("9.1")).blocks.filter((b) => b.type === "para" && b.cond?.key === "emdRoute");
assert.deepEqual(emdParas(state).map((b) => b.struck), [false, true, true], "9.1: a bank guarantee keeps the first way");
assert.deepEqual(emdParas(transfer).map((b) => b.struck), [true, false, true], "9.1: a transfer keeps the second");
assert.deepEqual(emdParas(consortium).map((b) => b.struck), [true, true, false], "9.1: an FDR keeps the third");
assert.deepEqual(emdParas(draft).map((b) => b.struck), [true, true, false], "9.1: a draft keeps the third");
assert.ok(emdParas({ ...state, forms: { ...state.forms, emdForm: null } }).every((b) => b.choose), "9.1: still to choose until the tender security is");
const l91 = letterHtml(letterOf(state, byId("9.1")));
assert.ok(l91.includes("INR 23,90,00,000") && l91.includes("24.05.2027") && l91.includes("Solar – 120 (MW) for daytime power") && l91.includes("BESS capacity - 231 (MW) / 924 (MWh)"), "9.1: the EMD, its validity and the plant");
assert.ok(l91.includes("Appendix-I to Covering Letter") && l91.includes("ORE/01 dated 19.11.2026"), "9.1: Appendix-I and the RfS reference");
assert.equal(formatStatus(transfer, byId("9.1")).missing.length, 0, "9.1: a transfer is not asked for the bank and the validity");
// Format 9.2: the amount in figures and in words
const l92 = letterHtml(letterOf(state, byId("9.2")));
assert.ok(l92.includes("Rs. 23,90,00,000 (Rupees Twenty-Three Crore Ninety Lakh)"), "9.2: the liability in figures and words");
// Format 9.4: the company's resolution, or the consortium's three
const l94 = letterOf(state, byId("9.4"));
assert.ok(l94.blocks.filter((b) => b.omitted).every((b) => b.only === "consortium") && l94.blocks.filter((b) => b.omitted).length === 3, "9.4: a company leaves out the consortium's three resolutions");
const c94 = letterOf(consortium, byId("9.4"));
assert.ok(c94.blocks.filter((b) => b.omitted).every((b) => b.only === "company") && c94.blocks.filter((b) => b.omitted).length === 1 && c94.missing.length === 0, "9.4: a consortium leaves out the company's");
// Format 9.6: the liquidity route kept, the affiliates struck out or kept
const routeParas = (st) => letterOf(st, byId("9.6")).blocks.filter((b) => b.type === "para" && b.cond && !b.omitted && /^Further, we certify/.test(b.text));
assert.deepEqual(routeParas(state).map((b) => b.struck), [false, true], "9.6: the turnover route is kept, PBDIT struck");
assert.deepEqual(routeParas(consortium).map((b) => b.struck), [true, false], "9.6: on the PBDIT route the turnover is struck");
assert.deepEqual(routeParas(draft).map((b) => b.struck), [true, true], "9.6: on the line-of-credit route both are struck out");
const affiliates = (st) => letterOf(st, byId("9.6")).blocks.find((b) => b.type === "para" && /minimum Net Worth criteria/.test(b.text)).segments.filter((s) => s.alt);
assert.ok(affiliates(state).every((s) => s.struck) && affiliates(consortium).every((s) => !s.struck), "9.6: “with the support of its Affiliates” is struck out when none is used");
assert.ok(letterHtml(letterOf(state, byId("9.6"))).includes("Rs. 520 Cr. (Rupees Five Hundred Twenty Crore only in words)"), "9.6: the net worth");
assert.ok(letterOf(state, byId("9.6")).blocks.some((b) => b.omitted && b.only === "consortium") && letterOf(consortium, byId("9.6")).blocks.some((b) => b.omitted && b.only === "company"), "9.6: Exhibit (i) for a company, Exhibit (ii) for a consortium");
// Format 9.3: a company's sheet says so where the JV rows do not apply
assert.ok(letterHtml(letterOf(state, byId("9.3"))).includes(NA_IN_LETTER), "9.3: the JV rows of a single company read “Not applicable”");
// Format 9.20: the criterion claimed is kept
const crit = (st) => letterOf(st, byId("9.20")).blocks.filter((b) => b.cond?.key === "criterion").map((b) => b.struck);
assert.deepEqual([crit(state), crit(transfer), crit(draft)], [[false, true, true], [true, false, true], [true, true, false]], "9.20: solar, storage or the MNRE designation");
// Format 9.19: the PBG's amount; the CBG's beside it
assert.ok(letterHtml(letterOf(state, byId("9.19"))).includes("Rs. 59,73,00,000 (Rupees Fifty-Nine Crore Seventy-Three Lakh)"), "9.19: the Performance Security");
assert.equal(blankValue(state, byId("9.19"), field("9.19", "cbgAmount")).value, mv.cbgAmount);

// ---- which formats a bid needs
const needed = (st) => FORMATS.filter((f) => applies(st, f) === "yes").map((f) => f.id);
const ALWAYS = ["9.1", "9.3", "9.4", "9.6", "9.7", "9.8", "9.8A", "9.9", "9.10", "9.11", "9.12", "9.14", "9.15", "9.16", "9.18", "9.20"];
const sorted = (a) => [...a].sort();
assert.deepEqual(sorted(needed(state)), sorted([...ALWAYS, "9.2", "9.3A"]), "a company with a bank guarantee: 9.2 and its power of attorney");
assert.deepEqual(sorted(needed(transfer)), sorted([...ALWAYS, "9.3A", "9.17"]), "a transfer brings the refund account");
assert.deepEqual(sorted(needed(draft)), sorted([...ALWAYS, "9.3A", "9.17"]), "and so does a draft");
assert.deepEqual(sorted(needed(consortium)), sorted([...ALWAYS, "9.2A", "9.2B", "9.3B", "9.5"]), "a consortium with an FDR: 9.2A, 9.2B, its power of attorney and the Consortium Agreement");
assert.equal(applies(clone(consortium, { emdForm: "transfer" }), byId("9.2B")), "no", "9.2B is for an FDR or a bank guarantee only");
assert.equal(applies(state, byId("9.19")), "later");
const unset = { ...state, forms: { ...state.forms, emdForm: null } };
assert.deepEqual(FORMATS.filter((f) => applies(unset, f) === "choose").map((f) => f.id), ["9.2", "9.2A", "9.17"], "until the tender security is chosen, its formats are still to pick");
assert.deepEqual(formatGroups(state).map((g) => [g.id, g.list.length]), [["technical", 17], ["financial", 1], ["later", 1], ["na", 5]]);
assert.deepEqual(formatsSummary(state), { needed: 18, complete: 18, reviewed: 0, blanksLeft: 0 });
assert.deepEqual(lettersForBid(state).map((l) => l.id), FORMATS.filter((f) => applies(state, f) === "yes").map((f) => f.id), "the letters of the formats this bid needs");
// a review is out of date once a value changes
const reviewed = { ...state, formsReview: { 9.7: { at: "2026-12-08T10:00:00Z", print: formatPrint(state, byId("9.7")) } } };
assert.equal(formatStatus(reviewed, byId("9.7")).reviewed, "current");
assert.equal(formatsSummary(reviewed).reviewed, 1);
assert.equal(formatStatus({ ...reviewed, forms: { ...reviewed.forms, bidder: "Another Name Limited" } }, byId("9.7")).reviewed, "changed");
assert.equal(formatsSummary(newState()).needed, 20, "a new bid: the 16 every bid needs, 9.3A, and the three still to pick");

// ---- the particulars
assert.equal(new Set(FORM_FIELDS.map((x) => x.key)).size, FORM_FIELDS.length, "unique particulars");
assert.deepEqual(INSTRUMENTS.emd.map(([k]) => k), ["bg", "fdr", "transfer", "draft"]);
assert.ok(!visibleFields({ bidderType: "company" }).some((x) => x.key === "leadMember") && visibleFields({ bidderType: "consortium" }).some((x) => x.key === "leadMember"));
assert.deepEqual(visibleFields({ liquidityRoute: "loc" }).filter((x) => /Cr$/.test(x.key)).map((x) => x.key), ["netWorthCr", "lineOfCreditCr"]);
for (const f of FORMATS) for (const x of f.fields) {
  if (x.maps && !(x.maps in mv)) assert.ok(shared.has(x.maps === "date" ? "letterDate" : x.maps), `${f.id}.${x.key}: maps "${x.maps}" is a value of the bid or a particular`);
}

// ---- the checks of the bid against the tender
const status = (st, model = null) => Object.fromEntries(bidChecks(st, model).map((c) => [c.id, c.status]));
const good = status(state, { bid: 6.03 });
assert.deepEqual(Object.keys(good), ["tariff", "plant", "battery", "locations", "emd", "emdValidity", "networth", "liquidity", "experience", "affiliate", "validity", "pbg", "dates"]);
assert.ok(Object.values(good).every((s) => s === "ok"), `a good bid passes every check: ${JSON.stringify(good)}`);
for (const c of bidChecks(state)) {
  assert.ok(termById[c.condition], `check ${c.id}: its condition "${c.condition}" is a term of the RfS`);
  assert.ok(termProv(c.condition).page >= 1 && c.detail.length > 10, `check ${c.id}: detail and source`);
}
const all = Object.fromEntries(bidChecks(newState()).map((c) => [c.id, c.status]));
assert.ok(Object.entries(all).every(([id, s]) => s === "todo" || id === "pbg"), "a new bid has everything still to do");
assert.equal(status({ ...state, quoteTariff: 6.035 }).tariff, "bad", "three decimals are not a quote");
assert.equal(status(state, { bid: 6.2 }).tariff, "warn", "a quote below the tariff the target IRR needs");
assert.equal(status({ ...state, forms: { ...state.forms, solarDayMw: 400 } }).plant, "bad");
assert.equal(status({ ...state, lp: { sizes: { solarMw: 300, bessMw: 140, bessMwh: 600 } } }).battery, "warn", "a battery under 150 MW / 685 MWh");
assert.equal(status({ ...state, forms: { ...state.forms, netWorthCr: 239.9 } }).networth, "bad", `net worth under ₹${TENDER.netWorthCr} cr`);
assert.equal(status({ ...state, forms: { ...state.forms, turnoverCr: 137.32 } }).liquidity, "bad");
assert.equal(status(clone(state, { liquidityRoute: "pbdit", pbditCr: 27.47 })).liquidity, "ok");
assert.equal(status(clone(state, { liquidityRoute: "loc", lineOfCreditCr: 34 })).liquidity, "bad");
assert.equal(status({ ...state, forms: { ...state.forms, experienceCapacity: 19.9 } }).experience, "bad", `under ${EXPERIENCE.solarMwp} MWp`);
assert.equal(status({ ...state, forms: { ...state.forms, experienceCapacity: 50, experienceShare: 30 } }).experience, "bad", "counted by the participation");
assert.equal(status({ ...state, forms: { ...state.forms, experienceDate: "2019-11-30" } }).experience, "bad", "older than 7 years");
assert.equal(status(draft).experience, "ok", "an MNRE-designated agency");
assert.equal(status({ ...state, forms: { ...state.forms, "9.1.emdValidUpTo": "2027-04-30", "9.2.validTill": "2027-04-30" } }).emdValidity, "bad", `the bank guarantee runs ${TENDER.validityDays} + ${EMD_EXTRA_DAYS} days`);
// the Bid Information Sheet prints 03.05.2027 for the 120 + 45 days, which count to 24.05.2027: a guarantee to the printed date is flagged
assert.equal(EMD_VALID_PRINTED, "2027-05-03");
if (rfsPages) assert.ok(squash(rfsPages[3]).includes(squash("120 days + 45 days (i.e. 03.05.2027) from the tender submission end date")), "the date the Bid Information Sheet prints (p. 4)");
const printedOnly = { ...state, forms: { ...state.forms, "9.1.emdValidUpTo": EMD_VALID_PRINTED, "9.2.validTill": EMD_VALID_PRINTED } };
assert.equal(status(printedOnly).emdValidity, "warn");
assert.match(bidChecks(printedOnly).find((c) => c.id === "emdValidity").detail, /at least 24\.05\.2027\. The Bid Information Sheet prints 03\.05\.2027/);
assert.equal(status({ ...printedOnly, forms: { ...printedOnly.forms, bidDeadline: "2027-01-15" } }).emdValidity, "bad", "after a corrigendum only the count of days holds");
assert.equal(status(transfer).emdValidity, "ok", "a transfer has no validity to keep");
// two locations: each 40% to 60%, both named
const two = { ...state, dmrc: { ...state.dmrc, split: true, splitShare: 0.45 } };
assert.equal(status(two).locations, "warn", "two locations planned, one named");
const twoNamed = { ...two, forms: { ...two.forms, site: "Ramgarh, Jaisalmer, Rajasthan\nKhavda, Kutch, Gujarat", substation: "Bhadla-III PS (400 kV)\nKhavda PS-1 (400 kV)" } };
assert.equal(status(twoNamed).locations, "ok");
assert.match(bidChecks(twoNamed).find((c) => c.id === "locations").detail, /Location 1: 45% \(164 MW solar, 416 MWh\); Location 2: 55%/);
assert.deepEqual(bidOf({ ...two, dmrc: { ...two.dmrc, splitShare: 0.2 } }).shares, [0.4, 0.6], "a share is held within 40% to 60%");
assert.equal(status({ ...twoNamed, forms: { ...twoNamed.forms, site: "A\nB\nC" } }).locations, "bad", "at most two locations");
assert.equal(status({ ...state, forms: { ...state.forms, site: "A\nB" } }).locations, "warn", "two named, one planned");
assert.match(bidChecks(state).find((c) => c.id === "validity").detail, /to 09\.04\.2027/);
assert.match(bidChecks(state).find((c) => c.id === "dates").detail, /by 15\.06\.2028/);
assert.match(bidChecks(state).find((c) => c.id === "pbg").detail, /₹271\.35 crore at ₹6\.03\/kWh/);

console.log(`ok: ${FORMATS.length} formats, ${blanks} blanks (${own} of their own), ${extras} enclosures and notes, ${tokens} tokens in ${Object.keys(TEMPLATES).length} letters; ${rfsPages ? `${quotes} contexts on their PDF pages, ${stretches} stretches of the letters' wording on the RfS pages` : skipped}`);
