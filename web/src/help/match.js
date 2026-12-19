// Finding the prebuilt answer to a typed question (docs/HELP.md). Pure: no DOM, no server, so the
// help route (web/lib/help.js) and the Node check (tools/check_help.mjs) share it.
//
// A question and every phrasing of every prebuilt entry become sets of word stems (common words
// dropped, a few synonyms folded together); each stem weighs more the fewer entries use it. An
// entry scores by how much of the question it covers and by its closest phrasing. Below the
// threshold, or without a clear lead over the next entry, there is no prebuilt answer: the
// question then goes to the model, which reads the same entries.

const STOP = new Set(("a an the is are was were be been am do does did can could would should will shall may might must i me my we our you your it its this that these those " +
  "to of in on at for from by with as and or but if then so than too very just also there here what which who whom whose when where why how " +
  "please pls plz hi hello hey thanks thank want need get got use using used tell show give let know like about into out up any some all one more much many " +
  "app application tenderos tender-os page screen thing something").split(" "));

// words folded into one stem: what a hurried user types for the same thing
const SAME = {
  xlsx: "excel", xls: "excel", spreadsheet: "excel", workbook: "excel", sheet: "excel",
  optimiser: "optimise", optimizer: "optimise", optimize: "optimise", optimisation: "optimise", optimization: "optimise", optimising: "optimise", optimizing: "optimise",
  sizing: "size", sized: "size", resize: "size",
  export: "download", exported: "download", downloading: "download", exporting: "download",
  pwd: "password", passcode: "password", login: "signin", logon: "signin", signin: "signin", "sign-in": "signin", logout: "signout", signout: "signout",
  battery: "bess", batteries: "bess", storage: "bess",
  pv: "solar", document: "doc", documents: "doc", docs: "doc", pdf: "pdf", rfs: "tender", rfp: "tender", bid: "bid", bids: "bid", bidding: "bid",
  scenario: "scenario", scenarios: "scenario", case: "scenario", cases: "scenario",
  colleague: "team", colleagues: "team", teammate: "team", teammates: "team", department: "team", departments: "team",
  feedback: "comment", comments: "comment", suggestion: "comment", suggest: "comment", complaint: "comment", bug: "comment", issue: "comment", problem: "comment",
  administrator: "admin", admins: "admin", price: "tariff", prices: "tariff", rate: "tariff", tariffs: "tariff",
  slow: "long", minutes: "long", time: "long", wait: "long", waiting: "long", stuck: "long",
  dark: "theme", light: "theme", colour: "theme", color: "theme", mode: "mode",
  kwh: "unit", mwh: "unit", mu: "unit", units: "unit", unit: "unit",
  different: "differ", difference: "differ", differs: "differ", mismatch: "differ",
  delete: "remove", deleted: "remove", erase: "remove", removing: "remove",
  upload: "upload", uploading: "upload", attach: "upload", import: "upload",
  penalties: "penalty", shortfall: "penalty", locations: "location", sites: "location", site: "location",
  dispatch: "dispatch", "15-minute": "dispatch15", "15min": "dispatch15", quarter: "dispatch15",
};

const stem = (w) => {
  if (SAME[w]) return SAME[w];
  let s = w;
  if (s.length > 5 && s.endsWith("ing")) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith("ies")) s = `${s.slice(0, -3)}y`;
  else if (s.length > 4 && s.endsWith("ed")) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith("s") && !s.endsWith("ss")) s = s.slice(0, -1);
  return SAME[s] || s;
};

/** The word stems of a sentence, common words dropped. */
export function stems(sentence) {
  const words = String(sentence || "").toLowerCase().replace(/₹/g, " rupee ").replace(/[^a-z0-9\- ]+/g, " ").split(/\s+/).filter(Boolean);
  const out = new Set();
  for (const w of words) {
    if (STOP.has(w)) continue;
    const s = stem(w.replace(/^-+|-+$/g, ""));
    if (s && !STOP.has(s) && (s.length > 1 || /\d/.test(s))) out.add(s);
  }
  return out;
}

/** The entries made ready for matching: each phrasing's stems, the entry's own words, the answer's words, each stem's weight. */
export function buildIndex(faq) {
  const entries = faq.map((f) => {
    const variants = f.q.map(stems).filter((v) => v.size);
    // the entry's own words: its phrasings and its keywords (k)
    const all = new Set([...variants.flatMap((v) => [...v]), ...stems((f.k || []).join(" "))]);
    // words only its answer or its id uses count for less
    const answer = new Set([...stems(`${f.a} ${f.id.replace(/-/g, " ")}`)].filter((s) => !all.has(s)));
    return { entry: f, variants, all, answer };
  });
  const seen = new Map();
  for (const e of entries) for (const s of [...e.all, ...e.answer]) seen.set(s, (seen.get(s) || 0) + 1);
  const n = entries.length || 1;
  const weight = (s) => Math.log(1 + n / (seen.get(s) || 0.5));
  return { entries, weight };
}

const sum = (set, weight) => { let t = 0; for (const s of set) t += weight(s); return t; };
const ANSWER_WORD = 0.7; // what a word found only in the answer counts, against one found in a phrasing

/**
 * The prebuilt entries closest to a question, best first: [{ entry, score }].
 * The score is mostly how much of the question the entry covers (its phrasings and keywords, and
 * for less its answer), and partly how alike the question and the closest phrasing are.
 * tab: the open tab; an entry written for that tab scores a little more.
 */
export function rank(index, question, { tab = "" } = {}) {
  const q = stems(question);
  if (!q.size) return [];
  const wq = sum(q, index.weight);
  const out = [];
  for (const e of index.entries) {
    let best = 0;
    for (const v of e.variants) {
      let hit = 0;
      for (const s of q) if (v.has(s)) hit += index.weight(s);
      if (!hit) continue;
      let alike = hit / Math.sqrt(wq * sum(v, index.weight));
      if (alike > 0.999 && v.size === q.size) alike = 1.5; // the very words of a phrasing: that entry, whatever else is near
      if (alike > best) best = alike;
    }
    let covered = 0;
    for (const s of q) covered += e.all.has(s) ? index.weight(s) : e.answer.has(s) ? ANSWER_WORD * index.weight(s) : 0;
    if (!covered) continue;
    let score = 0.4 * best + 0.6 * (covered / wq);
    if (tab && (e.entry.tabs || []).includes(tab)) score += 0.05;
    out.push({ entry: e.entry, score: Math.round(score * 1000) / 1000 });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** A prebuilt answer is given at or above this score, and only when it leads the next entry by this much. */
export const THRESHOLD = 0.5;
export const LEAD = 0.1;

/** The prebuilt answer to a question, or null: { entry, score, related: [entries] }. */
export function findAnswer(index, question, opts = {}) {
  const ranked = rank(index, question, opts);
  const top = ranked[0];
  if (!top || top.score < THRESHOLD) return null;
  if (ranked[1] && top.score - ranked[1].score < LEAD) return null;
  return { entry: top.entry, score: top.score, related: ranked.slice(1, 4).filter((r) => r.score >= 0.3).map((r) => r.entry) };
}
