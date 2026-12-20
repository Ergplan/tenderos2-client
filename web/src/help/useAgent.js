"use client";
// "Do it for me" in the browser (docs/HELP.md): the loop between the model's steps and the page.
// A task is posted to /api/help/agent; the reply's tool calls are carried out on the page through
// pageTools, shown to the user as a line each, and their results posted back, until the model
// answers without a tool call. The user can stop at any time, is asked when the model asks, and
// must allow a button that sends, deletes or signs out.
import { useCallback, useRef, useState } from "react";
import { observe, openStep, openTab, press, readSection, setBox, waitFor } from "./pageTools";

const MAX_STEPS = 40; // model calls in one run

async function post(body) {
  const res = await fetch("/api/help/agent", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `The assistant could not go on (${res.status}).`);
  return data;
}

/** What a tool call looks like to the user, in a line. */
export function describe(name, input = {}) {
  if (name === "look") return "Looking at the page";
  if (name === "open_tab") return `Opening the ${input.name} tab`;
  if (name === "open_step") return `Opening the step ${input.name}`;
  if (name === "set_box") return `Setting “${input.label}” to ${input.value}`;
  if (name === "press") return `Pressing “${input.label}”`;
  if (name === "wait") return input.until ? `Waiting for “${input.until}”` : input.until_gone ? `Waiting for “${input.until_gone}” to finish` : "Waiting for the application to finish";
  if (name === "read_section") return `Reading “${input.title}”`;
  if (name === "ask_user") return "Asking you";
  return name;
}

/** tab / tabLabel: the open tab (they change as the assistant opens tabs). */
export default function useAgent({ tab, tabLabel }) {
  const [log, setLog] = useState([]); // { kind: "you" | "say" | "act" | "err", text, ok }
  const [running, setRunning] = useState(false);
  const [pending, setPending] = useState(null); // { kind: "ask" | "confirm", question, options, resolve }
  const where = useRef({ tab, tabLabel });
  where.current = { tab, tabLabel };
  const messages = useRef([]);
  const taskId = useRef("");
  const stop = useRef(false);
  const add = (item) => setLog((l) => [...l, item]);
  const askUser = (kind, question, options = []) => new Promise((resolve) => setPending({ kind, question, options, resolve: (v) => { setPending(null); resolve(v); } }));

  const carryOut = async (name, input) => {
    const ctx = { ...where.current, stopped: () => stop.current, confirm: async (label) => (await askUser("confirm", `The assistant wants to press “${label}”. Allow it?`, ["Allow", "Do not"])) === "Allow" };
    try {
      if (name === "look") return { ok: JSON.stringify(observe(ctx)) };
      if (name === "open_tab") return await openTab(input.name);
      if (name === "open_step") return await openStep(input.name);
      if (name === "set_box") return await setBox(input, ctx);
      if (name === "press") return await press(input, ctx);
      if (name === "wait") return await waitFor({ seconds: input.seconds, until: input.until, untilGone: input.until_gone }, ctx);
      if (name === "read_section") return readSection(input.title);
      if (name === "ask_user") { const answer = await askUser("ask", input.question, input.options || []); add({ kind: "you", text: answer }); return { ok: `The user answered: ${answer}` }; }
      return { error: `There is no tool called ${name}.` };
    } catch (e) { return { error: `That did not work: ${e.message}` }; }
  };

  const loop = async () => {
    setRunning(true);
    stop.current = false;
    try {
      for (let i = 0; i < MAX_STEPS; i += 1) {
        const out = await post({ messages: messages.current, taskId: taskId.current, ...where.current });
        taskId.current = out.taskId || taskId.current;
        messages.current.push({ role: "assistant", content: out.content });
        for (const b of out.content) if (b.type === "text" && b.text.trim()) add({ kind: "say", text: b.text.trim() });
        const calls = out.content.filter((b) => b.type === "tool_use");
        if (!calls.length) return;
        const results = [];
        for (const c of calls) {
          const res = stop.current ? { error: "Stopped by the user." } : await (async () => { if (c.name !== "ask_user") add({ kind: "act", text: describe(c.name, c.input) }); return carryOut(c.name, c.input || {}); })();
          if (res.error && c.name !== "look") add({ kind: "err", text: res.error });
          results.push({ type: "tool_result", tool_use_id: c.id, content: res.error || res.ok || "Done.", ...(res.error ? { is_error: true } : {}) });
        }
        messages.current.push({ role: "user", content: results });
        if (stop.current) { add({ kind: "say", text: "Stopped. What I had done so far stays as it is on the page." }); return; }
      }
      add({ kind: "say", text: "I have taken many steps on this task and stop here. Tell me what is left and I will go on." });
    } catch (e) {
      add({ kind: "err", text: e.message });
      // a failed call leaves the conversation ending with the user's turn: the next message goes on from there
    } finally { setRunning(false); setPending(null); }
  };

  /** Start a task, or say something more in the one that is open. */
  const send = useCallback((text) => {
    const t = String(text || "").trim();
    if (!t || running) return;
    add({ kind: "you", text: t });
    const last = messages.current.at(-1);
    const note = `${t}\n(The open tab is ${where.current.tabLabel || where.current.tab || "none"}.)`;
    if (last?.role === "user") {
      // the last call failed, or the run was stopped after tool results: say it in the same turn
      last.content = typeof last.content === "string" ? `${last.content}\n\n${note}` : [...last.content, { type: "text", text: note }];
    } else messages.current.push({ role: "user", content: note });
    loop();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);
  const halt = useCallback(() => { stop.current = true; setPending((p) => { p?.resolve(p.kind === "confirm" ? "Do not" : "(the user stopped the task)"); return null; }); }, []);
  const reset = useCallback(() => { if (running) return; messages.current = []; taskId.current = ""; setLog([]); }, [running]);
  return { log, running, pending, send, halt, reset };
}
