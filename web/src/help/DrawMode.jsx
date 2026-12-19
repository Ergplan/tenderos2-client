"use client";
// Draw on the page to say where (docs/HELP.md): with drawing on, the user draws a circle (any
// line) around what they mean. On letting go, the part of the page under it is found (the section,
// and the boxes, numbers and buttons inside the line), a picture of that part is taken with the
// line on it, and a note opens for the words. The comment goes to /api/comments with the picture.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PenLine } from "lucide-react";
import { Composer, ELEMENTS, TARGETS, elementInfo, sectionInfo } from "../feedback/FeedbackMode";
import "../feedback/feedback.css";

const INK = "#ff3b30";
const MAX_SIDE = 1400; // the picture's longest side, in pixels
const text = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

const boundsOf = (pts) => {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { left, top, right: Math.max(...xs), bottom: Math.max(...ys), width: Math.max(...xs) - left, height: Math.max(...ys) - top };
};
// a line drawn by hand strays a little past the thing it goes round
const holds = (r, b, slack = 40) => r.left - slack <= b.left && r.top - slack <= b.top && r.right + slack >= b.right && r.bottom + slack >= b.bottom;

/** What lies under a drawn line: the node to picture, the section and the elements inside the line. */
export function underLine(box, tab, tabLabel) {
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const at = document.elementsFromPoint(cx, cy).filter((el) => !el.closest(".draw-layer, .fb-pop, .help-bot"));
  const first = at[0] || document.body;
  // the smallest thing on the page that holds the whole line
  let node = first;
  while (node.parentElement && node !== document.body && !holds(node.getBoundingClientRect(), box)) node = node.parentElement;
  const section = first.closest(TARGETS) || node.closest(TARGETS) || node.querySelector?.(TARGETS);
  const info = section
    ? sectionInfo(section, tab, tabLabel)
    : { tab, tabLabel, step: "", stepLabel: "", sectionIndex: "", sectionTitle: text(document.querySelector("main h1, h1")).slice(0, 120) || "Page", sectionKey: `${tab || "page"}:page:drawn`, boxes: [] };
  // what the line goes round: the elements whose middle is inside it, the outermost of each
  const inside = (el) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const mx = r.left + r.width / 2;
    const my = r.top + r.height / 2;
    return mx >= box.left && mx <= box.right && my >= box.top && my <= box.bottom;
  };
  const found = [...(section || node).querySelectorAll(ELEMENTS)].filter(inside);
  const outer = found.filter((el) => !found.some((o) => o !== el && o.contains(el)));
  const circled = [];
  for (const el of outer) {
    const item = elementInfo(el, tab, tabLabel);
    if (item?.label && !circled.some((c) => c.label === item.label && c.kind === item.kind)) circled.push(item);
    if (circled.length >= 8) break;
  }
  if (!circled.length) {
    const item = elementInfo(first, tab, tabLabel);
    if (item?.label) circled.push(item);
  }
  return { node, info: { ...info, element: circled.length === 1 ? circled[0] : null, circled } };
}

