// The FDRE-X Arena's race, run from the tab (FdrexBidTab.jsx) so it goes on while the user looks at
// other steps: the setup (arenaModel.js defaultArena) and the race kept in this browser under
// ARENA_STORAGE_KEY, the HiGHS runs queued on the engine (/api/rtc/arena/..., engine/sizing/arena.py)
// and polled, each rider's way through the bands worked out as its runs come back, the financing
// re-sizes the riders ask for submitted, and a running commentary of what happened.
//
// Profile values are not stored: library profiles are fetched again when a run needs them.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as A from "./arenaModel.js";
import { fdrexTerms } from "../bidTerms.js";
import * as G from "./agentic.js";

const POLL_MS = 2500;
const BUDGET_MS = 350; // work out riders' progress for at most this long per poll (the page stays live)
const TERMINAL = new Set(["done", "failed", "cancelled"]);
const MAX_EVENTS = 80;

const sessions = new Map(); // storage key -> the arena: survives switching dashboard tabs
const profileCache = new Map(); // id or seed key -> 8760 values

function load(storageKey) {
  if (sessions.has(storageKey)) return sessions.get(storageKey);
  try {
    const raw = window.localStorage.getItem(storageKey);
    return A.mergeArena(raw ? JSON.parse(raw) : null);
  } catch {
    return A.defaultArena();
  }
}

