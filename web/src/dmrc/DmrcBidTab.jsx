import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronLeft, CircleDollarSign, ClipboardCheck, FileStack, FolderOpen, Landmark, Layers, ListChecks, RotateCcw, Save, Scale, TrainFront, Users, Zap } from "lucide-react";
import SaveDialog from "../scenarios/SaveDialog";
import BidFileTools from "../cfd/BidFileTools.jsx";
import { scenarioApi } from "../scenarios/client";
import useTeam, { TeamContext } from "../team/useTeam";
import TeamPanel from "../team/TeamPanel";
import { applyAnswer } from "../team/apply";
import { nf } from "../rtc/ui";
import { dsmFor, loadMarketPrices, missingInputs, modelInputs, opsFromLp } from "../bid/model";
import * as E from "../rtc/engine";
import useSizing from "../bid/useSizing";
import SourcesStep from "../bid/SourcesStep";
import SizeStep from "../bid/SizeStep";
import FinanceStep from "../bid/FinanceStep";
import FinanceInputsStep from "../bid/FinanceInputsStep";
import DocumentsView from "../tender/DocumentsView.jsx";
import { DOCUMENTS, RFS, TENDER, dmrcTerms } from "./bidTerms.js";
import { defaultDmrcBidState, fromSaved } from "./bidState.js";
import { TERMS } from "./terms.js";
import { PACK } from "./pack.js";
import DocumentsStep from "./DocumentsStep.jsx";
import ConditionsStep from "./ConditionsStep.jsx";
import BidInputs from "./BidInputs.jsx";
import BidForms, { formIssues, formatsSummary } from "./BidForms.jsx";
import "../seci.css";
import "./dmrc.css";

export const STORAGE_KEY = "tenderos.dmrc.bid.v1";
export const MODULE = "dmrc";

// the steps, each with the team that owns it (docs/enterprise/ARCHITECTURE.md, section 3), as the Peak Solar tab
export const DMRC_STEPS = [
  { id: "documents", title: "Tender & documents", icon: FileStack, color: "#d4ff3f", team: "Tender / Legal" },
  { id: "conditions", title: "Bid conditions", icon: ListChecks, color: "#ff8a5f", team: "Tender / Legal" },
  { id: "bid", title: "Bid inputs", icon: Scale, color: "#4fd1c5", team: "Projects" },
  { id: "sources", title: "Design", icon: Layers, color: "#3fa7d6", team: "Design" },
  { id: "financeInputs", title: "Finance inputs", icon: Landmark, color: "#9ad7a0", team: "Finance" },
  { id: "size", title: "Size", icon: Zap, color: "#f5b83d", team: "Projects" },
  { id: "finance", title: "Financial model", icon: CircleDollarSign, color: "#7ddc9a", team: "Finance" },
  { id: "forms", title: "Bid forms", icon: ClipboardCheck, color: "#a98bff", team: "Tender / Legal" },
];

function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? fromSaved(JSON.parse(raw)) : defaultDmrcBidState();
  } catch {
    return defaultDmrcBidState();
  }
}

// survive switching dashboard tabs
let sessionState = null;
let sessionLinked = null;
const sizingSession = { hourly: null, run: null };

/**
 * DMRC ORE/01 (RfS dated 19.11.2026): supply of RE power to Delhi Metro Rail Corporation from an
 * ISTS-connected solar plant with a co-located battery, 500 MU a year for 25 years at one fixed
 * tariff. The tender's document and dates, the bid conditions with their pages, what the bid plans on
 * (DMRC's hourly load of Annexure F, the battery's hours, the shortfall plan, the dates from the
 * Letter of Award, what happens to the surplus, GST on the penalty, the guarantees' commission, one
 * location or two), the solar and the battery each sized by the optimizer or fixed, the HiGHS sizing
 * against the tender's constraints with its 15-minute dispatch, the financial model with its formula
 * workbook, and the bid forms (the 24 formats of Section 9 as letters). Built as the Peak Solar tab
 * (../peak/PeakBidTab.jsx), whose Design, Finance inputs, Size and Financial model steps it shares;
 * the voice agent, the What-if and the Arena are not in this tab yet.
 */