/** A picture (JPEG data URL) of a node as it is on screen, with the drawn line on it; "" when it cannot be taken. */
export async function picture(node, pts) {
  try {
    const { toCanvas } = await import("html-to-image");
    const full = node.getBoundingClientRect();
    // a part taller or wider than the window is pictured as far as the window shows it
    const view = {
      left: Math.max(0, full.left), top: Math.max(0, full.top),
      right: Math.min(window.innerWidth, full.right), bottom: Math.min(window.innerHeight, full.bottom),
    };
    const width = Math.max(1, Math.round(view.right - view.left));
    const height = Math.max(1, Math.round(view.bottom - view.top));
    const bg = getComputedStyle(document.body).backgroundColor || "#ffffff";
    const shot = await toCanvas(node, {
      width, height, pixelRatio: 1, backgroundColor: bg, cacheBust: false, skipFonts: true,
      style: { transform: `translate(${Math.round(full.left - view.left)}px, ${Math.round(full.top - view.top)}px)`, transformOrigin: "top left", margin: "0" },
      filter: (el) => !(el.classList && (el.classList.contains("draw-layer") || el.classList.contains("help-bot") || el.classList.contains("fb-pop"))),
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    const out = document.createElement("canvas");
    out.width = Math.round(width * scale);
    out.height = Math.round(height * scale);
    const ctx = out.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(shot, 0, 0, out.width, out.height);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(3, 4 * scale);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = (p.x - view.left) * scale;
      const y = (p.y - view.top) * scale;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.stroke();
    return out.toDataURL("image/jpeg", 0.82);
  } catch {
    return "";
  }
}

/**
 * on: drawing switched on; tab / tabLabel: the open tab; comments: { raise }; onOff: switch it
 * off; onSaved(item): the comment was sent.
 */
export default function DrawMode({ on, tab = "", tabLabel = "", comments, onOff, onSaved }) {
  const canvas = useRef(null);
  const pts = useRef([]);
  const [open, setOpen] = useState(null); // { info, anchor, image, pending }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const clear = useCallback(() => {
    const c = canvas.current;
    if (c) c.getContext("2d").clearRect(0, 0, c.width, c.height);
    pts.current = [];
  }, []);
  const close = useCallback(() => { setOpen(null); setErr(""); clear(); }, [clear]);
  useEffect(() => { if (!on) close(); }, [on, close]);
  useEffect(() => {
    if (!on) return undefined;
    const c = canvas.current;
    // setting a canvas's size clears it, so only when the window's size changed
    const fit = () => { if (c.width !== window.innerWidth || c.height !== window.innerHeight) { c.width = window.innerWidth; c.height = window.innerHeight; } };
    fit();
    window.addEventListener("resize", fit);
    const esc = (e) => { if (e.key === "Escape" && !open) onOff(); };
    document.addEventListener("keydown", esc);
    return () => { window.removeEventListener("resize", fit); document.removeEventListener("keydown", esc); };
  }, [on, open, onOff]);
  if (!on || typeof document === "undefined") return null;

  const line = () => {
    const c = canvas.current;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    pts.current.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  };
  const down = (e) => {
    if (open) return;
    e.preventDefault();
    canvas.current.setPointerCapture?.(e.pointerId);
    pts.current = [{ x: e.clientX, y: e.clientY }];
  };
  const move = (e) => {
    if (open || !pts.current.length || !(e.buttons & 1 || e.pointerType === "touch")) return;
    pts.current.push({ x: e.clientX, y: e.clientY });
    line();
  };
  const up = async (e) => {
    if (open || pts.current.length < 2) return;
    const box = boundsOf(pts.current);
    if (box.width < 14 && box.height < 14) { clear(); return; }
    const drawn = [...pts.current];
    const { node, info } = underLine(box, tab, tabLabel);
    setErr("");
    setOpen({ info, anchor: { x: Math.min(box.right, window.innerWidth - 40), y: Math.min(box.bottom, window.innerHeight - 40) }, image: "", pending: true });
    const image = await picture(node, drawn);
    setOpen((o) => (o ? { ...o, image, pending: false } : o));
    void e;
  };
  const send = async (comment) => {
    setBusy(true);
    setErr("");
    try {
      const item = await comments.raise({ ...open.info, pageUrl: window.location.href, comment, image: open.image, via: "draw" });
      close();
      onOff();
      onSaved?.(item);
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  return createPortal(
    <div className="draw-layer" data-no-ping>
      <canvas ref={canvas} className={`draw-canvas ${open ? "done" : ""}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} data-testid="draw-canvas" />
      <div className="fb-banner" data-testid="draw-banner">
        <PenLine size={14} /> {open ? "Write your comment in the note." : "Draw a circle around what you mean, then let go."} <button type="button" onClick={onOff} data-testid="draw-off">Cancel</button>
      </div>
      {open && (
        <Composer info={open.info} anchor={open.anchor} onSend={send} onClose={close} busy={busy || open.pending} err={err} image={open.image}
          note={open.pending ? "Taking a picture of what you circled…" : open.image ? "Sent to the TenderOS team with this picture." : "Sent to the TenderOS team."} />
      )}
    </div>,
    document.body,
  );
}
