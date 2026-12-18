// The DMRC ORE/01 bid formats as full letters: the RfS wording of each format of Section 9 with its
// blanks filled from the bid, for the in-app letter view (BidForms.jsx), the Word file
// (app/api/dmrc/letters) and the PDF (engine /api/bid/document/pdf). The same module shape as the
// Peak Solar letters (web/src/peak/letters/). The template syntax and the letter engine are
// web/src/seci/letters/index.js (letterFrom); the blanks' values come from ../formats.js blankValue.
// One file per format (9.1 to 9.20; 9.13 is not used).
import { letterFrom } from "../../seci/letters/index.js";
import { FORMATS, applies, blankValue } from "../formats.js";
import f91 from "./9.1.js";
import f92 from "./9.2.js";
import f92a from "./9.2A.js";
import f92b from "./9.2B.js";
import f93 from "./9.3.js";
import f93a from "./9.3A.js";
import f93b from "./9.3B.js";
import f94 from "./9.4.js";
import f95 from "./9.5.js";
import f96 from "./9.6.js";
import f97 from "./9.7.js";
import f98 from "./9.8.js";
import f98a from "./9.8A.js";
import f99 from "./9.9.js";
import f910 from "./9.10.js";
import f911 from "./9.11.js";
import f912 from "./9.12.js";
import f914 from "./9.14.js";
import f915 from "./9.15.js";
import f916 from "./9.16.js";
import f917 from "./9.17.js";
import f918 from "./9.18.js";
import f919 from "./9.19.js";
import f920 from "./9.20.js";

export { letterHtml, LETTER_CSS, parseTemplate, segments, textFromNodes, tokensOf } from "../../seci/letters/index.js";

export const TEMPLATES = {
  "9.1": f91, "9.2": f92, "9.2A": f92a, "9.2B": f92b, "9.3": f93, "9.3A": f93a, "9.3B": f93b, "9.4": f94, "9.5": f95, "9.6": f96,
  "9.7": f97, "9.8": f98, "9.8A": f98a, "9.9": f99, "9.10": f910, "9.11": f911, "9.12": f912, "9.14": f914, "9.15": f915,
  "9.16": f916, "9.17": f917, "9.18": f918, "9.19": f919, "9.20": f920,
};

/** What a letter prints in a blank that does not concern this bid (a consortium's row in a single company's sheet). */
export const NA_IN_LETTER = "Not applicable";

/** The values of a format's blanks as the letter prints them (field key -> text). */
export function letterValues(state, format) {
  const out = {};
  for (const field of format.fields) {
    const b = blankValue(state, format, field);
    out[field.key] = b.source === "na" ? NA_IN_LETTER : b.value;
  }
  return out;
}

/** A format as a letter (web/src/seci/letters/index.js letterFrom, with this pack's blanks). */
export function letterOf(state, format) {
  const template = TEMPLATES[format.id];
  if (!template) return null;
  return letterFrom(state, format, template, letterValues(state, format));
}

/** The letters of every format this bid needs, in pack order. */
export function lettersForBid(state) {
  return FORMATS.filter((f) => TEMPLATES[f.id] && ["yes", "choose"].includes(applies(state, f))).map((f) => letterOf(state, f));
}
