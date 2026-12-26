// Measures how the agentic screen's instant tariff differs from HiGHS's on the same agents, for the
// default calibration in web/src/fdrex/arena/agentic.js (DEFAULT_CALIBRATION). It screens the
// built-in high-wind site (typical shapes, so no profile library is needed) on the FDRE-X benchmark
// bid, sizes the agents named below with HiGHS on a running engine, and prints both tariffs for each
// with the mean and spread of the difference. A HiGHS run takes one to a few minutes.
//   ENGINE_URL=http://127.0.0.1:8000 node tools/calibrate_agentic.mjs [out.json]
import { readFileSync, writeFileSync } from "node:fs";
import * as A from "../web/src/fdrex/arena/arenaModel.js";
import * as G from "../web/src/fdrex/arena/agentic.js";
import { defaultFdrexBidState } from "../web/src/fdrex/bidState.js";
import { fdrexTerms } from "../web/src/fdrex/bidTerms.js";

const ENGINE = process.env.ENGINE_URL || "http://127.0.0.1:8000";
const AGENTS = ["C:swb:base:base", "C:swb:market:market", "C:wb:market:market", "C:swb:aggressive:base", "C:wb:base:aggressive", "C:sb:market:market", "C:swb:conservative:market", "C:wb:aggressive:aggressive"];
const prices = JSON.parse(readFileSync(new URL("../web/public/market/iex_hourly_prices.json", import.meta.url), "utf8"));
const bid = { ...defaultFdrexBidState(), fdrex: { ...defaultFdrexBidState().fdrex, ppaDate: "2027-04-01" } };
const terms = fdrexTerms(bid.fdrex, prices);
const base = { ...A.defaultArena(), answers: { reader: "cfo", hurdles: "market", profiles: "builtin", levers: "design" }, mode: "agentic" };
const arena = { ...base, sites: base.sites.map((s) => ({ ...s, on: s.id === "C" })) };
const api = async (path, body) => { const r = await fetch(ENGINE + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined); if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`); return r.json(); };

const rows = [];
for (const g of G.screenGroups(arena)) rows.push(...G.screenGroup({ bid, terms, prices, arena, site: g.site, design: g.design }));
const byId = Object.fromEntries(G.agentPool(arena).map((a) => [a.id, a]));
const runs = [];
for (const id of AGENTS) {
  const a = byId[id], state = A.riderState(bid, terms, a.site, a.scenario, A.MARKET_HURDLES), payload = A.riderPayload(state, terms, prices);
  runs.push({ id, state, payload, estimate: rows.find((r) => r.id === id).estimate, run: (await api("/api/rtc/arena/runs", { payload, label: id })).id });
}
const pairs = [];
for (;;) {
  const { runs: st } = await api("/api/rtc/arena/status", { ids: runs.filter((r) => !r.done).map((r) => r.run) });
  for (const r of runs.filter((x) => !x.done)) {
    const s = st[r.run];
    if (!s || !["done", "failed", "cancelled"].includes(s.status)) continue;
    r.done = true;
    if (s.status !== "done") { console.log(r.id, s.status, s.error || ""); continue; }
    const full = await api(`/api/rtc/arena/runs/${r.run}`);
    const lp = A.lpOf(full.result, r.state, r.payload);
    const req = A.requiredTariff(r.state, terms, lp, null, A.MARKET_HURDLES);
    pairs.push({ id: r.id, estimate: r.estimate, actual: req?.tariff ?? null, sizes: lp.sizes });
    console.log(r.id, "instant", r.estimate, "HiGHS", req?.tariff, "difference", req ? (req.tariff - r.estimate).toFixed(3) : "", JSON.stringify(lp.sizes));
  }
  if (runs.every((r) => r.done)) break;
  await new Promise((res) => setTimeout(res, 10000));
}
// the default rests on the agents with wind: solar and battery alone is another regime (see agentic.js)
const cal = G.calibrationFrom(pairs.filter((p) => !p.id.includes(":sb:")), G.DEFAULT_CALIBRATION);
console.log(`calibration on the agents with wind: bias ${cal.bias}, sigma ${cal.sigma}, n ${cal.n}`);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ pairs, calibration: cal }, null, 1));
