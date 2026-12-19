"use client";
// The help bot on every page (docs/HELP.md): a button at the bottom right, "Give a comment or ask
// a question". Ask: the question is looked up in the prebuilt answers (src/help/faq.js) and, when
// none fits, answered by the Claude API from the application's guide; a question with no answer
// can be sent on as a comment. Comment: click a section, draw a circle on the page, or just write;
// each is kept and emailed to the people who maintain this installation (docs/COMMENTS.md).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { CircleHelp, MessageSquarePlus, MousePointerClick, PenLine, Send, X } from "lucide-react";
import DrawMode from "./DrawMode";
import { COMMENTS, ask, sentNotice } from "./api";
import { FAQ, SUGGESTED } from "./faq";
import "./help.css";

const byId = new Map(FAQ.map((f) => [f.id, f]));
const SOURCE = { faq: "From the TenderOS guide", claude: "Answered by Claude from the TenderOS guide: check it against the screen", none: "" };

/**
 * tab / tabLabel: the open tab ("" on the other pages); onPick: start "click a section" (the
 * dashboard has it; without it the choice is not offered); onNotice(text): say something to the
 * user outside the panel.
 */
export default function HelpBot({ tab = "", tabLabel = "", onPick = null, onNotice = null }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("ask");
  const [drawing, setDrawing] = useState(false);
  const [chat, setChat] = useState([]); // { who: "you" | "bot", text, source, related, question }
  const [q, setQ] = useState("");
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [chat, busy]);
  const say = (text) => { if (onNotice) onNotice(text); else setNote(text); };
  const suggested = useMemo(() => [...new Set([...(SUGGESTED[tab] || []), ...(SUGGESTED.general || [])])].map((id) => byId.get(id)).filter(Boolean).slice(0, 6), [tab]);

  const put = async (question) => {
    const text = String(question || "").trim();
    if (!text || busy) return;
    setErr("");
    setQ("");
    const history = chat.slice(-6).map((m) => ({ who: m.who, text: m.text }));
    setChat((c) => [...c, { who: "you", text }]);
    setBusy(true);
    try {
      const out = await ask({ question: text, tab, tabLabel, history });
      setChat((c) => [...c, { who: "bot", text: out.answer, source: out.source, related: out.related || [], question: text }]);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const comment = async (text, extra = {}) => {
    const body = String(text || "").trim();
    if (!body || busy) return;
    setErr("");
    setBusy(true);
    try {
      const item = await COMMENTS.raise({ tab, tabLabel, sectionTitle: "", sectionKey: `${tab || "page"}:page:bot`, boxes: [], pageUrl: window.location.href, comment: body, via: "bot", ...extra });
      setWords("");
      setNote(sentNotice(item));
      return item;
    } catch (e) { setErr(e.message); return null; } finally { setBusy(false); }
  };
  const forward = async (m, i) => {
    const item = await comment(`Question the help bot could not answer well:\n${m.question}`, { via: "question" });
    if (item) setChat((c) => c.map((x, j) => (j === i ? { ...x, sent: item.seq } : x)));
  };

  return (
    <>
      <div className="help-bot" data-no-ping>
        {open && (
          <section className="help-panel" role="dialog" aria-label="TenderOS help" data-testid="help-panel">
            <header>
              <strong><CircleHelp size={15} /> TenderOS help</strong>
              <button type="button" className="help-x" onClick={() => setOpen(false)} title="Close" data-testid="help-close"><X size={15} /></button>
              <div className="help-modes" role="tablist">
                <button type="button" role="tab" aria-selected={mode === "ask"} className={mode === "ask" ? "on" : ""} onClick={() => { setMode("ask"); setErr(""); }} data-testid="help-mode-ask">Ask a question</button>
                <button type="button" role="tab" aria-selected={mode === "comment"} className={mode === "comment" ? "on" : ""} onClick={() => { setMode("comment"); setErr(""); }} data-testid="help-mode-comment">Give a comment</button>
              </div>
            </header>

            {mode === "ask" && (
              <>
                <div className="help-chat" data-testid="help-chat">
                  <div className="help-msg bot"><p>Ask how to do something in TenderOS{tab && tabLabel ? `, or about the ${tabLabel} tab` : ""}. Pick a question or type your own.</p></div>
                  {chat.length === 0 && (
                    <div className="help-chips">
                      {suggested.map((f) => <button key={f.id} type="button" onClick={() => put(f.q[0])} data-testid={`help-chip-${f.id}`}>{f.q[0]}</button>)}
                    </div>
                  )}
                  {chat.map((m, i) => (
                    <div key={i} className={`help-msg ${m.who}`} data-testid={`help-msg-${m.who}`} data-source={m.source || ""}>
                      <p>{m.text}</p>
                      {m.who === "bot" && SOURCE[m.source] && <small>{SOURCE[m.source]}</small>}
                      {m.who === "bot" && m.related?.length > 0 && (
                        <div className="help-chips">{m.related.map((r) => <button key={r.id} type="button" onClick={() => put(r.q)}>{r.q}</button>)}</div>
                      )}
                      {m.who === "bot" && (m.sent
                        ? <small>Sent to the TenderOS team as comment #{m.sent}.</small>
                        : <button type="button" className="help-link" onClick={() => forward(m, i)} disabled={busy} data-testid="help-forward">{m.source === "none" ? "Send this question to the TenderOS team" : "Not what you needed? Send the question to the TenderOS team"}</button>)}
                    </div>
                  ))}
                  {busy && mode === "ask" && <div className="help-msg bot"><p className="help-wait">Looking it up…</p></div>}
                  <div ref={end} />
                </div>
                <form className="help-ask" onSubmit={(e) => { e.preventDefault(); put(q); }}>
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a question" maxLength={600} data-testid="help-question" data-no-ping />
                  <button type="submit" className="primary" disabled={busy || !q.trim()} title="Ask" data-testid="help-ask"><Send size={13} /></button>
                </form>
              </>
            )}

            {mode === "comment" && (
              <div className="help-comment">
                <p>Say what should change. Point at the place and the TenderOS team gets it with the tab, the section and a picture.</p>
                <button type="button" className="help-way" onClick={() => { setOpen(false); setDrawing(true); }} data-testid="help-draw">
                  <PenLine size={16} /><span><strong>Draw a circle on the page</strong><small>circle a number, a box or a chart, then write</small></span>
                </button>
                {onPick && (
                  <button type="button" className="help-way" onClick={() => { setOpen(false); onPick(); }} data-testid="help-pick">
                    <MousePointerClick size={16} /><span><strong>Click a section</strong><small>point at a section, a box or a button, then write</small></span>
                  </button>
                )}
                <label>
                  <span>Or write it here{tabLabel ? ` (about ${tabLabel})` : ""}</span>
                  <textarea rows={4} value={words} onChange={(e) => setWords(e.target.value)} placeholder="What should change? Say what you see, what you expect and why." data-testid="help-words" data-no-ping />
                </label>
                <button type="button" className="primary" disabled={busy || !words.trim()} onClick={() => comment(words)} data-testid="help-send"><Send size={12} /> Send the comment</button>
              </div>
            )}
            {note && <p className="help-note" role="status" data-testid="help-note" onClick={() => setNote("")}>{note}</p>}
            {err && <p className="help-err" role="alert">{err}</p>}
          </section>
        )}
        <button type="button" className={`help-fab ${open ? "open" : ""}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="help-fab">
          <MessageSquarePlus size={16} /> <span>Give a comment or ask a question</span>
        </button>
      </div>
      <DrawMode on={drawing} tab={tab} tabLabel={tabLabel} comments={COMMENTS} onOff={() => setDrawing(false)} onSaved={(item) => say(sentNotice(item))} />
    </>
  );
}