async function api(path, opts = {}) {
  const res = await fetch(path, { credentials: "same-origin", ...opts, headers: opts.body ? { "Content-Type": "application/json" } : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.detail || `Request failed (${res.status})`);
  return data;
}

let engineInfo = null;
/** How the engine runs a race (runs at once, cores); the fallback when it cannot say. */
export async function arenaEngine() {
  if (!engineInfo) {
    engineInfo = api("/api/rtc/arena/info")
      .then((x) => ({ parallel: Math.max(1, Number(x.parallel) || A.ENGINE_FALLBACK.parallel), cpus: Math.max(1, Number(x.cpus) || A.ENGINE_FALLBACK.cpus) }))
      .catch(() => { engineInfo = null; return { ...A.ENGINE_FALLBACK }; });
  }
  return engineInfo;
}

/** The library profiles of one kind (for the site pickers). */
export async function listProfiles(kind) {
  const { profiles } = await api(`/api/profiles?kind=${kind}`);
  return (profiles || []).filter((p) => p.quality !== "rejected");
}

/** A site's library profile as 8760 values (null for a typical shape). */
export async function profileValues(p, kind) {
  if (!p || p.source !== "library") return null;
  const key = p.id || p.seedKey;
  if (profileCache.has(key)) return profileCache.get(key);
  let id = p.id;
  if (!id) {
    const found = (await listProfiles(kind)).find((x) => x.seed_key === p.seedKey);
    if (!found) throw new Error(`The ${kind} profile “${p.name}” is not in the profile library`);
    id = found.id;
  }
  const { profile } = await api(`/api/profiles/${id}`);
  profileCache.set(key, profile.vals);
  return profile.vals;
}

async function riderProfiles(rider) {
  return { solar: await profileValues(rider.site.solar, "solar"), wind: await profileValues(rider.site.wind, "wind") };
}

/** The bid the race sizes: this tab's bid when the race started, without the plant, profiles and forms. */
function snapshotBid(state) {
  return { ...state, lp: null, solarUpload: null, windUpload: null, sizingSeed: null, forms: {}, formsReview: {}, letters: {}, signed: {}, clarifications: {} };
}

const short = (rider) => `${rider.site.id} · ${rider.scenario.name}`;
const rs = (x) => `₹${Number(x).toFixed(2)}`;
const plantWords = (lp) => {
  const s = lp?.sizes || {};
  // no wind in the words where the plant has none (a tender that permits no wind, SECI Peak Solar)
  return `${Math.round(s.solarMw || 0)} MW solar, ${(s.windMw || 0) > 0.5 ? `${Math.round(s.windMw)} MW wind, ` : ""}${Math.round(s.bessMwh || 0)} MWh storage`;
};
const finChange = (scenario, fin) => A.SCENARIO_FIELDS.filter((f) => f.fin && fin && Math.abs(fin[f.key] - scenario[f.key]) > 1e-9)
  .map((f) => (f.key === "debtFraction" ? `debt ${Math.round(fin[f.key] * 100)}%` : f.key === "tenorYears" ? `${fin[f.key]}-year loan` : `interest ${(fin[f.key] * 100).toFixed(2)}%`))
  .join(", ");

/**
 * termsOf: the tab's terms from its settings (fdrexTerms for FDRE-X, peakTerms for Peak Solar);
 * storageKey: where this tab's Arena is kept; wind: false where the tender permits no wind (the
 * riders size solar and storage only, the sites have no wind profile).
 */
export default function useArena({ bid, prices, termsOf = fdrexTerms, storageKey = A.ARENA_STORAGE_KEY, wind = true }) {
  const [arena, setArenaState] = useState(() => {
    const a = { ...load(storageKey), noWind: !wind };
    if (wind) return a;
    // without wind: a built-in site keeps its solar and takes the solar name (Ghatnandur wind is no site here)
    const named = Object.fromEntries(A.builtinSites(true).map((s) => [s.id, s.name]));
    const builtinName = Object.fromEntries(A.BUILTIN_SITES.map((s) => [s.id, s.name]));
    return { ...a, sites: (a.sites || []).map((s) => (builtinName[s.id] === s.name ? { ...s, name: named[s.id] } : s)) };
  });
  const termsOfRef = useRef(termsOf);
  termsOfRef.current = termsOf;
  const arenaRef = useRef(arena);
  arenaRef.current = arena;
  const [progress, setProgress] = useState({});
  const progressRef = useRef({});
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [engine, setEngine] = useState(() => ({ ...A.ENGINE_FALLBACK }));
  useEffect(() => { arenaEngine().then(setEngine); }, []);
  const memo = useRef(new Map());
  const states = useRef(new Map());
  const busy = useRef(false);
  const pricesRef = useRef(prices);
  pricesRef.current = prices;

  // keep it: this session and this browser
  useEffect(() => {
    sessions.set(storageKey, arena);
    const id = setTimeout(() => {
      try { window.localStorage.setItem(storageKey, JSON.stringify(arena)); } catch { /* storage full or blocked */ }
    }, 500);
    return () => clearTimeout(id);
  }, [arena, storageKey]);

  const setArena = useCallback((fn) => setArenaState((a) => (typeof fn === "function" ? fn(a) : { ...a, ...fn })), []);
  const setRace = useCallback((fn) => setArenaState((a) => (a.race ? { ...a, race: fn(a.race) } : a)), []);

  const race = arena.race;
  const riders = useMemo(() => (race ? A.ridersOf(race) : []), [race?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const terms = useMemo(() => (race ? termsOfRef.current(race.bid.fdrex, prices) : null), [race?.id, prices]); // eslint-disable-line react-hooks/exhaustive-deps

  const ctxOf = useCallback((r, t) => ({
    terms: t,
    memo: (key, fn) => {
      const k = `${r.id}|${key}`;
      if (!memo.current.has(k)) memo.current.set(k, fn());
      return memo.current.get(k);
    },
    stateOf: (rider) => {
      const k = `${r.id}|${rider.id}`;
      if (!states.current.has(k)) states.current.set(k, A.riderState(r.bid, t, rider.site, rider.scenario, r.hurdles));
      return states.current.get(k);
    },
  }), []);

  /** Submit one sizing for a rider (its scenario's financing, or `fin`). */
  const submit = useCallback(async (r, rider, fin, label) => {
    const t = termsOfRef.current(r.bid.fdrex, pricesRef.current);
    const st = A.riderState(r.bid, t, rider.site, rider.scenario, r.hurdles, await riderProfiles(rider), fin);
    const payload = A.riderPayload(st, t, pricesRef.current);
    const { id } = await api("/api/rtc/arena/runs", { method: "POST", body: JSON.stringify({ payload, label }) });
    const used = payload?.ctx?.surplusPrice ? st.market.source : null;
    return { id, lpMeta: { market: used, flatPrice: used ? null : (payload?.ctx?.sellSurplus ? payload.fin.surplusPrice : null) } };
  }, []);

  /** One poll: run states from the engine, results fetched, progress worked out, the next runs submitted. */
  const tick = useCallback(async () => {
    const r0 = arenaRef.current.race;
    if (!r0 || r0.finishedAt || r0.stoppedAt || busy.current) return;
    if (!pricesRef.current) return;
    busy.current = true;
    const raceId = r0.id;
    const patches = {}; // run key -> fields
    const events = [];
    const now = () => new Date().toISOString();
    try {
      const t = termsOfRef.current(r0.bid.fdrex, pricesRef.current);
      const allRiders = A.ridersOf(r0);
      const byId = Object.fromEntries(allRiders.map((x) => [x.id, x]));
      // 1. the engine's view of the runs still under way
      const live = Object.entries(r0.runs).filter(([, run]) => run.id && !TERMINAL.has(run.status));
      if (live.length) {
        const { runs: st } = await api("/api/rtc/arena/status", { method: "POST", body: JSON.stringify({ ids: live.map(([, run]) => run.id) }) });
        for (const [key, run] of live) {
          const s = st[run.id];
          if (!s) continue;
          const rider = byId[key.split("|")[0]];
          if (s.status === "done") {
            const got = await api(`/api/rtc/arena/runs/${run.id}`);
            const lp = { ...got.result, ...(run.lpMeta || {}) };
            patches[key] = { status: "done", lp, progress: s.progress, keylog: got.keylog || s.keylog || [], startedAt: s.started_at, finishedAt: s.finished_at };
            if (key.endsWith("|design")) events.push({ rider: rider.id, kind: "climb", text: `${short(rider)} is over the HiGHS climb: ${plantWords(lp)}.` });
            else events.push({ rider: rider.id, kind: "climb", text: `${short(rider)} re-sized on the new financing: ${plantWords(lp)}.` });
          } else if (s.status === "lost" || s.status === "missing") {
            if ((run.tries || 0) < 2) {
              const again = await submit(r0, rider, run.fin || null, run.label);
              patches[key] = { ...again, status: "queued", progress: {}, error: null, tries: (run.tries || 0) + 1 };
              events.push({ rider: rider.id, kind: "info", text: `${short(rider)}: the engine lost its run (${s.error || s.status}); submitted again.` });
            } else {
              patches[key] = { status: "failed", error: s.error || "The engine lost this run." };
            }
          } else if (s.status === "failed") {
            patches[key] = { status: "failed", error: s.error, keylog: s.keylog || [], finishedAt: s.finished_at };
            events.push({ rider: rider.id, kind: "out", text: `${short(rider)}: HiGHS could not size it (${s.error}).` });
          } else {
            patches[key] = { status: s.status, progress: s.progress, keylog: s.keylog || [], startedAt: s.started_at };
          }
        }
      }
      // the race as it now stands
      const runs = { ...r0.runs };
      for (const [k, p] of Object.entries(patches)) runs[k] = { ...runs[k], ...p };
      const r1 = { ...r0, runs };
      // 2. each rider's way through the bands, as far as the time allows; the runs they ask for
      const ctx = ctxOf(r1, t);
      const started = performance.now();
      const next = { ...progressRef.current };
      let complete = true;
      for (const rider of allRiders) {
        const design = runs[`${rider.id}|design`];
        if (performance.now() - started > BUDGET_MS && design?.lp) { complete = false; continue; }
        const prog = A.riderProgress(rider, r1, arenaRef.current, ctx);
        const before = progressRef.current[rider.id];
        // the bands passed since the last poll, in one line
        const passed = prog.checkpoints.filter((c, i) => c.status === "reached" && before?.checkpoints?.[i]?.status !== "reached");
        if (passed.length) {
          const last = passed[passed.length - 1];
          const where = passed.length === 1 ? A.bandLabel(last.band) : `${passed.length} bands, down to ${A.bandLabel(last.band)}`;
          const all = prog.checkpoints.every((c) => c.status === "reached");
          events.push({ rider: rider.id, kind: "reached", text: `${short(rider)} passes ${where}${all ? " and crosses the finish" : ""}: needs ${rs(last.plan.required)}${last.plan.changed.length ? ` with ${finChange(rider.scenario, last.plan.fin)}` : ""}.` });
        }
        prog.checkpoints.forEach((c, i) => {
          const was = before?.checkpoints?.[i]?.status;
          if (was === c.status || c.status === "reached") return;
          if (c.status === "out" && (i === 0 || prog.checkpoints[i - 1].status !== "out")) {
            events.push({ rider: rider.id, kind: "out", text: c.resized
              ? `${short(rider)} is out at ${A.bandLabel(c.band)}: re-sized on new financing it still needs ${rs(c.closest)}.`
              : `${short(rider)} is out at ${A.bandLabel(c.band)}: needs ${rs(c.closest)}${r1.levers === "financing" ? ", even with the financing at your limits" : ""}.` });
          }
        });
        if (prog.next && !runs[prog.next.key]) {
          const label = `${rider.site.name} · ${rider.scenario.name} · ${A.bandLabel(prog.next.band)}`;
          try {
            const sub = await submit(r1, rider, prog.next.fin, label);
            runs[prog.next.key] = { ...sub, status: "queued", fin: prog.next.fin, expected: prog.next.expected, band: prog.next.band.id, label, progress: {}, submittedAt: now() };
            patches[prog.next.key] = runs[prog.next.key];
            events.push({ rider: rider.id, kind: "pit", text: `${short(rider)} pits for new financing (${finChange(rider.scenario, prog.next.fin)}): the plan should need ${rs(prog.next.expected)}; HiGHS re-sizes it for ${A.bandLabel(prog.next.band)}.` });
          } catch (err) {
            runs[prog.next.key] = { status: "failed", fin: prog.next.fin, band: prog.next.band.id, label, error: err.message };
            patches[prog.next.key] = runs[prog.next.key];
          }
        }
        next[rider.id] = prog;
      }
      progressRef.current = next;
      setProgress(next);
      // 3. the finish: every rider out, finished or failed, and no run under way
      const riderDone = (rider) => {
        const d = runs[`${rider.id}|design`];
        if (d?.status === "failed" || d?.status === "cancelled") return true;
        const p = next[rider.id];
        return Boolean(d?.lp && p && !p.next && p.checkpoints.every((c) => c.status === "reached" || c.status === "out"));
      };
      const finished = complete && allRiders.every(riderDone) && Object.values(runs).every((run) => !run.id || TERMINAL.has(run.status) || run.status === "lost");
      if (finished) events.push({ rider: null, kind: "finish", text: "Every rider is over the finish line or out: the results are below." });
      setArenaState((a) => {
        if (!a.race || a.race.id !== raceId) return a;
        const merged = { ...a.race.runs };
        for (const [k, p] of Object.entries(patches)) merged[k] = { ...merged[k], ...p };
        const stamped = events.map((e) => ({ ...e, at: now() }));
        return { ...a, race: { ...a.race, runs: merged, events: [...stamped.reverse(), ...(a.race.events || [])].slice(0, MAX_EVENTS), finishedAt: finished ? now() : a.race.finishedAt } };
      });
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      busy.current = false;
    }
  }, [ctxOf, submit]);

  // poll while the race is on
  const racing = Boolean(race && !race.finishedAt && !race.stoppedAt);
  useEffect(() => {
    if (!racing) return undefined;
    tick();
    const id = setInterval(tick, POLL_MS);
    return () => clearInterval(id);
  }, [racing, tick, prices]);

  // a finished race read back (or one stopped): the progress from its runs, a few riders at a time
  useEffect(() => {
    if (!race || racing || !terms) return undefined;
    let cancelled = false;
    const list = A.ridersOf(race);
    const ctx = ctxOf(race, terms);
    const out = {};
    let i = 0;
    const step = () => {
      if (cancelled) return;
      const t0 = performance.now();
      while (i < list.length && performance.now() - t0 < BUDGET_MS) {
        out[list[i].id] = A.riderProgress(list[i], race, arenaRef.current, ctx);
        i += 1;
      }
      progressRef.current = { ...out };
      setProgress({ ...out });
      if (i < list.length) setTimeout(step, 30);
    };
    step();
    return () => { cancelled = true; };
  }, [race?.id, race?.finishedAt, race?.stoppedAt, racing, terms, ctxOf]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Start a race on the setup as it stands: one HiGHS run per site and scenario. */
  const start = useCallback(async () => {
    const a = arenaRef.current;
    const issues = A.arenaIssues(a);
    if (issues.length) { setError(issues[0]); return; }
    const agentic = a.mode === "agentic";
    const picked = agentic ? G.pickedRiders(a) : [];
    if (agentic && (!picked.length || a.agentic.screen?.key !== G.screenKey(a, bid))) { setError("Screen the agents first: the setup changed since the last screen, or none has been made."); return; }
    if (!pricesRef.current) { setError("The market prices are still loading: try again in a moment."); return; }
    setStarting(true);
    setError("");
    memo.current = new Map();
    states.current = new Map();
    progressRef.current = {};
    setProgress({});
    const r = {
      id: `race-${Date.now()}`, startedAt: new Date().toISOString(), finishedAt: null, stoppedAt: null,
      bid: snapshotBid(bid), bands: { ...a.bands }, hurdles: { ...A.hurdlesOf(a) }, levers: agentic ? "design" : a.answers.levers, reader: a.answers.reader,
      sites: a.sites.filter((s) => s.on !== false), scenarios: a.scenarios.filter((s) => s.on), limits: { ...a.limits },
      // an agentic race: its riders are the agents the screen picked, each with what the screen said of it
      ...(agentic ? { mode: "agentic", riders: picked, target: G.targetOf(a), screened: a.agentic.screen.rows.length, calibration: G.calibrationOf(a) } : {}),
      analystDaysPerRun: a.analystDaysPerRun, runs: {}, events: [],
    };
    try {
      const list = A.ridersOf(r);
      for (const rider of list) {
        const label = `${rider.site.name} · ${rider.scenario.name}`;
        const sub = await submit(r, rider, null, label);
        r.runs[`${rider.id}|design`] = { ...sub, status: "queued", fin: null, band: null, label, progress: {}, submittedAt: new Date().toISOString() };
      }
      r.events = [{ rider: null, kind: "start", at: new Date().toISOString(), text: agentic
        ? `${list.length} agents on the start line: the ${list.length} of ${r.screened} combinations with the best chance of ₹${r.target.toFixed(2)}. One HiGHS run each.`
        : `${list.length} riders on the start line: ${r.sites.length} site${r.sites.length === 1 ? "" : "s"} × ${r.scenarios.length} scenario${r.scenarios.length === 1 ? "" : "s"}, each sizing its plant with HiGHS first.` }];
      setArenaState((x) => ({ ...x, race: r }));
    } catch (err) {
      // what was submitted is dropped on the engine
      const ids = Object.values(r.runs).map((run) => run.id).filter(Boolean);
      if (ids.length) api("/api/rtc/arena/cancel", { method: "POST", body: JSON.stringify({ ids }) }).catch(() => {});
      setError(`The race could not start: ${err.message}`);
    } finally {
      setStarting(false);
    }
  }, [bid, submit]);

  // ---- agentic bidding: the screen of every agent with the instant model (screen.worker.js)
  const [screening, setScreening] = useState(null); // { done, total } while a screen runs
  const [screenError, setScreenError] = useState("");
  const screenWorker = useRef(null);
  const cancelScreen = useCallback(() => {
    screenWorker.current?.terminate();
    screenWorker.current = null;
    setScreening(null);
  }, []);
  useEffect(() => () => screenWorker.current?.terminate(), []);
  /** Screen every agent the choices make and keep the ranked rows on the arena. */
  const screenAgents = useCallback(async () => {
    const a = arenaRef.current;
    const issues = [...A.arenaIssues(a), ...G.agenticIssues(a)];
    if (issues.length) { setScreenError(issues[0]); return; }
    if (!pricesRef.current) { setScreenError("The market prices are still loading: try again in a moment."); return; }
    cancelScreen();
    setScreenError("");
    const snap = snapshotBid(bid);
    const key = G.screenKey(a, bid);
    setScreening({ done: 0, total: G.screenRuns(a, snap) });
    try {
      // the library profiles of the sites in play (a typical shape needs none)
      const profiles = {};
      for (const g of G.galaxyChoices(a).site.filter((x) => x.on)) profiles[g.id] = await riderProfiles({ site: g.site });
      const id = `screen-${Date.now()}`;
      const worker = new Worker(new URL("./screen.worker.js", import.meta.url), { type: "module" });
      screenWorker.current = worker;
      worker.onmessage = (ev) => {
        const m = ev.data;
        if (m.id !== id || screenWorker.current !== worker) return;
        if (m.type === "progress") setScreening({ done: m.done, total: m.total });
        else if (m.type === "done") {
          const cal = G.calibrationOf(arenaRef.current);
          const target = G.targetOf(arenaRef.current);
          setArenaState((x) => ({ ...x, agentic: { ...x.agentic, screen: { key, at: new Date().toISOString(), seconds: m.seconds, target, calibration: cal, rows: G.rankAgents(m.rows, target, cal) } } }));
          cancelScreen();
        } else if (m.type === "error") { setScreenError(`The screen failed: ${m.error}`); cancelScreen(); }
      };
      worker.onerror = (e) => { setScreenError(`The screen failed: ${e.message || "the worker stopped"}`); cancelScreen(); };
      worker.postMessage({ id, bid: snap, prices: pricesRef.current, arena: { ...a, race: null }, profiles });
    } catch (err) {
      setScreenError(`The screen could not start: ${err.message}`);
      cancelScreen();
    }
  }, [bid, cancelScreen]);
  const screenStale = arena.mode === "agentic" && Boolean(arena.agentic?.screen) && arena.agentic.screen.key !== G.screenKey(arena, bid);

  /** Stop the race: queued runs are dropped on the engine; what is back stays. */
  const stop = useCallback(async () => {
    const r = arenaRef.current.race;
    if (!r) return;
    const ids = Object.values(r.runs).filter((run) => run.id && !TERMINAL.has(run.status)).map((run) => run.id);
    if (ids.length) await api("/api/rtc/arena/cancel", { method: "POST", body: JSON.stringify({ ids }) }).catch(() => {});
    setRace((x) => ({
      ...x, stoppedAt: new Date().toISOString(),
      runs: Object.fromEntries(Object.entries(x.runs).map(([k, run]) => [k, TERMINAL.has(run.status) ? run : { ...run, status: "cancelled" }])),
      events: [{ rider: null, kind: "info", at: new Date().toISOString(), text: "Race stopped: the plans already back are kept." }, ...(x.events || [])],
    }));
  }, [setRace]);

  /** Back to the setup (the race is cleared). */
  const clearRace = useCallback(() => {
    const r = arenaRef.current.race;
    if (r && !r.finishedAt && !r.stoppedAt) stop();
    setArenaState((a) => ({ ...a, race: null }));
    progressRef.current = {};
    setProgress({});
  }, [stop]);

  /** The bid of a plan (its site, scenario and financing), with the profiles, for "Open in the bid". */
  const planBid = useCallback(async (rider, plan) => {
    const r = arenaRef.current.race;
    const t = termsOfRef.current(r.bid.fdrex, pricesRef.current);
    return A.riderState(r.bid, t, rider.site, rider.scenario, r.hurdles, await riderProfiles(rider), plan.fin);
  }, []);

  return { arena, setArena, race, riders, progress, terms, error, starting, racing, start, stop, clearRace, planBid, engine, screening, screenError, screenAgents, cancelScreen, screenStale };
}
