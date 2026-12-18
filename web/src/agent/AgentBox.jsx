"use client";
// The agent box (docs/AGENT.md): on every page, for administrators. An instruction typed here is
// carried out by Claude Code on a copy of the application's code, checked, and offered as a preview;
// the administrator applies or discards it, and can undo the last change applied.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Check, ExternalLink, RotateCcw, Send, Square, Trash2, X } from "lucide-react";
import "./agent.css";

const api = async (path, body) => {
  const res = await fetch(`/api/agent/${path}`, { method: body ? "POST" : "GET", credentials: "same-origin", headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `The server answered ${res.status}.`);
  return data;
};

export const STATUS = {
  working: ["Working", "The agent is reading and changing the code"],
  checking: ["Checking", "The checks are running on the change"],
  ready: ["Ready to preview", "The change passed its checks"],
  checks_failed: ["Checks failed", "Ask the agent to fix it, or discard"],
  failed: ["Stopped with an error", "Send a follow-up, or discard"],
  answered: ["Answered", "Nothing was changed"],
  stopped: ["Stopped", "Send a follow-up, or discard"],
  preview_building: ["Building the preview", "A few minutes"],
  previewing: ["In preview", "Try it, then apply or discard"],
  applying: ["Applying", "The application restarts in a few minutes"],
  applied: ["Applied", "Live in the application"],
  undoing: ["Undoing", "The application restarts in a few minutes"],
  undone: ["Undone", "The application is as it was before this change"],
  discarded: ["Discarded", ""],
};
const ACTIVE = ["working", "checking", "preview_building", "applying", "undoing"];

/** Where the request was typed: the page, the tab and the step, as the screen names them. */
function whereNow(page) {
  if (typeof document === "undefined") return page || "";
  const step = document.querySelector(".bid-step.active strong")?.textContent?.trim();
  const tab = page || document.querySelector(".page-head h1")?.textContent?.trim() || document.title;
  return [tab, step ? `step “${step}”` : null, window.location.pathname !== "/" ? window.location.pathname : null].filter(Boolean).join(" · ");
}

export default function AgentBox({ page = "" }) {
  const [info, setInfo] = useState(null); // { enabled, preview }
  const [open, setOpen] = useState(false);
  const [runs, setRuns] = useState([]);
  const [ready, setReady] = useState(true);
  const [auth, setAuth] = useState(null); // "subscription" | "api" | "none"
  const [current, setCurrent] = useState(null); // { run, log }
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [diag, setDiag] = useState(null); // { checks, deployLog } | { loading } | { error }
  const logRef = useRef(null);

  useEffect(() => { api("status").then(setInfo).catch(() => setInfo({ enabled: false })); }, []);

  const refresh = useCallback(async (id = null) => {
    const list = await api("runs");
    setRuns(list.runs || []);
    setReady(list.ready !== false);
    setAuth(list.auth || null);
    const pick = id || list.busy || current?.run?.id || list.runs?.[0]?.id;
    if (pick) setCurrent(await api(`runs/${pick}`));
  }, [current?.run?.id]);

  const status = current?.run?.status;
  useEffect(() => {
    if (!info?.enabled || !open) return undefined;
    refresh().catch((e) => setError(e.message));
    const every = ACTIVE.includes(status) ? 3000 : 15000;
    const t = setInterval(() => refresh().catch(() => {}), every);
    return () => clearInterval(t);
  }, [info?.enabled, open, status, refresh]);
  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [current?.log?.length]);

  if (info?.preview) {
    return <div className="agent-preview-bar" data-testid="agent-preview-bar">Preview of change {info.preview}: a copy of your data, made when the preview was built. Nothing done here is kept. Go back to the application to apply or discard it.</div>;
  }
  if (!info?.enabled) return null;

  const run = current?.run || null;
  const lastApplied = runs.filter((r) => r.appliedAt).sort((a, b) => (a.appliedAt < b.appliedAt ? 1 : -1))[0];
  const followUp = run && ["ready", "checks_failed", "failed", "answered", "stopped"].includes(run.status);
  const anyBusy = runs.some((r) => ACTIVE.includes(r.status));
  const previewUrl = typeof window !== "undefined" ? `https://preview.${window.location.host}` : "#";

  async function go(fn) {
    setError("");
    setSending(true);
    try { await fn(); } catch (e) { setError(e.message); } finally { setSending(false); }
  }
  const send = () => go(async () => {
    const t = text.trim();
    if (!t) return;
    const res = followUp && run ? await api(`runs/${run.id}/message`, { text: t }) : await api("runs", { text: t, page: whereNow(page) });
    setText("");
    await refresh(res.run.id);
  });
  const diagnose = async () => {
    setDiag({ loading: true });
    try { setDiag(await api("diagnose")); } catch (e) { setDiag({ error: e.message }); }
  };
  const act = (action, confirmText) => go(async () => {
    if (confirmText && !window.confirm(confirmText)) return;
    await api(`runs/${run.id}/action`, { action });
    await refresh(run.id);
  });

  return (
    <>
      <button type="button" className={`agent-fab ${anyBusy ? "busy" : ""}`} onClick={() => setOpen((o) => !o)} data-testid="agent-open" title="Ask the agent to change the application">
        <Bot size={18} /> Agent{anyBusy ? " · working" : ""}
      </button>
      {open && (
        <aside className="agent-panel" data-testid="agent-panel" aria-label="Agent">
          <header>
            <strong><Bot size={15} /> Agent</strong>
            <span>Changes this application on your instruction: preview first, then apply.</span>
            <button type="button" className="agent-x" onClick={() => setOpen(false)} aria-label="Close"><X size={15} /></button>
          </header>

          {!ready && <div className="alert" data-testid="agent-nokey">The agent cannot sign in to Claude yet: the installation's administrator adds a Claude subscription token (AGENT_CLAUDE_OAUTH_TOKEN) or an Anthropic API key (AGENT_ANTHROPIC_API_KEY) on the server.</div>}
          {error && <div className="alert" data-testid="agent-error" onClick={() => setError("")}>{error}</div>}

          {run && (
            <section className="agent-run" data-testid="agent-run" data-status={run.status}>
              <div className="agent-run-head">
                <span className={`agent-chip s-${run.status}`} data-testid="agent-status">{STATUS[run.status]?.[0] || run.status}</span>
                <small>{STATUS[run.status]?.[1]}</small>
                {typeof run.costUsd === "number" && <small className="agent-cost" data-testid="agent-cost" title={auth === "subscription" ? "What this request would have cost at API prices, as Claude Code reports it; on a subscription it counts against the plan's usage limits and is not billed" : "What Claude Code reports this request has cost on the Anthropic API so far, follow-ups included"}>${run.costUsd.toFixed(2)} {auth === "subscription" ? "at API prices (subscription: not billed)" : "on the API"}</small>}
              </div>
              <p className="agent-ask"><b>{run.user || "You"}:</b> {run.text}</p>
              {run.page && <small className="agent-where">on {run.page}</small>}
              {current.log?.length > 0 && (
                <pre className="agent-log" ref={logRef} data-testid="agent-log">{current.log.slice(-80).join("\n")}</pre>
              )}
              {run.summary && !ACTIVE.includes(run.status) && <div className="agent-summary" data-testid="agent-summary">{run.summary}</div>}
              {run.error && <div className="alert" data-testid="agent-run-error">{run.error}</div>}
              {run.files?.length > 0 && (
                <details className="agent-files">
                  <summary>{run.files.length} file{run.files.length > 1 ? "s" : ""} changed{run.stat ? ` · ${run.stat}` : ""}{run.checks ? ` · ${run.checks.ran - run.checks.failed.length} of ${run.checks.ran} checks passed` : ""}</summary>
                  <ul>{run.files.slice(0, 60).map((f) => <li key={f}>{f}</li>)}</ul>
                  {run.checks?.failed?.map((c) => <pre key={c.check} className="agent-log">{c.check}{"\n"}{c.output}</pre>)}
                </details>
              )}
              {run.deploy && !run.deploy.ok && <div className="alert">The {run.deploy.action} did not go through: {run.deploy.message.split("\n").slice(-2).join(" ")}</div>}
              <div className="agent-actions">
                {run.status === "working" && <button type="button" className="secondary" disabled={sending} onClick={() => go(async () => { await api(`runs/${run.id}/stop`, {}); await refresh(run.id); })} data-testid="agent-stop"><Square size={13} /> Stop</button>}
                {run.status === "ready" && <button type="button" className="primary" disabled={sending} onClick={() => act("preview")} data-testid="agent-preview"><ExternalLink size={13} /> Build the preview</button>}
                {run.status === "previewing" && <a className="primary agent-link" href={previewUrl} target="_blank" rel="noreferrer" data-testid="agent-preview-open"><ExternalLink size={13} /> Open the preview</a>}
                {run.status === "previewing" && <button type="button" className="primary" disabled={sending} onClick={() => act("apply", "Apply this change to the application? It restarts and is unavailable for a few minutes; the database is backed up first.")} data-testid="agent-apply"><Check size={13} /> Apply</button>}
                {["ready", "checks_failed", "failed", "previewing", "answered", "stopped"].includes(run.status) && <button type="button" className="secondary" disabled={sending} onClick={() => act("discard", run.files?.length ? "Discard this change? It cannot be brought back." : null)} data-testid="agent-discard"><Trash2 size={13} /> Discard</button>}
                {run.status === "applied" && lastApplied?.id === run.id && <button type="button" className="secondary" disabled={sending} onClick={() => act("undo", "Undo this change? The application goes back to the code before it and restarts. Changes it made to the database are not undone.")} data-testid="agent-undo"><RotateCcw size={13} /> Undo</button>}
              </div>
            </section>
          )}

          <div className="agent-compose">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} data-testid="agent-text" disabled={sending || (anyBusy && !followUp)}
              placeholder={followUp ? "A follow-up on this request: what to fix or change…" : "What should change? For example: “On the DMRC tab, show the battery's hours as a chart as well as the table.”"}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(); }} />
            <div className="agent-compose-foot">
              {followUp && <button type="button" className="agent-new" onClick={() => setCurrent(null)} data-testid="agent-new">New request instead</button>}
              <button type="button" className="primary" onClick={send} disabled={sending || !text.trim() || (anyBusy && !followUp)} data-testid="agent-send"><Send size={13} /> {followUp ? "Send follow-up" : "Send"}</button>
            </div>
          </div>

          <details className="agent-diag" data-testid="agent-diag" onToggle={(e) => { if (e.currentTarget.open && !diag) diagnose(); }}>
            <summary>Diagnostics</summary>
            <p className="agent-diag-note">Every link from this page to a change going live, checked now. A line marked ✕ says what to do on the server.</p>
            {diag?.loading && <p>Checking…</p>}
            {diag?.error && <div className="alert">{diag.error}</div>}
            {diag?.checks && (
              <ul className="agent-diag-list" data-testid="agent-diag-list">
                {diag.checks.map((c, i) => <li key={i} className={c.ok ? "ok" : "bad"}><b>{c.ok ? "✓" : "✕"} {c.name}</b><span>{c.detail}</span></li>)}
              </ul>
            )}
            {diag?.agentStarted && <small>The agent service has been up since {new Date(diag.agentStarted).toLocaleString("en-IN")}</small>}
            {diag?.serviceLog?.length > 0 && <><small>The agent service's last lines</small><pre className="agent-log" data-testid="agent-diag-service">{diag.serviceLog.join("\n")}</pre></>}
            {diag?.deployLog?.length > 0 && <><small>The deployer's last lines</small><pre className="agent-log" data-testid="agent-diag-log">{diag.deployLog.join("\n")}</pre></>}
            {diag && !diag.loading && <button type="button" className="secondary" onClick={diagnose} data-testid="agent-diag-run">Check again</button>}
          </details>

          {runs.length > 0 && (
            <details className="agent-history" data-testid="agent-history">
              <summary>Requests · {runs.length}</summary>
              <ul>
                {runs.map((r) => (
                  <li key={r.id}>
                    <button type="button" className={run?.id === r.id ? "active" : ""} onClick={() => go(() => refresh(r.id))}>
                      <span className={`agent-chip s-${r.status}`}>{STATUS[r.status]?.[0] || r.status}</span> {r.text.slice(0, 70)}
                      <small>{new Date(r.created).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {r.user}{typeof r.costUsd === "number" ? ` · $${r.costUsd.toFixed(2)}` : ""}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </aside>
      )}
    </>
  );
}
