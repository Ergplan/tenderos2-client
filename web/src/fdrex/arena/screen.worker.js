// Screens the agents of agentic bidding (./agentic.js) off the page's thread: every site and design
// in turn, each agent's instant tariff. In: { id, bid, prices, arena, profiles: { siteId: { solar,
// wind } } }. Out: { id, type: "progress", done, total } as it goes, then { id, type: "done", rows,
// seconds } (or { id, type: "error", error }).
import { fdrexTerms } from "../bidTerms.js";
import { screenGroup, screenGroups, screenRuns } from "./agentic.js";

self.onmessage = (ev) => {
  const { id, bid, prices, arena, profiles } = ev.data || {};
  try {
    const t0 = Date.now();
    const terms = fdrexTerms(bid.fdrex, prices);
    const total = screenRuns(arena, bid);
    let done = 0, told = 0;
    const onRun = () => { done += 1; if (done - told >= 8) { told = done; self.postMessage({ id, type: "progress", done, total }); } };
    const rows = [];
    for (const g of screenGroups(arena)) rows.push(...screenGroup({ bid, terms, prices, arena, site: g.site, design: g.design, profiles: profiles?.[g.site.id] || {}, onRun }));
    self.postMessage({ id, type: "done", rows, seconds: Math.round((Date.now() - t0) / 100) / 10 });
  } catch (err) {
    self.postMessage({ id, type: "error", error: String(err?.message || err) });
  }
};
