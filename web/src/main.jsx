"use client";
// The TenderOS workspace: the sidebar (jouleWise design) and its four products. Each tab owns its
// state, progress and errors; this shell only routes between them, applies tab access and
// signs out. The legacy FDRE tabs (yield assessment, EYA report, custom dispatch and the
// rest) are not part of this application.
import React, { useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeftRight, BatteryCharging, Clock3, FileStack, FlaskConical, FolderOpen, Gavel, Inbox as InboxIcon, KeyRound, Newspaper, Lock, LogOut, Radar, Scale, Sun, SunMoon, MoonStar, UserRound, UserCog, Users, ClipboardList, MessageSquarePlus, TrainFront, CirclePlay } from "lucide-react";
import { flushActivity, startActivityTracker, trackEvent } from "./activity";
import "./styles.css";
import "./chartTheme";
import RtcTab from "./rtc/RtcTab";
import BessTab from "./bess/BessTab";
import BidTab from "./bid/BidTab";
import SeciTab from "./seci/SeciTab";
import CfdTab from "./cfd/CfdTab.jsx";
import FdrexTab from "./fdrex/FdrexBidTab.jsx";
import PeakTab from "./peak/PeakBidTab.jsx";
import DmrcTab from "./dmrc/DmrcBidTab.jsx";
import WhatIfTab from "./whatif/WhatIfTab";
import RecentTendersTab from "./market/RecentTendersTab";
import NewTendersTab from "./market/NewTendersTab.jsx";
import Brand from "./Brand";
import ThemeToggle from "./ThemeToggle";
import { ALL_ACCESS_IDS, ALL_TAB_IDS } from "../lib/tabs";
import { authApi } from "./scenarios/client";
import useTeamModeState from "./team/useTeamMode";
import FieldPings from "./team/FieldPings";
import EvidenceLayer from "./evidence/EvidenceLayer";
import FieldLocks from "./team/FieldLocks";
import Inbox from "./team/Inbox";
import TeamSetup from "./team/TeamSetup";
import FeedbackMode from "./feedback/FeedbackMode";
import ChangeRequests from "./feedback/ChangeRequests";
import useChangeRequests from "./feedback/useChangeRequests";
import AgentBox from "./agent/AgentBox";
import HelpBot from "./help/HelpBot";
import TutorialsTab from "./help/TutorialsTab";
import { COMMENTS, sentNotice } from "./help/api";

const TABS = [
  ["tenderBid", Gavel, "Tender to Bid"],
  ["rtc", Clock3, "Round the Clock"],
  ["seciRtc", FileStack, "SECI RTC tender"],
  ["bessTender", BatteryCharging, "BESS Tender"],
  ["cfd", Scale, "CfD Bid"],
  ["cfdOwnSolar", Sun, "CfD Own Solar"],
  ["fdrex", MoonStar, "FDRE-X Bid"],
  ["peak", SunMoon, "Peak Solar Bid"],
  ["dmrc", TrainFront, "DMRC Bid"],
  ["whatIf", FlaskConical, "What-if analysis"],
  ["newTenders", Radar, "New tenders"],
  ["recentTenders", Newspaper, "Recent tenders"],
];

const ZONE_WORDS = { intake: ["Intake zone", "Tender reading with cloud models; the bid work is in the core zone"], core: ["Core zone", "The bid workspace on your network: no cloud model reaches it"], all: ["Single installation", "Tender reading and the bid workspace together"] };

/** The installation's zone and version (docs/enterprise/ARCHITECTURE.md), from /api/health. */
function ZoneBadge() {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    fetch("/api/health", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).then(setInfo).catch(() => setInfo(null));
  }, []);
  if (!info) return null;
  const [word, detail] = ZONE_WORDS[info.zone] || ZONE_WORDS.all;
  return (
    <div className={`zone-badge zone-${info.zone || "all"}`} title={detail} data-testid="zone-badge" data-zone={info.zone || "all"}>
      <span>{word}</span><small>v{info.version || "dev"}{info.zone === "core" ? " · patched under AMC" : ""}</small>
    </div>
  );
}

