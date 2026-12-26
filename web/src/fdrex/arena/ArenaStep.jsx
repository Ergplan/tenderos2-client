"use client";
// The FDRE-X Arena step: agents on bikes, one per site and scenario, each sizing its plant with HiGHS
// (the climb) and then riding down the tariff bands, dearest first, as far as the hurdles let it;
// with the user's leave they change the financing at a band they cannot reach and have HiGHS
// re-size the plant on it (the pit stop). The user first answers four questions (who reads the
// results, whose hurdles, whose site profiles, what the agents may change), then sets the sites,
// scenarios, bands and limits. The race runs on the engine (useArena.js); the results are per band
// and site, the most feasible plan first, with its explanation built from its numbers
// (arenaModel.js), and any plan opens in the bid.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Download, Flag, Loader2, Play, Plus, RotateCcw, ScanSearch, Sparkles, Square, Timer, Trash2, Trophy, Users, Wrench, X } from "lucide-react";
import { Section, nf } from "../../rtc/ui";
import * as A from "./arenaModel.js";
import * as G from "./agentic.js";
import { listProfiles } from "./useArena.js";
import { arenaFileName, buildArenaWorkbook } from "./arenaWorkbook.js";
import "./arena.css";

const pct = (x, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : "–");
const rs = (x, d = 2) => (Number.isFinite(Number(x)) ? `₹${Number(x).toFixed(d)}` : "–");
const AUTO_CALLOUTS = 3; // callouts opened by themselves over riders solving; the rest on a click

function duration(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "–";
  if (sec < 90) return `${Math.round(sec)} s`;
  const m = Math.round(sec / 60);
  return m < 90 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** A number typed freely, kept when it parses; `pct` shows a fraction as a percentage. */
function Num({ value, onChange, pct: isPct = false, step = 0.01, min, max, testid, width = 84, disabled = false }) {
  const shown = (v) => (v === null || v === undefined || v === "" ? "" : isPct ? String(+(v * 100).toFixed(4)) : String(v));
  const [draft, setDraft] = useState(shown(value));
  useEffect(() => { setDraft(shown(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input type="number" className="arena-num" style={{ width }} value={draft} step={isPct ? step * 100 : step} min={min} max={max} disabled={disabled} data-testid={testid}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== "" && Number.isFinite(n)) onChange(isPct ? n / 100 : n);
      }} />
  );
}

// ---------------------------------------------------------------- the rider

function BikeRider({ color, letter, phase }) {
  return (
    <svg className={`arena-bike ${phase}`} viewBox="0 0 64 44" width="46" height="32" aria-hidden="true">
      <g className="arena-wheel" style={{ transformOrigin: "14px 32px" }}>
        <circle cx="14" cy="32" r="9" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <path d="M14 23v18M5 32h18M7.6 25.6l12.8 12.8M7.6 38.4l12.8-12.8" stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
      </g>
      <g className="arena-wheel" style={{ transformOrigin: "50px 32px" }}>
        <circle cx="50" cy="32" r="9" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <path d="M50 23v18M41 32h18M43.6 25.6l12.8 12.8M43.6 38.4l12.8-12.8" stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
      </g>
      <path d="M14 32l10-14h18l8 14M24 18l8 14h-18M32 32l10-14M40 14h6M24 18l-2-5h6" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <g className="arena-body">
        <path d="M30 16l6-9 8 5" fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="38" cy="4.5" r="4" fill={color} />
        <text x="35.5" y="13.5" fontSize="7" fontWeight="800" fill="var(--on-signal)">{letter}</text>
      </g>
    </svg>
  );
}

/** The callout over a rider: its solves as code, scrolling as lines come (arenaModel.js riderTrace). */
function Callout({ rider, prog, race, x, now }) {
  const lines = A.riderTrace(rider, prog, race, now);
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [lines.length, lines[lines.length - 1]?.text]); // eslint-disable-line react-hooks/exhaustive-deps
  const side = x > 0.55 ? "right" : "left";
  return (
    <div className={`arena-callout ${side}`} style={{ "--rider": rider.scenario.color }} data-testid={`arena-callout-${rider.id}`}>
      <div className="arena-callout-head"><span>{rider.site.id} · {rider.scenario.name}</span><em>solves</em></div>
      <pre ref={ref}>
        {lines.map((l, i) => (
          <code key={i} className={l.kind}>{l.kind === "call" ? ">>> " : l.kind === "log" ? "... " : ""}{l.text}{i === lines.length - 1 && l.kind === "wait" ? <i className="arena-caret" /> : null}{"\n"}</code>
        ))}
      </pre>
    </div>
  );
}

function Lane({ rider, prog, run, climb, onPick, selected, race, now, expectedS, autoCallout }) {
  const pos = A.riderPosition(prog || { checkpoints: [], design: null }, run, now, expectedS);
  // a callout over the one picked and over the first few HiGHS is solving (all of them would make
  // every lane tall); the others say what they are doing in their line below
  const callout = selected || autoCallout;
  const n = prog?.checkpoints?.length || 0;
  const at = (k) => climb + ((1 - climb) * k) / Math.max(1, n);
  return (
    <div className={`arena-lane ${pos.phase} ${selected ? "selected" : ""} ${callout ? "has-callout" : ""}`} data-testid={`arena-lane-${rider.id}`} data-phase={pos.phase}>
      <button type="button" className="arena-lane-label" onClick={() => onPick(selected ? null : rider.id)} title={`${rider.scenario.basis} Click to show or hide this rider's solves.`}>
        <b style={{ "--rider": rider.scenario.color }}>{rider.site.id}</b>
        <span><strong>{rider.site.name}</strong><em style={{ color: rider.scenario.color }}>{rider.scenario.name}</em></span>
      </button>
      <div className="arena-lane-track">
        {(prog?.checkpoints || []).map((c, i) => (
          <span key={c.band.id} className={`arena-mark ${c.status}`} style={{ left: `${at(i + 1) * 100}%` }}
            title={c.status === "reached" ? `${A.bandLabel(c.band)}: quote ${rs(c.plan.quote)}` : c.status === "out" ? `${A.bandLabel(c.band)}: needs ${rs(c.closest)}` : A.bandLabel(c.band)}>
            {c.status === "reached" ? <Check size={10} /> : c.status === "out" && (i === 0 || prog.checkpoints[i - 1].status !== "out") ? <X size={10} /> : c.status === "sizing" ? <Wrench size={10} /> : null}
          </span>
        ))}
        <div className="arena-rider" style={{ left: `calc(${Math.min(1, Math.max(0, pos.x)) * 100}% - ${pos.x > 0.9 ? 46 : 23}px)`, color: rider.scenario.color }}>
          <BikeRider color={rider.scenario.color} letter={rider.site.id} phase={pos.phase} />
          {pos.phase === "refuel" && <Wrench size={13} className="arena-pit" />}
          {pos.phase === "finish" && <Trophy size={14} className="arena-trophy" />}
          {pos.phase === "out" && <Flag size={12} className="arena-outflag" />}
          {callout && <Callout rider={rider} prog={prog} race={race} x={pos.x} now={now} />}
        </div>
      </div>
      <div className="arena-lane-doing" data-testid={`arena-doing-${rider.id}`}>{pos.doing}</div>
    </div>
  );
}

