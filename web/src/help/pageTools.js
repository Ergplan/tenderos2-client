// What "Do it for me" can see and do on the page (docs/HELP.md): the help bot's assistant works
// the open tab as the user would, through these functions only. It reads the page (the steps, the
// sections with their boxes, choices, buttons and figures), opens a tab or a step, puts a value in
// a box, presses a button or a choice, waits, and reads a section. Everything happens in the
// user's own browser, on the workspace's main area: never the sidebar's account links, never the
// help panel itself, never a link that leaves the page. Buttons that send, delete or sign out are
// pressed only after the user allows it (CONFIRM).
import { allBoxes, currentStep, fillBox } from "../team/fields.js";

const clip = (v, n = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const same = (a, b) => clip(a, 200).toLowerCase() === clip(b, 200).toLowerCase();
const within = (a, b) => clip(a, 200).toLowerCase().includes(clip(b, 200).toLowerCase());
const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const OFF = ".help-bot, .draw-layer, .fb-pop, .fx-tools, [data-no-ping], .ping-layer, .ping-pop, .team-inbox";
// a citation chip ("RfS p. 22") opens the tender's page: not something to press for the user
const CITATION = /^(rfs|annexure|amendment|corrigendum|sbd|ppa|psa)\b.*\bp\.?\s*\d+/i;
/** Buttons pressed only when the user allows it. */
export const CONFIRM = /\b(delete|remove|discard|reset|clear|sign ?out|log ?out|send|submit|approve|reject|import|restore|overwrite)\b/i;

const main = () => document.querySelector("main") || document.body;
const headingOf = (sec) => clip(sec?.querySelector(":scope > header h2, h2, h1, h3, .rtc-subhead")?.textContent, 100);
const pressables = (root) => [...root.querySelectorAll("button, [role=radio], [role=tab], summary, a[download]")]
  .filter((el) => visible(el) && !el.closest(OFF) && !el.closest("nav.bid-steps"));
const nameOf = (el) => clip(el.querySelector?.("strong")?.textContent || el.textContent || el.getAttribute("title") || el.getAttribute("aria-label"), 100);
const chosen = (el) => el.getAttribute("aria-checked") === "true" || el.getAttribute("aria-selected") === "true" || el.classList.contains("active") || el.classList.contains("on");

function flash(el) {
  try {
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.add("help-acted");
    setTimeout(() => el.classList.remove("help-acted"), 1600);
  } catch { /* an element that left the page */ }
}

/** The tabs of the sidebar the user may open. */
export function tabsOf() {
  return [...document.querySelectorAll("aside.sidebar .side-nav button")].filter((b) => !b.classList.contains("nav-locked") && !b.getAttribute("data-testid")?.startsWith("nav-feedback") && b.getAttribute("data-testid") !== "nav-messages")
    .map((b) => ({ el: b, label: clip(b.querySelector(".nav-label")?.childNodes[0]?.textContent || b.textContent, 60), open: b.classList.contains("active") }));
}

const stepsOf = () => [...document.querySelectorAll("main nav.bid-steps .bid-step")].map((el) => ({
  el, name: clip(el.querySelector("strong")?.textContent, 60), note: clip(el.querySelector("em")?.textContent, 80),
  open: el.classList.contains("active") || el.getAttribute("aria-current") === "step", done: el.classList.contains("done"), locked: el.disabled,
}));

/**
 * The page as the assistant sees it: the open tab and the others, the steps, and each section of
 * the open step with its boxes (label, value, the choices of a select), its choices, its buttons
 * and its figures. Kept small: texts are clipped and long lists cut, with a count of what was cut.
 */
export function observe({ tab = "", tabLabel = "" } = {}) {
  const root = main();
  const boxes = allBoxes(tab, tabLabel);
  const sections = [];
  const put = (title) => { let s = sections.find((x) => x.title === title); if (!s) { s = { title, boxes: [], choices: [], buttons: [], figures: [] }; sections.push(s); } return s; };
  const secOf = (el) => headingOf(el.closest("section")) || "Page";
  for (const b of boxes) {
    if (!visible(b.el)) continue;
    const item = { label: clip(b.label, 80), value: clip(b.value, 60) };
    if (b.el.tagName === "SELECT") item.options = [...b.el.options].map((o) => clip(o.textContent, 40)).slice(0, 12);
    if (b.el.disabled || b.el.readOnly) item.locked = true;
    if (b.el.closest(".rtc-field")?.querySelector(".rtc-field-top em, .rtc-unit")) item.unit = clip(b.el.closest(".rtc-field").querySelector(".rtc-field-top em, .rtc-unit").textContent, 24);
    put(secOf(b.el)).boxes.push(item);
  }
  for (const el of pressables(root)) {
    const name = nameOf(el);
    if (name.length < 2 || CITATION.test(name)) continue;
    const s = put(secOf(el));
    if (el.matches("[role=radio], [role=tab]")) s.choices.push({ label: name, ...(chosen(el) ? { chosen: true } : {}) });
    else if (!s.buttons.includes(name)) s.buttons.push(el.disabled ? `${name} (not available now)` : name);
  }
  for (const el of root.querySelectorAll(".rtc-stat")) {
    if (!visible(el) || el.closest(OFF)) continue;
    put(secOf(el)).figures.push({ label: clip(el.querySelector("span")?.textContent, 60), value: clip(el.querySelector("strong")?.textContent, 60) });
  }
  let cut = 0;
  for (const s of sections) for (const [k, max] of [["boxes", 40], ["choices", 24], ["buttons", 20], ["figures", 24]]) { if (s[k].length > max) { cut += s[k].length - max; s[k] = s[k].slice(0, max); } if (!s[k].length) delete s[k]; }
  const alerts = [...root.querySelectorAll(".alert, .seci-flag, [role=alert], [role=status]")].filter((el) => visible(el) && !el.closest(OFF)).map((el) => clip(el.textContent, 200)).filter(Boolean).slice(0, 8);
  return {
    tab: tabLabel || tab,
    tabs: tabsOf().map((t) => t.label),
    step: currentStep() || undefined,
    steps: stepsOf().map((s) => ({ name: s.name, ...(s.note ? { note: s.note } : {}), ...(s.open ? { open: true } : {}), ...(s.done ? { done: true } : {}) })),
    heading: clip(root.querySelector("h1")?.textContent, 100) || undefined,
    sections: sections.filter((s) => s.boxes || s.choices || s.buttons || s.figures).slice(0, 30),
    ...(working() ? { working: true } : {}),
    ...(alerts.length ? { messages: alerts } : {}),
    ...(cut ? { cut: `${cut} more items not listed; read_section shows a section in full` } : {}),
  };
}

const settle = (ms = 450) => new Promise((r) => setTimeout(r, ms));
const pickOne = (list, name, what, { firstOfSame = false } = {}) => {
  const exact = list.filter((x) => same(x.name, name));
  const near = exact.length ? exact : list.filter((x) => within(x.name, name));
  if (near.length === 1) return { item: near[0] };
  // the same button shown twice on a step does the same thing: the first is pressed
  if (firstOfSame && exact.length > 1) return { item: exact[0] };
  if (!near.length) return { error: `No ${what} called “${name}” is on the page. On the page: ${list.map((x) => x.name).filter(Boolean).slice(0, 25).join("; ") || "none"}.` };
  return { error: `${near.length} ${what}s match “${name}”: ${near.map((x) => `${x.name}${x.section ? ` (section ${x.section})` : ""}`).slice(0, 8).join("; ")}. Name the section too.` };
};
const inSection = (list, section) => (section ? list.filter((x) => within(x.section, section)) : list);

export async function openTab(label) {
  const { item, error } = pickOne(tabsOf().map((t) => ({ ...t, name: t.label })), label, "tab");
  if (error) return { error };
  item.el.click();
  await settle(900);
  return { ok: `Opened the ${item.label} tab.` };
}

export async function openStep(name) {
  const steps = stepsOf();
  if (!steps.length) return { error: "This tab has no steps." };
  const { item, error } = pickOne(steps, name, "step");
  if (error) return { error };
  if (item.locked) return { error: `The step “${item.name}” cannot be opened yet${item.note ? ` (${item.note})` : ""}.` };
  item.el.click();
  await settle(900);
  return { ok: `Opened the step ${item.name}.` };
}

export async function setBox({ label, value, section = "" }, ctx = {}) {
  const boxes = inSection(allBoxes(ctx.tab, ctx.tabLabel).filter((b) => visible(b.el)).map((b) => ({ ...b, name: b.label })), section);
  const { item, error } = pickOne(boxes, label, "box");
  if (error) return { error };
  if (item.el.disabled || item.el.readOnly) return { error: `The box “${item.label}” is locked.` };
  if (item.el.type === "password") return { error: "Passwords are typed by the user only." };
  flash(item.el.closest(".rtc-field") || item.el);
  if (!fillBox(item.el, value)) return { error: `“${value}” is not one of the choices of “${item.label}”: ${[...item.el.options].map((o) => clip(o.textContent, 40)).join("; ")}.` };
  await settle();
  const now = item.el.tagName === "SELECT" ? clip(item.el.selectedOptions?.[0]?.textContent, 60) : item.el.value;
  return { ok: `“${item.label}” is now ${now}.` };
}

/** Press a button or a choice. ctx.confirm(text): asks the user before a button that sends, deletes or signs out. */
export async function press({ label, section = "" }, ctx = {}) {
  const list = inSection(pressables(main()).map((el) => ({ el, name: nameOf(el), section: headingOf(el.closest("section")) || "Page" })).filter((x) => x.name.length >= 2 && !CITATION.test(x.name)), section);
  const { item, error } = pickOne(list, label, "button", { firstOfSame: !section });
  if (error) return { error };
  if (item.el.disabled) return { error: `“${item.name}” is not available now.` };
  if (CONFIRM.test(item.name) && !(await ctx.confirm?.(item.name))) return { error: `The user did not allow pressing “${item.name}”.` };
  flash(item.el);
  item.el.click();
  await settle(700);
  return { ok: `Pressed “${item.name}”.` };
}

/** Whether the application is working: a spinner shows in the main area (the optimiser, a download, a reading). */
export const working = () => [...main().querySelectorAll(".spin")].some(visible);

/**
 * Wait, at most 90 seconds: until a text is on the page (until), or gone from it (untilGone), or,
 * with neither, until the application has finished working (it returns at once when it is not).
 */
export async function waitFor({ seconds = 5, until = "", untilGone = "" } = {}, ctx = {}) {
  const began = Date.now();
  const end = Date.now() + Math.min(90, Math.max(1, Number(seconds) || 5)) * 1000;
  const has = (t) => main().innerText.toLowerCase().includes(String(t).toLowerCase());
  while (Date.now() < end) {
    if (ctx.stopped?.()) return { error: "Stopped by the user." };
    if (until && has(until)) return { ok: `“${until}” is on the page.` };
    if (untilGone && !has(untilGone)) return { ok: `“${untilGone}” is no longer on the page.` };
    // a moment first: the spinner shows a little after the button is pressed
    if (!until && !untilGone && Date.now() - began > 1500 && !working()) return { ok: "The application has finished working." };
    await settle(500);
  }
  return { ok: until ? `Waited; “${until}” is not on the page yet.` : untilGone ? `Waited; “${untilGone}” is still on the page.` : "Waited; the application is still working. Wait again." };
}

/** The text of a section, as on screen. */
export function readSection(title) {
  const secs = [...main().querySelectorAll("section")].filter(visible).map((el) => ({ el, name: headingOf(el) })).filter((s) => s.name);
  const { item, error } = pickOne(secs, title, "section");
  if (error) return { error };
  flash(item.el);
  return { ok: clip(item.el.innerText, 3500) };
}