export default function DmrcBidTab({ initialScenario = null }) {
  const opened = initialScenario?.current?.inputs?.state;
  const [state, setState] = useState(() => (opened ? fromSaved(opened) : sessionState || loadState()));
  const [linked, setLinked] = useState(() => (opened ? { id: initialScenario.scenario.id, name: initialScenario.scenario.name, version: initialScenario.current.version } : sessionLinked));
  const [showSave, setShowSave] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  useEffect(() => { sessionLinked = linked; }, [linked]);
  const [prices, setPrices] = useState(null);
  useEffect(() => { loadMarketPrices().then(setPrices).catch(() => setPrices(null)); }, []);
  const terms = useMemo(() => dmrcTerms(state.dmrc), [state.dmrc]);
  const missing = useMemo(() => missingInputs(state, terms), [state, terms]);
  const sizing = useSizing({ state, setState, terms, prices, session: sizingSession, module: MODULE });

  const team = useTeam(linked?.id || null);
  const [teamOpen, setTeamOpen] = useState(false);
  const [teamFocus, setTeamFocus] = useState(null);
  const teamCtx = useMemo(() => ({
    ...team,
    openPanel: (id) => { setTeamFocus(id || null); setTeamOpen(true); },
    needSave: () => { setSaveMessage("Name the bid to share it: the whole team then works on this saved bid."); setShowSave(true); },
  }), [team]);
  const teamCount = team.forMe.length + team.toAccept.length;

  useEffect(() => {
    sessionState = state;
    const id = setTimeout(() => {
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
    }, 400);
    return () => clearTimeout(id);
  }, [state]);

  const patch = useCallback((section, values) => setState((s) => ({ ...s, [section]: { ...s[section], ...values } })), []);
  const set = useCallback((key, value) => setState((s) => ({ ...s, [key]: value })), []);
  const isLocked = (key) => Boolean(state.locks?.[key]);
  const lockProps = (key) => ({ locked: isLocked(key), onLock: () => setState((s) => ({ ...s, locks: { ...s.locks, [key]: !s.locks?.[key] } })) });
  const goto = useCallback((step) => {
    setState((s) => ({ ...s, step }));
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  }, []);

  function buildSave(st = state) {
    const lp = st.lp;
    return {
      inputs: { state: st },
      results: { lp: lp ? { sizes: lp.sizes, tariff: lp.tariff, years: lp.years } : null },
      summary: {
        solarMw: lp?.sizes?.solarMw ?? null, windMw: lp?.sizes?.windMw ?? null, bessMw: lp?.sizes?.bessMw ?? null, bessMwh: lp?.sizes?.bessMwh ?? null,
        tariff: st.quoteTariff ?? lp?.tariff ?? null, contractedMw: TENDER.maxMw,
      },
    };
  }

  async function acceptAnswer(a) {
    if (!linked || linked.id !== a.scenario_id) throw new Error("Open this bid from the library to accept answers into it.");
    const next = applyAnswer(state, a);
    const res = await scenarioApi.saveVersion(linked.id, { ...buildSave(next), note: `Accepted from ${a.answer?.by || "the team"}: ${a.target_label}` });
    setState(next);
    setLinked({ ...linked, version: res.version });
    await team.act(a.id, "accept", { version: res.version });
    setSaveMessage(`Accepted “${a.target_label}” from ${a.answer?.by || "the team"}: saved as version ${res.version}.`);
  }

  // a bid file (Export in the heading): the same bid as where it was written; no longer linked to a saved bid
  function importBid(saved, name) {
    sizing.clear();
    setState(fromSaved(saved));
    setLinked(null);
    setSaveMessage(saved?.version === 4 && saved?.tenderKind === "dmrc" ? `Loaded the bid file “${name}”: every input, the sizing, the forms and letters.` : `“${name}” is not a DMRC bid file: it opens as a new bid.`);
  }

  function resetAll() {
    if (!window.confirm("Clear your bid inputs, design, costs, sizing and bid forms in this tab?")) return;
    sizing.clear();
    setState(defaultDmrcBidState());
  }

  // the tariff the target equity IRR needs, from the Financial model (as its step prices the sized
  // plant), not HiGHS's screening tariff: the bid forms check the quote against it
  const formsModel = useMemo(() => {
    if (!state.lp?.sizes) return null;
    try {
      const { costs, fin, bess } = modelInputs(state, terms);
      const ops = opsFromLp(state.lp, fin, bess, dsmFor(state));
      const f = E.runFinancialModel(null, state.lp.sizes, { costs, fin, bess, dfrTarget: 0, tariffLocked: false, ops, solveBy: "npv" });
      return Number.isFinite(f?.tariff) ? { bid: Math.ceil(f.tariff * 100 - 1e-9) / 100, tariff: f.tariff, screening: state.lp.tariff } : null;
    } catch {
      return null;
    }
  }, [state, terms]);
  const formsSummary = useMemo(() => formatsSummary(state), [state]);
  const designMissing = missing.filter((m) => !m.startsWith("Financing"));
  const financeMissing = missing.filter((m) => m.startsWith("Financing"));
  const done = {
    documents: true,
    conditions: true,
    bid: Boolean(state.dmrc?.loaDate),
    sources: designMissing.length === 0,
    financeInputs: missing.length === 0,
    size: Boolean(state.lp),
    finance: Boolean(state.lp),
    forms: Boolean(state.lp) && formIssues(state).length === 0 && formsSummary.reviewed === formsSummary.needed,
  };
  const summary = {
    documents: `${DOCUMENTS.length} document, ${PACK.formats.length} formats`,
    conditions: `${TERMS.length} conditions`,
    bid: `${Math.round((terms.load.solarMwh + terms.load.nightMwh) / 1000)} MU a year`,
    sources: designMissing.length ? `${designMissing.length} input${designMissing.length > 1 ? "s" : ""} needed` : "Design inputs in",
    financeInputs: financeMissing.length ? `${financeMissing.length} input${financeMissing.length > 1 ? "s" : ""} needed` : missing.length ? "Design inputs pending" : "Ready to size",
    size: state.lp ? `₹${nf(state.lp.tariff, 3)}/kWh` : "Not sized",
    finance: state.lp ? "Tariff and returns" : "After sizing",
    forms: `${formsSummary.reviewed} of ${formsSummary.needed} formats reviewed`,
  };
  const index = DMRC_STEPS.findIndex((s) => s.id === state.step);
  const step = DMRC_STEPS[Math.max(0, index)];
  const next = DMRC_STEPS[index + 1];
  const prev = DMRC_STEPS[index - 1];
  const props = { state, setState, patch, set, lockProps, isLocked, goto, prices, terms, missing };

  return (
    <TeamContext.Provider value={teamCtx}>
    <div className={`rtc story bid seci dmrc-bid ${teamOpen ? "team-docked" : ""}`} data-testid="dmrc-tab">
      <section className="story-hero">
        <div>
          <div className="eyebrow"><TrainFront size={13} /> Delhi Metro Rail Corporation · Contract {RFS.number} · RfS dated {RFS.date}</div>
          <h1 data-testid="dmrc-title">DMRC solar + battery bid</h1>
          <p>Supply of 500 MU of renewable power a year to Delhi Metro for 25 years, at one fixed tariff, from an ISTS-connected solar plant with a co-located battery: 250 MU in the solar hours against DMRC's hourly load and 250 MU after 17:00 through the battery (685 MWh a day, up to 150 MW). The RfS and its dates, the conditions with their pages, what you plan on (the load, the battery's hours, the surplus, one location or two), your solar and battery sized by HiGHS against the tender's guarantees (475 MU a year, 1.5 × the tariff on a shortfall) and dispatched in 15-minute blocks, the financial model with its formula workbook, and the RfS's 24 bid formats filled as letters.</p>
        </div>
        <div className="story-hero-tools">
          {linked && <span className="rtc-live" data-testid="dmrc-linked">{linked.name} · v{linked.version}</span>}
          <button type="button" className="rtc-reset" onClick={() => setShowSave(true)} data-testid="dmrc-save"><Save size={13} /> Save</button>
          {team.me && (
            <button type="button" className={`rtc-reset team-open ${teamCount ? "has" : ""}`} onClick={() => teamCtx.openPanel(null)} data-testid="dmrc-team" title={`You: ${team.me.name}`}>
              <Users size={13} /> Team{teamCount ? <b>{teamCount}</b> : null}
            </button>
          )}
          <a className="rtc-reset" href={`/scenarios?module=${MODULE}`}><FolderOpen size={13} /> Open</a>
          <BidFileTools state={state} module={MODULE} title="DMRC solar + battery bid" testid="dmrc" onLoad={importBid} onError={(text) => setSaveMessage(text)} />
          <button type="button" className="rtc-reset" onClick={resetAll} data-testid="dmrc-reset"><RotateCcw size={13} /> Reset inputs</button>
        </div>
      </section>

      {saveMessage && <div className="alert ok" data-testid="dmrc-saved" role="status">{saveMessage}</div>}

      <nav className="bid-steps" aria-label="Steps">
        {DMRC_STEPS.map((s, i) => {
          const Icon = s.icon;
          return (
            <button key={s.id} type="button" className={`bid-step ${state.step === s.id ? "active" : ""} ${done[s.id] ? "done" : ""}`} style={{ "--chapter": s.color }}
              onClick={() => goto(s.id)} aria-current={state.step === s.id ? "step" : undefined} data-testid={`dmrc-step-${s.id}`}>
              <span className="story-tab-icon"><Icon size={16} /></span>
              <span className="story-tab-text">
                <small>{String(i + 1).padStart(2, "0")}</small>
                <strong>{s.title}</strong>
                <em>{summary[s.id]}</em>
                <i className="bid-step-team">{s.team}</i>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="bid-page" style={{ "--chapter": step.color }} key={step.id}>
        {step.id === "documents" && <DocumentsView pack={PACK}><DocumentsStep /></DocumentsView>}
        {step.id === "conditions" && <ConditionsStep />}
        {step.id === "bid" && <BidInputs {...props} />}
        {step.id === "sources" && <SourcesStep {...props} startSizing={sizing.startSizing} hourly={sizing.hourly} withFinance={false} />}
        {step.id === "financeInputs" && <FinanceInputsStep {...props} startSizing={sizing.startSizing} />}
        {step.id === "size" && <SizeStep {...props} run={sizing.run} startSizing={sizing.startSizing} stopSizing={sizing.stopSizing} hourly={sizing.hourly} startDispatch15={sizing.startDispatch15}
          keepDispatch15={sizing.keepDispatch15} workbook={{ label: `Download ${TENDER.termYears}-year dispatch workbook (Excel)` }} />}
        {step.id === "finance" && <FinanceStep {...props} dispatch15Finance />}
        {step.id === "forms" && <BidForms state={state} setState={setState} goto={goto} model={formsModel} index="8" />}
      </div>

      <footer className="story-page-foot bid-foot">
        {prev ? <button type="button" className="secondary" onClick={() => goto(prev.id)}><ChevronLeft size={14} /> {prev.title}</button> : <span />}
        {next && <button type="button" className="primary chapter-next" onClick={() => goto(next.id)} style={{ "--next": next.color }} data-testid="dmrc-next">Next: {next.title} <ArrowRight size={14} /></button>}
      </footer>

      {showSave && (
        <SaveDialog
          module={MODULE}
          linked={linked}
          defaultName={`DMRC ORE/01 · Bid${state.lp ? ` · ₹${nf(state.quoteTariff ?? state.lp.tariff, 2)}` : ""}`}
          build={buildSave}
          onSaved={(saved) => { setLinked(saved); setShowSave(false); setSaveMessage(`Saved “${saved.name}” version ${saved.version}: the inputs, the sizing, the particulars and the letters.`); }}
          onClose={() => setShowSave(false)}
        />
      )}
      {teamOpen && <TeamPanel team={teamCtx} state={state} bidName={linked?.name} onAccept={acceptAnswer} onClose={() => setTeamOpen(false)} focusId={teamFocus} />}
    </div>
    </TeamContext.Provider>
  );
}