// ---------------------------------------------------------------- setup

function Questions({ arena, onAnswer }) {
  return (
    <div className="arena-questions">
      {A.questionsFor(arena).filter((q) => !(arena.mode === "agentic" && q.id === "levers")).map((q, qi) => (
        <fieldset key={q.id} className={`arena-question ${arena.answers[q.id] ? "answered" : ""}`} data-testid={`arena-q-${q.id}`}>
          <legend><span>{qi + 1}</span>{q.title}</legend>
          {q.options.map((o) => (
            <label key={o.id} className={`arena-option ${arena.answers[q.id] === o.id ? "on" : ""}`}>
              <input type="radio" name={`arena-${q.id}`} checked={arena.answers[q.id] === o.id} onChange={() => onAnswer(q.id, o.id)} data-testid={`arena-q-${q.id}-${o.id}`} />
              <strong>{o.label}</strong>
              <small>{o.detail}</small>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

function ProfilePick({ site, kind, library, onChange, own }) {
  const p = site[kind];
  const items = library?.[kind] || [];
  const value = p.source === "library" ? (p.id ? `id:${p.id}` : `seed:${p.seedKey}`) : "typical";
  const choose = (v) => {
    if (v === "typical") return onChange({ source: "typical", name: `Typical Indian ${kind} shape`, cuf: p.cuf || (kind === "solar" ? 0.26 : 0.32) });
    const item = items.find((x) => `id:${x.id}` === v || (x.seed_key && `seed:${x.seed_key}` === v));
    if (item) onChange({ source: "library", id: item.id, seedKey: item.seed_key || undefined, name: item.name, cuf: Number(item.cuf) || p.cuf });
  };
  const known = value === "typical" || items.some((x) => `id:${x.id}` === value || (x.seed_key && `seed:${x.seed_key}` === value));
  return (
    <div className="arena-profile">
      <select value={p.source === "library" && !p.id && !p.seedKey ? "" : value} onChange={(e) => choose(e.target.value)} data-testid={`arena-site-${site.id}-${kind}`}>
        {own && p.source === "library" && !p.id && !p.seedKey && <option value="">Pick a {kind} profile…</option>}
        {!known && p.source === "library" && (p.id || p.seedKey) && <option value={value}>{p.name}</option>}
        <option value="typical">Typical {kind} shape (at the CUF)</option>
        {items.map((x) => <option key={x.id} value={x.seed_key ? `seed:${x.seed_key}` : `id:${x.id}`}>{x.name} · CUF {pct(Number(x.cuf), 1)}{x.quality === "suspect" ? " · suspect" : ""}</option>)}
      </select>
      <label className="arena-inline">CUF <Num value={p.cuf} pct step={0.001} width={70} onChange={(v) => onChange({ ...p, cuf: v })} testid={`arena-site-${site.id}-${kind}-cuf`} /> %</label>
    </div>
  );
}

function Sites({ arena, setArena, library, own }) {
  const update = (id, patch) => setArena((a) => ({ ...a, sites: a.sites.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const add = () => setArena((a) => {
    const id = "ABCDEF".split("").find((l) => !a.sites.some((s) => s.id === l));
    if (!id) return a;
    return { ...a, sites: [...a.sites, { id, name: `Site ${id}`, on: true, solar: { source: "typical", name: "Typical Indian solar shape", cuf: 0.26 }, wind: { source: "typical", name: "Typical Indian wind shape", cuf: 0.32 } }] };
  });
  return (
    <div className="arena-table-wrap">
      <table className="arena-table" data-testid="arena-sites">
        <thead><tr><th /><th>Site</th><th>Solar profile</th>{!arena.noWind && <th>Wind profile</th>}<th /></tr></thead>
        <tbody>
          {arena.sites.map((s) => (
            <tr key={s.id} className={s.on === false ? "off" : ""}>
              <td><input type="checkbox" checked={s.on !== false} onChange={(e) => update(s.id, { on: e.target.checked })} aria-label={`Race ${s.name}`} /></td>
              <td><b className="arena-site-id">{s.id}</b><input className="arena-text" value={s.name} onChange={(e) => update(s.id, { name: e.target.value })} data-testid={`arena-site-${s.id}-name`} /></td>
              <td><ProfilePick site={s} kind="solar" library={library} own={own} onChange={(p) => update(s.id, { solar: p })} /></td>
              {!arena.noWind && <td><ProfilePick site={s} kind="wind" library={library} own={own} onChange={(p) => update(s.id, { wind: p })} /></td>}
              <td>{arena.sites.length > 1 && <button type="button" className="icon-btn" onClick={() => setArena((a) => ({ ...a, sites: a.sites.filter((x) => x.id !== s.id) }))} aria-label={`Remove ${s.name}`}><Trash2 size={13} /></button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {arena.sites.length < 6 && <button type="button" className="secondary arena-add" onClick={add}><Plus size={13} /> Add a site</button>}
      <p className="rtc-note">A library profile is scaled to the CUF entered (as on the Design step). {own ? "Upload a site's profile on the Design step (Hourly profile › Upload, then Save to library): it is listed here." : "These three are TenderOS's own; pick “Yes: our sites' profiles” above to use yours."}</p>
    </div>
  );
}

function Scenarios({ arena, setArena }) {
  const update = (id, patch) => setArena((a) => ({ ...a, scenarios: a.scenarios.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  return (
    <div className="arena-table-wrap">
      <table className="arena-table arena-scen" data-testid="arena-scenarios">
        <thead>
          <tr>
            <th />
            {arena.scenarios.map((s) => (
              <th key={s.id} className={s.on ? "" : "off"}>
                <label className="arena-scen-head" style={{ "--rider": s.color }}>
                  <input type="checkbox" checked={Boolean(s.on)} onChange={(e) => update(s.id, { on: e.target.checked })} data-testid={`arena-scen-${s.id}`} />
                  <i />{s.name}
                </label>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {A.scenarioFields(arena).map((f) => (
            <tr key={f.key}>
              <th>{f.label} <small>{f.unit}</small></th>
              {arena.scenarios.map((s) => (
                <td key={s.id} className={s.on ? "" : "off"}><Num value={s[f.key]} pct={Boolean(f.pct)} step={f.step} width={74} onChange={(v) => update(s.id, { [f.key]: v })} testid={`arena-scen-${s.id}-${f.key}`} /></td>
              ))}
            </tr>
          ))}
          <tr className="arena-basis">
            <th>Basis</th>
            {arena.scenarios.map((s) => <td key={s.id}><small>{arena.noWind ? A.noWindWords(s.basis) : s.basis}</small></td>)}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** An agent's four picks as its flag: site, design, prices, financing. */
function AgentFlag({ row, names }) {
  const parts = [names.site[row.site], names.design[row.design], names.prices[row.prices], names.finance[row.finance]];
  return <span className="agent-flag">{G.GALAXIES.map((g, i) => <i key={g.id} style={{ "--g": g.color }} title={`${g.name}: ${parts[i]}`}>{parts[i]}</i>)}</span>;
}

/** How riders are made: one per site and scenario, or the agents a screen picks. */
function ModeSwitch({ arena, setArena }) {
  const set = (mode) => setArena((a) => ({ ...a, mode }));
  return (
    <div className="arena-modes" role="radiogroup" aria-label="How the riders are made">
      <button type="button" role="radio" aria-checked={arena.mode !== "agentic"} className={arena.mode !== "agentic" ? "on" : ""} onClick={() => set("riders")} data-testid="arena-mode-riders">
        <Users size={16} /><span><strong>Sites × scenarios</strong><small>One rider for each site on each scenario. They may also change the financing on the way.</small></span>
      </button>
      <button type="button" role="radio" aria-checked={arena.mode === "agentic"} className={arena.mode === "agentic" ? "on" : ""} onClick={() => set("agentic")} data-testid="arena-mode-agentic">
        <Sparkles size={16} /><span><strong>Agentic bidding</strong><small>Every combination of a site, a design, prices and financing is an agent. All are screened in about a minute; the {G.AGENTS} most likely to reach the target tariff race.</small></span>
      </button>
    </div>
  );
}

/** Agentic bidding's setup: the four groups of choices, the screen, and the agents it picked. */
function Agentic({ arena, setArena, screen }) {
  const g = G.galaxyChoices(arena);
  const pool = G.agentPool(arena).length;
  const target = G.targetOf(arena);
  const cal = G.calibrationOf(arena);
  const sc = arena.agentic?.screen;
  const names = { site: Object.fromEntries(g.site.map((x) => [x.id, x.name])), design: Object.fromEntries(g.design.map((x) => [x.id, x.name])), prices: Object.fromEntries(g.prices.map((x) => [x.id, `${x.name} prices`])), finance: Object.fromEntries(g.finance.map((x) => [x.id, `${x.name} finance`])) };
  const toggle = (group, id, was) => setArena((a) => ({ ...a, agentic: { ...a.agentic, picks: { ...a.agentic.picks, [group]: { ...a.agentic.picks[group], [id]: !was } } } }));
  const picked = sc ? sc.rows.filter((r) => r.picked) : [];
  const rest = sc ? sc.rows.filter((r) => !r.picked) : [];
  const issues = G.agenticIssues(arena);
  const runs = G.screenRuns(arena, null);
  return (
    <div className="agentic" data-testid="agentic">
      <div className="agentic-galaxies">
        {G.GALAXIES.map((gal) => (
          <fieldset key={gal.id} style={{ "--g": gal.color }} data-testid={`agentic-galaxy-${gal.id}`}>
            <legend><i />{gal.name}</legend>
            <p>{gal.what}</p>
            {g[gal.id].map((c) => (
              <label key={c.id} className={c.on ? "on" : ""}>
                <input type="checkbox" checked={c.on} onChange={() => toggle(gal.id, c.id, c.on)} data-testid={`agentic-pick-${gal.id}-${c.id}`} />
                <span><strong>{c.name}</strong><small>{c.detail}</small></span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <p className="agentic-count"><strong data-testid="agentic-pool">{pool}</strong> agents: {g.site.filter((x) => x.on).length} sites × {g.design.filter((x) => x.on).length} designs × {g.prices.filter((x) => x.on).length} sets of prices × {g.finance.filter((x) => x.on).length} sets of financing. One pick from each group is one agent: one bid to try. The target is <strong>{rs(target)}</strong>/kWh, the bottom of the cheapest band above.</p>
      <div className="agentic-screenbar">
        {screen.screening ? (
          <>
            <div className="agentic-progress" role="progressbar" aria-valuemin={0} aria-valuemax={screen.screening.total} aria-valuenow={screen.screening.done} data-testid="agentic-progress"><i style={{ width: `${Math.min(100, (screen.screening.done / Math.max(1, screen.screening.total)) * 100)}%` }} /></div>
            <span>Screening {pool} agents with the instant model: {screen.screening.done} of {screen.screening.total} plants tried</span>
            <button type="button" onClick={screen.cancel} data-testid="agentic-cancel"><Square size={13} /> Stop</button>
          </>
        ) : (
          <>
            <button type="button" className="primary" disabled={issues.length > 0 || pool === 0} onClick={screen.run} data-testid="agentic-screen"><ScanSearch size={15} /> {sc ? "Screen again" : `Screen the ${pool} agents`}</button>
            <span>About {duration(runs * 0.062)} in this browser: {runs} plants tried with the instant model, no optimiser run.</span>
          </>
        )}
      </div>
      {issues.length > 0 && <ul className="arena-issues">{issues.map((x) => <li key={x}>{x}</li>)}</ul>}
      {screen.error && <div className="alert" role="alert">{screen.error}</div>}
      {sc && (
        <>
          {screen.stale && <div className="alert" role="status" data-testid="agentic-stale">The setup or the bid changed since this screen. Screen again before the race.</div>}
          <p className="rtc-note" data-testid="agentic-summary">Screened {sc.rows.length} agents in {duration(sc.seconds)}. The {picked.length} with the best chance of {rs(sc.target)} go to the optimiser{picked.length ? `: from ${G.chanceWords(picked[0].chance)} down to ${G.chanceWords(picked[picked.length - 1].chance)}` : ""}.{rest.some((r) => r.estimate === null) ? ` ${rest.filter((r) => r.estimate === null).length} had no plant that meets the tender.` : ""}</p>
          <div className="arena-table-wrap">
            <table className="arena-table agentic-table" data-testid="agentic-picked">
              <thead><tr><th>#</th><th>Agent: site, design, prices, financing</th><th className="num">Instant model</th><th className="num">Expected from HiGHS</th><th>Chance of {rs(sc.target)}</th></tr></thead>
              <tbody>
                {picked.map((r) => (
                  <tr key={r.id} data-testid={`agentic-row-${r.rank}`}>
                    <td>{r.rank}</td>
                    <td><AgentFlag row={r} names={names} /></td>
                    <td className="num">{rs(r.estimate)}</td>
                    <td className="num">{rs(r.expected)}</td>
                    <td><span className="agentic-chance"><i style={{ width: `${Math.round(r.chance * 100)}%` }} /><b>{G.chanceWords(r.chance)}</b></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rest.length > 0 && (
            <details className="agentic-rest">
              <summary>The other {rest.length} agents, not raced</summary>
              <div className="arena-table-wrap">
                <table className="arena-table agentic-table">
                  <tbody>
                    {rest.map((r) => (
                      <tr key={r.id}><td>{r.rank}</td><td><AgentFlag row={r} names={names} /></td><td className="num">{r.estimate === null ? "no plant meets the tender" : rs(r.estimate)}</td><td className="num">{rs(r.expected)}</td><td>{G.chanceWords(r.chance)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </>
      )}
      <p className="rtc-note" data-testid="agentic-calibration">The screen is an estimate, not a result. The instant model dispatches by rule and does not optimise; HiGHS has come out {rs(Math.abs(cal.bias))} {cal.bias >= 0 ? "above" : "below"} it, give or take {rs(cal.sigma)} ({cal.source === "race" ? `measured on ${cal.n} agents of your last race` : `TenderOS's measurement on ${cal.n} benchmark agents; your first race replaces it with your own`}). The chance is the probability that HiGHS's tariff is at or under the target on that basis. Only the race decides what an agent reaches.</p>
    </div>
  );
}

/** After an agentic race: what the screen said of each agent against what HiGHS found. */
function ScreenCheck({ race, riders, progress }) {
  const rows = riders.map((r) => ({ rider: r, actual: progress[r.id]?.steps?.find((st) => st.type === "required")?.tariff ?? null })).filter((x) => x.rider.screen);
  const have = rows.filter((x) => Number.isFinite(x.actual));
  if (!have.length) return null;
  const cal = G.calibrationFrom(have.map((x) => ({ estimate: x.rider.screen.estimate, actual: x.actual })), race.calibration);
  const reached = have.filter((x) => x.actual <= race.target + 1e-9).length;
  return (
    <Section index="9.3" title="The screen against the optimiser" note={`${reached} of ${have.length} agents sized so far need ${rs(race.target)} or less`}>
      <div className="arena-table-wrap">
        <table className="arena-table agentic-table" data-testid="agentic-check">
          <thead><tr><th>#</th><th>Agent</th><th className="num">Instant model</th><th className="num">Chance given</th><th className="num">HiGHS needs</th><th className="num">Difference</th><th>At {rs(race.target)}</th></tr></thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.rider.id}>
                <td>{x.rider.screen.rank}</td><td>{x.rider.site.name} · {x.rider.scenario.name}</td>
                <td className="num">{rs(x.rider.screen.estimate)}</td><td className="num">{G.chanceWords(x.rider.screen.chance)}</td>
                <td className="num">{Number.isFinite(x.actual) ? rs(x.actual, 3) : "sizing…"}</td>
                <td className="num">{Number.isFinite(x.actual) ? `${x.actual - x.rider.screen.estimate >= 0 ? "+" : "−"}${Math.abs(x.actual - x.rider.screen.estimate).toFixed(2)}` : ""}</td>
                <td>{Number.isFinite(x.actual) ? (x.actual <= race.target + 1e-9 ? <span className="agentic-yes"><Check size={13} /> reached</span> : <span className="agentic-no">stops at {rs(x.actual)}</span>) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="rtc-note" data-testid="agentic-learned">On these {have.length} agents HiGHS came out {rs(Math.abs(cal.bias))} {cal.bias >= 0 ? "above" : "below"} the instant model, give or take {rs(cal.sigma)}. The next screen uses this in place of {rs(Math.abs(race.calibration.bias))} and {rs(race.calibration.sigma)}.</p>
    </Section>
  );
}

function Setup({ arena, setArena, onAnswer, library, prices, onStart, starting, error, engine, screen }) {
  const agentic = arena.mode === "agentic";
  const picked = agentic ? G.pickedRiders(arena) : [];
  const issues = [...A.arenaIssues(arena), ...(agentic ? [...G.agenticIssues(arena), ...(!arena.agentic?.screen ? ["Screen the agents: the race takes the ones it picks"] : screen.stale ? ["Screen the agents again: the setup or the bid changed"] : [])] : [])];
  const riders = agentic ? picked.length : A.ridersOf(arena).length;
  const runs = agentic ? riders : A.maxRuns(arena);
  const finance = A.financingAllowed(arena) && !agentic;
  const bandCount = A.bandsOf(arena.bands).length;
  const together = Math.min(riders, engine.parallel);
  const effort = A.effortWords(runs, arena.analystDaysPerRun);
  const answered = A.QUESTIONS.every((q) => arena.answers[q.id] || (agentic && q.id === "levers"));
  return (
    <>
      {!arena.noWind && <ModeSwitch arena={arena} setArena={setArena} />}
      <Section index="9.1" title={agentic ? "Three questions first" : "Four questions first"} note="They decide what the agents may do and how the results read">
        <Questions arena={arena} onAnswer={onAnswer} />
        {arena.answers.hurdles === "own" && (
          <div className="arena-row" data-testid="arena-own-hurdles">
            <label className="arena-inline">Equity IRR at least <Num value={arena.hurdles.equityIrr} pct step={0.0025} onChange={(v) => setArena((a) => ({ ...a, hurdles: { ...a.hurdles, equityIrr: v } }))} testid="arena-hurdle-irr" /> %</label>
            <label className="arena-inline">Lowest annual DSCR at least <Num value={arena.hurdles.minDscr} step={0.01} onChange={(v) => setArena((a) => ({ ...a, hurdles: { ...a.hurdles, minDscr: v } }))} testid="arena-hurdle-dscr" /></label>
          </div>
        )}
      </Section>

      {answered && (
        <>
          <Section index="9.2" title="Sites" note={arena.answers.profiles === "own" ? `Your sites' ${arena.noWind ? "solar profiles" : "solar and wind profiles"} from the library` : "TenderOS's three sites; names and CUFs can be changed"}>
            <Sites arena={arena} setArena={setArena} library={library} own={arena.answers.profiles === "own"} />
          </Section>
          <Section index="9.3" title="Scenarios" note={agentic ? "Each scenario gives the agents a set of prices and a set of financing terms; an agent may take its prices from one and its financing from another" : "Each rider takes one site and one scenario: its equipment prices and the lending terms it starts from"}>
            <Scenarios arena={arena} setArena={setArena} />
          </Section>
          <Section index="9.4" title="Tariff bands and limits" note="Riders meet the bands dearest first; the finish line is past the cheapest">
            <div className="arena-row">
              <label className="arena-inline">Cheapest band from ₹<Num value={arena.bands.from} step={0.05} onChange={(v) => setArena((a) => ({ ...a, bands: { ...a.bands, from: v } }))} testid="arena-band-from" /></label>
              <label className="arena-inline">each ₹<Num value={arena.bands.step} step={0.05} width={64} onChange={(v) => setArena((a) => ({ ...a, bands: { ...a.bands, step: v } }))} testid="arena-band-step" /> wide</label>
              <label className="arena-inline"><Num value={arena.bands.count} step={1} min={1} max={8} width={56} onChange={(v) => setArena((a) => ({ ...a, bands: { ...a.bands, count: v } }))} testid="arena-band-count" /> bands</label>
            </div>
            <div className="arena-bandchips">{A.bandsOf(arena.bands).map((b) => <span key={b.id}>{A.bandLabel(b)}</span>)}</div>
            {finance && (
              <div className="arena-row" data-testid="arena-limits">
                <span className="arena-row-title">How far the agents may take the financing:</span>
                <label className="arena-inline">debt up to <Num value={arena.limits.debtFraction} pct step={0.01} width={64} onChange={(v) => setArena((a) => ({ ...a, limits: { ...a.limits, debtFraction: v } }))} testid="arena-limit-debt" /> %</label>
                <label className="arena-inline">loan up to <Num value={arena.limits.tenorYears} step={1} width={56} onChange={(v) => setArena((a) => ({ ...a, limits: { ...a.limits, tenorYears: v } }))} testid="arena-limit-tenor" /> years</label>
                <label className="arena-inline">interest down to <Num value={arena.limits.interestRate} pct step={0.0025} width={64} onChange={(v) => setArena((a) => ({ ...a, limits: { ...a.limits, interestRate: v } }))} testid="arena-limit-rate" /> %</label>
              </div>
            )}
            <p className="rtc-note">A band is reached when the plant earns {pct(A.hurdlesOf(arena).equityIrr, 1)} equity IRR with its lowest annual DSCR at {A.hurdlesOf(arena).minDscr.toFixed(2)} or more at a tariff inside it. {finance ? "A rider that cannot reach a band on its financing looks for the least stretch of debt, tenor and rate that gets it there, then HiGHS re-sizes the plant on that financing before the band counts." : "The agents keep each scenario's financing: a rider's single HiGHS plant reaches the bands its tariff allows."} Everything else (the tender's rules, the contracted MW, the PPA date, O&M, tax) is this tab's bid.</p>
          </Section>
          {agentic && (
            <Section index="9.5" title="Agents" note={`Every combination is screened; the ${G.AGENTS} most likely to reach the target go to the optimiser`}>
              <Agentic arena={arena} setArena={setArena} screen={screen} />
            </Section>
          )}
        </>
      )}

      <Section index={answered ? (agentic ? "9.6" : "9.5") : "9.2"} title="Start the race">
        <div className="arena-startbox">
          <div className="arena-startstats">
            <div><small>{agentic ? "Agents" : "Riders"}</small><strong data-testid="arena-riders">{riders}</strong><em>{agentic ? `the best of ${arena.agentic?.screen?.rows.length ?? G.agentPool(arena).length} screened` : `${arena.sites.filter((s) => s.on !== false).length} sites × ${arena.scenarios.filter((s) => s.on).length} scenarios`}</em></div>
            <div><small>HiGHS runs</small><strong data-testid="arena-max-runs">{finance ? `up to ${runs}` : runs}</strong><em>{finance ? `${riders} plants, up to one re-size per rider and band` : "one plant per rider"}</em></div>
            <div><small>On this engine</small><strong data-testid="arena-time-estimate">{finance ? `${duration(A.raceSeconds(riders, 1, engine))}–${duration(A.raceSeconds(riders, 1 + bandCount, engine))}` : `about ${duration(A.raceSeconds(riders, 1, engine))}`}</strong>
              <em data-testid="arena-parallel">{together >= riders ? `all ${riders} riders start together` : `${together} riders solve at a time`} on {engine.cpus} cores</em></div>
            <div className="arena-analyst"><small>{effort.title}</small><strong data-testid="arena-effort-runs">{finance ? "up to " : ""}{effort.headline}</strong>
              <em>by hand at <Num value={arena.analystDaysPerRun} step={0.5} width={48} onChange={(v) => setArena((a) => ({ ...a, analystDaysPerRun: Math.max(0.25, v) }))} testid="arena-analyst-days" /> analyst-days a plant: about <span data-testid="arena-analyst-months">{nf(effort.months, 1)}</span> months</em></div>
          </div>
          <p className="rtc-note" data-testid="arena-effort">{effort.detail}</p>
          {issues.length > 0 && <ul className="arena-issues" data-testid="arena-issues">{issues.slice(0, 6).map((x) => <li key={x}>{x}</li>)}</ul>}
          {error && <div className="alert" role="alert">{error}</div>}
          <button type="button" className="primary arena-go" disabled={issues.length > 0 || starting || !prices} onClick={onStart} data-testid="arena-start">
            {starting ? <Loader2 size={15} className="spin" /> : <Play size={15} />} {starting ? "Riders to the start line…" : !prices ? "Loading the market prices…" : `Start the race: ${riders} ${agentic ? "agents" : "riders"}`}
          </button>
        </div>
      </Section>
    </>
  );
}

// ---------------------------------------------------------------- race and results

function Scoreboard({ race, riders, progress, onStop, onNew, now, engine }) {
  const runs = Object.values(race.runs);
  const done = runs.filter((r) => r.status === "done").length;
  const solving = runs.filter((r) => r.status === "running").length;
  const queued = runs.filter((r) => r.status === "queued").length;
  const end = race.finishedAt || race.stoppedAt;
  const elapsed = ((end ? Date.parse(end) : now) - Date.parse(race.startedAt)) / 1000;
  const eta = A.raceEta(race.runs, now, engine);
  const finished = riders.filter((r) => progress[r.id]?.checkpoints?.length && progress[r.id].checkpoints.every((c) => c.status === "reached")).length;
  const effort = A.effortWords(done, race.analystDaysPerRun || 2);
  return (
    <div className="arena-score" data-testid="arena-score">
      <div><small><Timer size={12} /> Race time</small><strong data-testid="arena-elapsed">{duration(elapsed)}</strong><em>{end ? (race.finishedAt ? "finished" : "stopped") : `≈ ${duration(eta)} for the runs queued`}</em></div>
      <div><small>HiGHS runs back</small><strong data-testid="arena-runs-done">{done} / {runs.length}</strong><em>{solving} solving, {queued} waiting{race.levers === "financing" && !end ? "; riders may ask for more" : ""}</em></div>
      <div><small><Trophy size={12} /> Over the finish</small><strong>{finished} / {riders.length}</strong><em>every band reached</em></div>
      <div className="arena-analyst" title={effort.detail}><small><Users size={12} /> {effort.title}</small><strong data-testid="arena-analyst">{effort.headline}</strong><em>by hand at {race.analystDaysPerRun || 2} analyst-days a plant: about {nf(effort.months, 1)} months</em></div>
      <div className="arena-score-actions">
        {!end && <button type="button" className="secondary" onClick={onStop} data-testid="arena-stop"><Square size={13} /> Stop</button>}
        <button type="button" className="secondary" onClick={onNew} data-testid="arena-new"><RotateCcw size={13} /> {end ? "New race" : "Back to setup"}</button>
      </div>
    </div>
  );
}

function Track({ race, riders, progress, selected, onPick, now, engine }) {
  const climb = 0.32;
  // the riders HiGHS is solving now: the bikes climb against the time a sizing takes with that many
  // sharing the cores; the first few get a callout by themselves
  const running = riders.filter((r) => Object.entries(race.runs).some(([k, x]) => k.startsWith(`${r.id}|`) && x.status === "running"));
  const active = Object.values(race.runs).filter((x) => x.status === "running").length;
  const expectedS = A.solveSeconds(Math.max(1, active), engine);
  const autoCallouts = new Set(running.slice(0, AUTO_CALLOUTS).map((r) => r.id));
  const bands = A.bandsOf(race.bands);
  const n = bands.length;
  const at = (k) => climb + ((1 - climb) * k) / n;
  return (
    <div className="arena-track" data-testid="arena-track">
      <div className="arena-track-head">
        <span />
        <div className="arena-track-zones">
          <span className="arena-zone-climb" style={{ width: `${climb * 100}%` }}>HiGHS climb: size the plant</span>
          {bands.map((b, i) => (
            <span key={b.id} className={`arena-flag ${i === n - 1 ? "finish" : ""}`} style={{ left: `${at(i + 1) * 100}%` }}>
              {i === n - 1 ? <Flag size={11} /> : null}{A.bandLabel(b)}
            </span>
          ))}
        </div>
      </div>
      <div className="arena-lanes" style={{ "--climb": `${climb * 100}%` }}>
        <div className="arena-lines" aria-hidden="true">
          {bands.map((b, i) => <i key={b.id} className={i === n - 1 ? "finish" : ""} style={{ left: `${at(i + 1) * 100}%` }} />)}
        </div>
        {riders.map((r) => (
          <Lane key={r.id} rider={r} prog={progress[r.id]} run={race.runs[`${r.id}|design`]} climb={climb} onPick={onPick} selected={selected === r.id} race={race} now={now}
            expectedS={expectedS} autoCallout={!selected && autoCallouts.has(r.id)} />
        ))}
      </div>
    </div>
  );
}

function Commentary({ events }) {
  return (
    <ol className="arena-feed" data-testid="arena-feed" aria-live="polite">
      {(events || []).slice(0, 40).map((e, i) => (
        <li key={`${e.at}-${i}`} className={e.kind}>
          <time>{new Date(e.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time>
          <span>{e.text}</span>
        </li>
      ))}
    </ol>
  );
}

function StretchBars({ plan }) {
  return (
    <div className="arena-stretch">
      {A.SCENARIO_FIELDS.filter((f) => f.key in plan.stretch.parts).map((f) => {
        const v = plan.stretch.parts[f.key] || 0;
        return (
          <div key={f.key} className="arena-stretch-row">
            <span>{f.label}</span>
            <div className="arena-stretch-bar"><i className={v < 0 ? "neg" : ""} style={{ width: `${Math.min(100, Math.abs(v) * 100)}%` }} /></div>
            <b>{Math.round(v * 100)}</b>
          </div>
        );
      })}
    </div>
  );
}

function PlanCard({ rider, plan, band, race, onOpen }) {
  const cfo = race.reader === "cfo";
  const s = plan.lp.sizes || {};
  const at = plan.at || {};
  return (
    <div className="arena-plan" data-testid="arena-plan" style={{ "--rider": rider.scenario.color }}>
      <header>
        <div>
          <small>{A.bandLabel(band)} · {rider.site.name} · <span style={{ color: rider.scenario.color }}>{rider.scenario.name}</span></small>
          <h3>Quote {rs(plan.quote)}/kWh <em>needs {rs(plan.required, 3)} · stretch {plan.stretch.index}/100 ({A.stretchWords(plan.stretch)})</em></h3>
        </div>
        <button type="button" className="primary" onClick={() => onOpen(rider, plan)} data-testid="arena-open-plan">Open this plan in the bid <ArrowRight size={13} /></button>
      </header>
      <p className="arena-plan-words" data-testid="arena-plan-words">{A.planWords(rider, plan, race.hurdles)}</p>
      <div className="arena-plan-grid">
        <div><small>Solar</small><strong>{nf(s.solarMw, 0)} MW</strong></div>
        {(s.windMw || 0) > 0.5 && <div><small>Wind</small><strong>{nf(s.windMw, 0)} MW</strong></div>}
        <div><small>Storage</small><strong>{nf(s.bessMw, 0)} MW / {nf(s.bessMwh, 0)} MWh</strong></div>
        <div><small>Equity IRR at the quote</small><strong>{pct(at.equityIrr)}</strong></div>
        <div><small>Lowest DSCR</small><strong>{Number.isFinite(at.minDscr) ? at.minDscr.toFixed(2) : "–"}</strong></div>
        {cfo && <div><small>Project IRR</small><strong>{pct(at.projectIrr)}</strong></div>}
        {cfo && <div><small>Average DSCR</small><strong>{Number.isFinite(at.avgDscr) ? at.avgDscr.toFixed(2) : "–"}</strong></div>}
        {cfo && <div><small>Project cost</small><strong>₹{nf(at.capexCr, 0)} cr</strong></div>}
        {cfo && <div><small>Debt / equity</small><strong>₹{nf(at.debtCr, 0)} / {nf(at.equityCr, 0)} cr</strong></div>}
        {cfo && <div><small>Financing</small><strong>{pct(plan.fin?.debtFraction ?? rider.scenario.debtFraction, 0)} debt, {plan.fin?.tenorYears ?? rider.scenario.tenorYears} y, {pct(plan.fin?.interestRate ?? rider.scenario.interestRate, 2)}</strong></div>}
      </div>
      {plan.changed.length > 0 && (
        <p className="arena-plan-changes">Financing the agent changed: {plan.changed.map((c) => `${c.label} ${c.key === "tenorYears" ? `${c.from} → ${c.to} years` : `${pct(c.from, 2)} → ${pct(c.to, 2)}`}`).join("; ")}.</p>
      )}
      {cfo && <><h4>Stretch by assumption (0 Base, 100 the most favourable allowed, below 0 dearer than Base)</h4><StretchBars plan={plan} /></>}
    </div>
  );
}

function Results({ race, riders, progress, onOpen, selectedCell, setSelectedCell }) {
  const rows = useMemo(() => A.standings(progress, riders), [progress, riders]);
  const [busy, setBusy] = useState(false);
  const sites = race.sites;
  if (!rows.length) return null;
  const pick = selectedCell && rows.find((r) => r.band.id === selectedCell.band)?.plans.find((p) => p.rider.id === selectedCell.rider);
  const first = rows.find((r) => r.plans.length);
  const shown = pick ? { ...pick, band: rows.find((r) => r.band.id === selectedCell.band).band } : first ? { ...first.plans[0], band: first.band } : null;
  const done = Boolean(race.finishedAt || race.stoppedAt);
  async function download() {
    setBusy(true);
    try {
      const ExcelJS = (await import("exceljs/dist/exceljs.min.js")).default;
      const wb = buildArenaWorkbook(ExcelJS, { race, riders, progress });
      const blob = new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = arenaFileName(race);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (err) {
      window.alert(`The workbook could not be written: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section index="9.2" title="Results: the most feasible plan per band" note={`Least stretch first; ${race.reader === "cfo" ? "finance detail shown" : "bid manager's view"}`}>
      <div className="arena-results-actions">
        <button type="button" className="secondary" onClick={download} disabled={busy} data-testid="arena-download" title="Every plan, every miss and the assumptions each rider raced on, as an Excel workbook">
          {busy ? <Loader2 size={13} className="spin" /> : <Download size={13} />} Download the results (Excel)
        </button>
        {!done && <small>The race is still running: the file holds the bands decided so far.</small>}
      </div>
      <div className="arena-table-wrap">
        <table className="arena-table arena-matrix" data-testid="arena-matrix">
          <thead><tr><th>Tariff band</th>{sites.map((s) => <th key={s.id}><b className="arena-site-id">{s.id}</b> {s.name}</th>)}</tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.band.id}>
                <th>{A.bandLabel(row.band)}</th>
                {sites.map((s) => {
                  const best = row.plans.find((p) => p.rider.site.id === s.id);
                  const isTop = best && row.plans[0] === best;
                  const on = selectedCell && selectedCell.band === row.band.id && best && selectedCell.rider === best.rider.id;
                  if (!best) {
                    const miss = riders.filter((r) => r.site.id === s.id).map((r) => progress[r.id]?.checkpoints?.find((c) => c.band.id === row.band.id)).filter((c) => c?.status === "out").map((c) => c.closest).sort((a, b) => a - b)[0];
                    return <td key={s.id} className="miss">{Number.isFinite(miss) ? <>out · needs {rs(miss)}</> : "–"}</td>;
                  }
                  return (
                    <td key={s.id} className={`hit ${isTop ? "top" : ""} ${on ? "on" : ""}`}>
                      <button type="button" onClick={() => setSelectedCell({ band: row.band.id, rider: best.rider.id })} data-testid={`arena-cell-${row.band.id}-${s.id}`} style={{ "--rider": best.rider.scenario.color }}>
                        <i />{best.rider.scenario.name}<b>{rs(best.plan.quote)}</b><small>stretch {best.plan.stretch.index}{isTop ? " · best" : ""}</small>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="arena-bandwords" data-testid="arena-bandwords">
        {rows.map((row) => <li key={row.band.id}>{A.bandWords(row, race.hurdles, race.levers === "financing")}</li>)}
      </ul>
      {shown && <PlanCard rider={shown.rider} plan={shown.plan} band={shown.band} race={race} onOpen={onOpen} />}
    </Section>
  );
}

// ---------------------------------------------------------------- the step

export default function ArenaStep({ arenaRace, prices, onOpenPlan }) {
  const { arena, setArena, race, riders, progress, error, starting, start, stop, clearRace, planBid, engine, screening, screenError, screenAgents, cancelScreen, screenStale } = arenaRace;
  const screen = { screening, error: screenError, run: screenAgents, cancel: cancelScreen, stale: screenStale };
  const [library, setLibrary] = useState(null);
  const [selectedRider, setSelectedRider] = useState(null);
  const [selectedCell, setSelectedCell] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [opening, setOpening] = useState("");
  const running = race && !race.finishedAt && !race.stoppedAt;
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  useEffect(() => {
    Promise.all([listProfiles("solar"), listProfiles("wind")]).then(([solar, wind]) => setLibrary({ solar, wind })).catch(() => setLibrary({ solar: [], wind: [] }));
  }, []);

  const onAnswer = (qid, value) => setArena((a) => {
    const next = { ...a, answers: { ...a.answers, [qid]: value } };
    // the sites follow the profiles answer: TenderOS's three, or three of the user's to pick
    if (qid === "profiles" && value !== a.answers.profiles) {
      next.sites = value === "own"
        ? ["A", "B", "C"].map((id) => ({ id, name: `Site ${id}`, on: true, solar: { source: "library", name: "", cuf: 0.27 }, wind: { source: "library", name: "", cuf: 0.32 } }))
        : A.builtinSites(a.noWind);
    }
    return next;
  });

  async function openPlan(rider, plan) {
    if (!window.confirm(`Put this plan in the bid? The bid's design and finance inputs become ${rider.site.name} · ${rider.scenario.name}${plan.changed.length ? " with the financing the agent chose" : ""}, and the sized plant becomes this plan's. The bid forms and letters stay.`)) return;
    setOpening(rider.id);
    try {
      const st = await planBid(rider, plan);
      onOpenPlan(st, plan);
    } catch (err) {
      window.alert(`The plan could not be opened: ${err.message}`);
    } finally {
      setOpening("");
    }
  }

  const done = race && (race.finishedAt || race.stoppedAt);
  // a finished agentic race teaches the next screen: HiGHS's tariff against the instant model's, on its own agents
  useEffect(() => {
    if (!race || race.mode !== "agentic" || !race.finishedAt || arena.agentic?.learnedFrom === race.id) return;
    const pairs = riders.map((r) => ({ estimate: r.screen?.estimate, actual: progress[r.id]?.steps?.find((st) => st.type === "required")?.tariff })).filter((x) => Number.isFinite(x.estimate) && Number.isFinite(x.actual));
    if (pairs.length < riders.length) return;
    setArena((a) => ({ ...a, agentic: { ...a.agentic, calibration: G.calibrationFrom(pairs, G.calibrationOf(a)), learnedFrom: race.id } }));
  }, [race?.id, race?.finishedAt, progress, riders]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="arena" data-testid="arena">
      <div className="arena-intro">
        <div>
          <h2><Flag size={18} /> Arena</h2>
          <p>Each rider is an agent with one site and one scenario. It sizes its plant with HiGHS against this tender's rules (the climb), then rides down the tariff bands from the dearest; it passes a band's flag when the plant earns the hurdle equity IRR with the lowest DSCR above the hurdle at a tariff inside it.{A.financingAllowed(race ? { answers: { levers: race.levers } } : arena) ? " At a band it cannot reach it may stop in the pit, change the financing within your limits, and have HiGHS re-size the plant." : ""} Every number comes from the sizing and the financial model, as on the Size and Financial model steps.</p>
        </div>
      </div>

      {!race && <Setup arena={arena} setArena={setArena} onAnswer={onAnswer} library={library} prices={prices} onStart={start} starting={starting} error={error} engine={engine} screen={screen} />}

      {race && (
        <>
          <Section index="9.1" title={done ? "The race" : "The race is on"} note={`${riders.length} riders · hurdles ${pct(race.hurdles.equityIrr, 1)} equity IRR, DSCR ${race.hurdles.minDscr.toFixed(2)} · ${race.levers === "financing" ? "design and financing" : "design only"}`}>
            <Scoreboard race={race} riders={riders} progress={progress} now={now} engine={engine} onStop={stop} onNew={() => { if (!running || window.confirm("Stop this race and go back to the setup?")) clearRace(); }} />
            {error && <div className="alert" role="alert">{error}</div>}
            <div className="arena-stage">
              <Track race={race} riders={riders} progress={progress} selected={selectedRider} onPick={setSelectedRider} now={now} engine={engine} />
              <Commentary events={race.events} />
            </div>
            {opening && <div className="alert ok" role="status"><Loader2 size={13} className="spin" /> Opening the plan…</div>}
          </Section>
          {race.mode === "agentic" && <ScreenCheck race={race} riders={riders} progress={progress} />}
          {(done || Object.values(progress).some((p) => p.checkpoints?.some((c) => c.status === "reached"))) && (
            <Results race={race} riders={riders} progress={progress} onOpen={openPlan} selectedCell={selectedCell} setSelectedCell={setSelectedCell} />
          )}
        </>
      )}
    </div>
  );
}
