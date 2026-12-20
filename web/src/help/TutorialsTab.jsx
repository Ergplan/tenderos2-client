"use client";
// The Video tutorial tab (docs/HELP.md): the recorded walk-throughs, played in the page. Every
// user sees every recording; one about a tab outside the user's licence says so. The
// files are in web/public/tutorials and are served to signed-in users only.
import React from "react";
import { CirclePlay } from "lucide-react";
import { TUTORIALS, outsideLicence } from "./tutorials.js";
import "./help.css";

/** allowed: the tabs the user may open (a Set of tab ids). Every recording shows; one about a tab outside them says so. */
export default function TutorialsTab({ allowed = null }) {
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
          {outsideLicence(t, allowed) && <p className="rtc-note" data-testid={`tutorial-outside-${t.id}`}>This recording is about a tab that is not part of your licence. You can watch it; your administrator can add the tab.</p>}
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