function Sidebar({ activeTab, setActiveTab, user, allowed, team, onInbox, feedbackOn, onFeedback, openRequests }) {
  return (
    <aside className="sidebar">
      <a href="/" className="brand sidebar-brand" aria-label="TenderOS home"><Brand /></a>
      <ZoneBadge />
      <div className="side-section">
        <h3>Workspace</h3>
        <nav className="side-nav">
          {TABS.map(([id, Icon, label]) => {
            const ok = allowed.has(id);
            return (
              <button key={id} type="button" className={`${activeTab === id ? "active" : ""} ${ok ? "" : "nav-locked"}`} onClick={() => setActiveTab(id)}
                title={ok ? undefined : "Contact Administrator for access"} aria-disabled={!ok}>
                {ok ? <Icon size={15} /> : <Lock size={15} />}
                <span className="nav-label">{label}{!ok && <small>Contact Administrator</small>}</span>
              </button>
            );
          })}
        </nav>
      </div>
      {!user?.client && (
      <div className="side-section">
        <h3>Team</h3>
        <nav className="side-nav">
          <button type="button" className={activeTab === "teamSetup" ? "active" : ""} onClick={() => setActiveTab("teamSetup")} data-testid="nav-team-setup">
            <UserCog size={15} /><span className="nav-label">Team setup</span>
          </button>
          <button type="button" onClick={onInbox} data-testid="nav-messages">
            <InboxIcon size={15} /><span className="nav-label">Messages{team?.me ? <small>as {team.me.name}</small> : null}</span>
            {team?.box?.unread > 0 && <span className="side-badge" data-testid="messages-unread">{team.box.unread}</span>}
          </button>
        </nav>
      </div>
      )}
      {allowed.has("comments") && (
      <div className="side-section">
        <h3>Comments</h3>
        <nav className="side-nav">
          <button type="button" className={feedbackOn ? "fb-nav-on" : ""} onClick={onFeedback} data-testid="nav-feedback" aria-pressed={feedbackOn}>
            <MessageSquarePlus size={15} /><span className="nav-label">{feedbackOn ? "Comments on: click a section" : "Send a comment"}<small>click any section and say what to change</small></span>
          </button>
        </nav>
      </div>
      )}
      {allowed.has("tutorials") && (
      <div className="side-section">
        <h3>Help</h3>
        <nav className="side-nav">
          <button type="button" className={activeTab === "tutorials" ? "active" : ""} onClick={() => setActiveTab("tutorials")} data-testid="nav-tutorials">
            <CirclePlay size={15} /><span className="nav-label">Video tutorial</span>
          </button>
        </nav>
      </div>
      )}
      {!user?.client && (
      <div className="side-section">
        <h3>Feedback</h3>
        <nav className="side-nav">
          <button type="button" className={activeTab === "changeRequests" ? "active" : ""} onClick={() => setActiveTab("changeRequests")} data-testid="nav-change-requests">
            <ClipboardList size={15} /><span className="nav-label">Change requests</span>
            {openRequests > 0 && <span className="side-badge" data-testid="requests-open">{openRequests}</span>}
          </button>
        </nav>
      </div>
      )}
      <div className="side-section">
        <h3>Library</h3>
        <nav className="side-nav">
          <a href="/scenarios"><FolderOpen size={15} /> Saved scenarios</a>
          {user?.role === "admin" && <a href="/admin/users"><Users size={15} /> Users</a>}
          {user?.role === "admin" && <a href="/admin/activity"><Activity size={15} /> Activity</a>}
          {(user?.role === "admin" || team?.me?.super_admin) && <a href="/admin/api-keys" data-testid="nav-api-keys"><KeyRound size={15} /> API keys</a>}
        </nav>
      </div>
      <div className="side-section side-theme"><ThemeToggle /></div>
      {user?.demo1Url && (
        <div className="side-section">
          <nav className="side-nav"><a href={user.demo1Url} data-testid="nav-demo1"><ArrowLeftRight size={15} /> Demo 1 <small>administrators only</small></a></nav>
        </div>
      )}
      {user?.switchUrl && (
        <div className="side-section">
          <nav className="side-nav"><a href={user.switchUrl}><ArrowLeftRight size={15} /> Switch app</a></nav>
        </div>
      )}
      {user && !user.demo && (
        <div className="side-section side-user">
          <a href="/account" className="side-user-link"><UserRound size={15} /><span><strong>{user.name || user.email}</strong><small data-testid="side-licence">{user.client ? `${user.org} · demo licence${user.expires_at ? ` until ${new Date(user.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}` : user.role}</small></span></a>
          <button type="button" className="rtc-icon-btn" title="Sign out" onClick={async () => { await flushActivity(); await authApi.logout().catch(() => {}); window.location.href = "/login"; }}><LogOut size={15} /></button>
        </div>
      )}
    </aside>
  );
}

function Restricted({ label, contacts = [] }) {
  return (
    <section className="restricted">
      <Lock size={28} />
      <span className="rtc-index">RESTRICTED</span>
      <h2>{label}</h2>
      <p>Your account does not have access to this tab. <strong>Contact Administrator</strong> to have it enabled.</p>
      {contacts.length > 0 && (
        <ul>
          {contacts.map((c) => (
            <li key={c.email}><a href={`mailto:${c.email}?subject=${encodeURIComponent(`TenderOS access: ${label}`)}`}>{c.name || c.email}</a>{c.name && <small>{c.email}</small>}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

const fmtDay = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/**
 * The bar over every screen: the beta notice and disclaimer, and for a demo licence the trial
 * period (from the account's creation to its end date) with the days left.
 */
export function BetaBar({ user }) {
  const end = user?.expires_at ? new Date(user.expires_at) : null;
  const start = user?.created_at ? new Date(user.created_at) : null;
  const left = end ? Math.max(0, Math.ceil((end.getTime() - Date.now()) / 86400000)) : null;
  return (
    <div className="beta-bar" role="note" data-testid="beta-bar">
      <span className="beta-chip">Beta version for demo</span>
      <span className="beta-text">Check every result independently before using it in a bid application. Joulewise shall not be held accountable for any mistakes in the results.</span>
      {end && (
        <span className={`beta-trial ${left <= 3 ? "ending" : ""}`} data-testid="trial-period">
          Trial period: {start ? `${fmtDay(start)} – ` : "until "}{fmtDay(end)} · {left === 0 ? "ends today" : `${left} day${left === 1 ? "" : "s"} left`}
        </span>
      )}
      {!end && user?.client && <span className="beta-trial" data-testid="trial-period">Trial period: no end date set</span>}
    </div>
  );
}

const MODULE_TAB = { rtc: "rtc", bess: "bessTender", seci: "seciRtc", cfd: "cfd", cfdOwnSolar: "cfdOwnSolar", fdrex: "fdrex", peak: "peak", dmrc: "dmrc" };

export default function App({ user = null, initialScenario = null }) {
  const allowed = useMemo(() => new Set(user?.allowedTabs ?? ALL_ACCESS_IDS), [user]);
  const firstAllowed = TABS.map((t) => t[0]).find((id) => allowed.has(id)) || "tenderBid";
  const [activeTab, setActiveTab] = useState(() => MODULE_TAB[initialScenario?.scenario?.module] || firstAllowed);
  useEffect(() => { startActivityTracker(); }, []);
  useEffect(() => { if (allowed.has(activeTab)) trackEvent("tab", { tab: activeTab }); }, [activeTab, allowed]);
  const canView = activeTab === "teamSetup" || activeTab === "changeRequests" || allowed.has(activeTab);
  // team mode: pings on every input box, the Messages drawer and Team setup
  const team = useTeamModeState(ALL_TAB_IDS.includes(activeTab) ? activeTab : null);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [focus, setFocus] = useState(null);
  const [notice, setNotice] = useState("");
  const tabLabel = TABS.find((t) => t[0] === activeTab)?.[2] || (activeTab === "teamSetup" ? "Team setup" : activeTab === "changeRequests" ? "Change requests" : activeTab === "tutorials" ? "Video tutorial" : "");
  // feedback on any section: the change requests, and whether feedback mode is on
  const requests = useChangeRequests(Boolean(team?.me));
  const [feedbackOn, setFeedbackOn] = useState(false);
  const opened = (module) => (initialScenario?.scenario?.module === module ? initialScenario : null);
  return (
    <div className="app-shell">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} user={user} allowed={allowed} team={team} onInbox={() => setInboxOpen((o) => !o)}
        feedbackOn={feedbackOn} onFeedback={() => setFeedbackOn((o) => !o)} openRequests={requests.counts.open || 0} />
      <main>
        <BetaBar user={user} />
        {!canView && <Restricted label={TABS.find((t) => t[0] === activeTab)?.[2] || "This tab"} contacts={user?.adminContacts} />}
        {canView && activeTab === "tenderBid" && <BidTab user={user} openTab={(id) => { if (allowed.has(id)) setActiveTab(id); }} />}
        {canView && activeTab === "rtc" && <RtcTab user={user} initialScenario={opened("rtc")} />}
        {canView && activeTab === "seciRtc" && <SeciTab initialScenario={opened("seci")} />}
        {canView && activeTab === "bessTender" && <BessTab initialScenario={opened("bess")} />}
        {canView && activeTab === "cfd" && <CfdTab key="cfd" initialScenario={opened("cfd")} />}
        {canView && activeTab === "cfdOwnSolar" && <CfdTab key="cfdOwnSolar" variant="ownSolar" initialScenario={opened("cfdOwnSolar")} />}
        {canView && activeTab === "fdrex" && <FdrexTab initialScenario={opened("fdrex")} />}
        {canView && activeTab === "peak" && <PeakTab initialScenario={opened("peak")} />}
        {canView && activeTab === "dmrc" && <DmrcTab initialScenario={opened("dmrc")} />}
        {canView && activeTab === "whatIf" && <WhatIfTab />}
        {canView && activeTab === "newTenders" && <NewTendersTab />}
        {canView && activeTab === "recentTenders" && <RecentTendersTab />}
        {activeTab === "teamSetup" && <TeamSetup team={team} />}
        {activeTab === "tutorials" && <TutorialsTab allowed={allowed} />}
        {activeTab === "changeRequests" && <ChangeRequests team={team} requests={requests} onFeedback={() => setFeedbackOn(true)} />}
      </main>
      {/* a comment on any section, from any signed-in user: kept and emailed to the people who maintain this installation (docs/COMMENTS.md) */}
      <FeedbackMode on={feedbackOn && canView && allowed.has("comments")} tab={activeTab} tabLabel={tabLabel} requests={COMMENTS} team={null} onOff={() => setFeedbackOn(false)}
        note="Sent to the TenderOS team." onSaved={(item) => setNotice(sentNotice(item))} />
      {canView && ALL_TAB_IDS.includes(activeTab) && (
        <FieldPings tab={activeTab} tabLabel={tabLabel} team={team} focus={focus} onFocused={(msg) => { setFocus(null); setNotice(msg || ""); }} />
      )}
      {canView && ALL_TAB_IDS.includes(activeTab) && <EvidenceLayer tab={activeTab} tabLabel={tabLabel} team={team} />}
      {canView && ALL_TAB_IDS.includes(activeTab) && <FieldLocks key={activeTab} tab={activeTab} tabLabel={tabLabel} />}
      {inboxOpen && (
        <Inbox team={team} onClose={() => setInboxOpen(false)}
          onOpen={(n) => { setInboxOpen(false); if (allowed.has(n.tab)) { setActiveTab(n.tab); setFocus({ tab: n.tab, key: n.thread_key, step: n.step, place: n.place }); } else setNotice(`You have no access to ${n.place || n.tab}.`); }} />
      )}
      {notice && <div className="alert page-alert team-notice" role="status" onClick={() => setNotice("")}>{notice}</div>}
      {/* the help bot: ask a question, or give a comment by clicking a section, drawing a circle or writing (docs/HELP.md) */}
      <HelpBot tab={activeTab} tabLabel={tabLabel} onPick={canView ? () => setFeedbackOn(true) : null} onNotice={setNotice}
        can={{ ask: allowed.has("helpAsk"), act: allowed.has("helpAgent"), comment: allowed.has("comments") }} />
      <AgentBox page={tabLabel} />
    </div>
  );
}
