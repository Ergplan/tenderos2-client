"use client";
// The Video tutorial tab (docs/HELP.md): the recorded walk-throughs, played in the page. The
// files are in web/public/tutorials and are served to signed-in users only.
import React from "react";
import { CirclePlay } from "lucide-react";
import "./help.css";

export const TUTORIALS = [
  {
    id: "tender-to-bid",
    title: "From tender to bid: working a bid step by step",
    length: "about 3 minutes, with a spoken commentary and captions",
    src: "/tutorials/tender-to-bid-tutorial.mp4",
    covers: [
      "The sidebar's tabs and the numbered steps of a bid",
      "Tender and documents, and the bid conditions with their pages",
      "Bid inputs: the step at a glance, and making a choice",
      "Design and Finance inputs: your own figures, or benchmarks",
      "Size: the optimiser and its result",
      "Financial model, the Excel workbook, the bid forms, and saving the bid",
    ],
  },
  {
    id: "fdrex-arena",
    title: "FDRE-X bid and the Arena",
    length: "about 4 minutes, with a spoken commentary and captions",
    src: "/tutorials/fdrex-arena-tutorial.mp4",
    covers: [
      "The FDRE-X Bid tab's ten steps: the tender, the conditions, Bid inputs, Design and Finance inputs",
      "Size: the optimiser sizing solar, wind and battery, and its result",
      "The Arena: the four questions, the sites, the scenarios and the tariff bands",
      "The race: riders, callouts and the commentary",
      "The results: each band and site, a plan in words, opening it in the bid, the Excel download",
      "Bid forms",
    ],
  },
  {
    id: "help-bot",
    title: "The help button: ask, do it for me, comment",
    length: "about 3 minutes, with a spoken commentary and captions",
    src: "/tutorials/help-bot-tutorial.mp4",
    covers: [
      "The button at the bottom right of every page, and the panel's three sides",
      "Asking: a ready answer, “did this answer your question?”, choosing what you mean, an answer by Claude, a question sent on to the TenderOS team",
      "Do it for me: the assistant fills the empty inputs with benchmarks and sizes the plant, step by step",
      "Your key assumptions in one place",
      "Commenting by drawing a circle on the page, by clicking a section, or by just writing",
    ],
  },
];

export default function TutorialsTab() {
  return (
    <>
      <section className="story-hero">
        <div>
          <div className="eyebrow"><CirclePlay size={13} /> Help</div>
          <h1 data-testid="tutorials-title">Video tutorial</h1>
          <p>Short recordings of how to use TenderOS. Press play; the full-screen button is at the bottom right of the player.</p>
        </div>
      </section>
      {TUTORIALS.map((t, i) => (
        <section className="rtc-section tut-section" key={t.id}>
          <header><div><span className="rtc-index">{i + 1}</span><h2>{t.title}</h2></div><p>{t.length}</p></header>
          <div className="tut-body">
            <video className="tut-video" controls preload="metadata" data-testid={`tutorial-${t.id}`}>
              <source src={t.src} type="video/mp4" />
              Your browser cannot play this video.
            </video>
            <div className="tut-covers">
              <strong>What it shows</strong>
              <ol>{t.covers.map((c) => <li key={c}>{c}</li>)}</ol>
            </div>
          </div>
        </section>
      ))}
    </>
  );
}
