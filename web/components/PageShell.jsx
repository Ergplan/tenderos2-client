import { Activity, FolderOpen, KeyRound, LayoutDashboard, UserRound, Users } from "lucide-react";
import Brand from "@/src/Brand";
import SignOutButton from "./SignOutButton";
import ThemeToggle from "@/src/ThemeToggle";
import ActivityPing from "./ActivityPing";
import AgentBox from "@/src/agent/AgentBox";
import HelpBot from "@/src/help/HelpBot";

/** Frame for the non-dashboard pages (library, compare, users, account). */
/** keyAdmin: the user may manage API keys (an administrator, or the tender's super admin on a demo). */
export default function PageShell({ user, active, title, eyebrow, actions, children, keyAdmin = false }) {
  const links = [
    ["dashboard", "/", LayoutDashboard, "Dashboard"],
    ["scenarios", "/scenarios", FolderOpen, "Saved scenarios"],
    ...(user?.role === "admin" ? [["users", "/admin/users", Users, "Users"], ["activity", "/admin/activity", Activity, "Activity"]] : []),
    ...(user?.role === "admin" || keyAdmin ? [["apiKeys", "/admin/api-keys", KeyRound, "API keys"]] : []),
    ["account", "/account", UserRound, "Account"],
  ];
  return (
    <div className="page">
      {user && <ActivityPing />}
      <header className="topbar">
        <a href="/" className="topbar-brand" aria-label="TenderOS home"><Brand size="sm" /></a>
        <nav>
          {links.map(([id, href, Icon, label]) => (
            <a key={id} href={href} className={active === id ? "active" : ""}><Icon size={14} /> {label}</a>
          ))}
        </nav>
        <div className="topbar-user">
          <ThemeToggle className="compact" />
          <span>{user?.name || user?.email}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="page-main">
        <div className="page-head">
          <div>
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            <h1>{title}</h1>
          </div>
          {actions && <div className="page-actions">{actions}</div>}
        </div>
        {children}
      </main>
      {user && <HelpBot tabLabel={typeof title === "string" ? title : ""}
        can={{ ask: !user.allowedTabs || user.allowedTabs.includes("helpAsk"), act: false, comment: !user.allowedTabs || user.allowedTabs.includes("comments") }} />}
      {user && <AgentBox page={title} />}
      <footer className="page-foot"><img src="/brand/tenderos-mark.png" alt="" width={18} height={18} /> TenderOS</footer>
    </div>
  );
}
