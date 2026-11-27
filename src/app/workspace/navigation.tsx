"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Crosshair,
  Trophy,
  Images,
  Ellipsis,
  Building2,
  History,
  Settings2,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronLeft,
} from "lucide-react";
import { useState, type ReactNode } from "react";

const primary = [
  { label: "Home", path: "", Icon: Home },
  { label: "Scrims", path: "/scrims", Icon: Crosshair },
  { label: "Tournaments", path: "/tournaments", Icon: Trophy },
  { label: "Templates", path: "/templates", Icon: Images },
];
const extra = [
  { label: "Team rosters", path: "/rosters", Icon: Building2 },
  { label: "Organisations", path: "/organisations", Icon: Building2 },
  { label: "Event History", path: "/history", Icon: History },
  { label: "Settings", path: "/settings", Icon: Settings2 },
];

export function WorkspaceShell({
  children,
  demoRole,
}: {
  children: ReactNode;
  demoRole: string | null;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [openMore, setOpenMore] = useState(false);
  const active = [...primary, ...extra].find(
    (item) =>
      pathname === "/workspace" + item.path ||
      (item.path && pathname.startsWith("/workspace" + item.path + "/")),
  );
  const nested = pathname.split("/").filter(Boolean).length > 2;
  const roleForm = demoRole && (
    <form action="/local-role" method="post" className="grid gap-2">
      <label className="text-xs text-slate-300">
        Local workspace role
        <select name="role" defaultValue={demoRole} key={demoRole}>
          <option value="owner">Organisation owner</option>
          <option value="staff">Staff member</option>
        </select>
      </label>
      <button className="secondary">Switch role</button>
    </form>
  );
  const renderLink = (
    { label, path, Icon }: (typeof primary)[number],
    compact = false,
  ) => (
    <Link
      href={"/workspace" + path}
      key={path}
      onClick={() => setOpenMore(false)}
      aria-label={label}
      aria-current={active?.path === path ? "page" : undefined}
      className={compact ? "bottom-link" : "shell-link"}
      title={label}
    >
      <Icon size={18} aria-hidden="true" />
      <span className={!compact && collapsed ? "sr-only" : undefined}>
        {label}
      </span>
    </Link>
  );
  return (
    <div
      className={
        "min-h-dvh lg:grid " +
        (collapsed
          ? "lg:grid-cols-[4.5rem_minmax(0,1fr)]"
          : "lg:grid-cols-[13rem_minmax(0,1fr)]")
      }
    >
      <aside className="hidden h-dvh flex-col gap-6 border-r border-slate-800/80 bg-[#101625] p-3 lg:sticky lg:top-0 lg:flex">
        <div className="flex items-center justify-between gap-2 px-1">
          {!collapsed && (
            <Link
              href="/workspace"
              className="text-sm font-black tracking-tight"
            >
              FF <span className="text-indigo-300">Points Maker</span>
            </Link>
          )}
          <button
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed(!collapsed)}
            className="icon-action"
          >
            {collapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </button>
        </div>
        <nav aria-label="Workspace" className="grid gap-1">
          {[...primary, ...extra].map((item) => renderLink(item))}
        </nav>
        {!collapsed && (
          <div className="mt-auto border-t border-slate-800 pt-4">
            {roleForm}
          </div>
        )}
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex min-h-14 items-center gap-2 border-b border-slate-800 bg-[#0c101c]/95 px-4 backdrop-blur lg:hidden [padding-top:env(safe-area-inset-top)]">
          {nested && (
            <Link
              href={"/workspace" + (active?.path ?? "")}
              aria-label="Back to section"
              className="icon-action"
            >
              <ChevronLeft size={22} />
            </Link>
          )}
          <span className="font-black tracking-tight">
            {nested
              ? (active?.label ?? "Workspace")
              : active?.label === "Home"
                ? "FF Points Maker"
                : (active?.label ?? "FF Points Maker")}
          </span>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-7xl p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:p-7 sm:pb-24 lg:p-10">
          {children}
        </main>
      </div>
      {openMore && (
        <div
          className="fixed inset-0 z-30 lg:hidden"
          onClick={() => setOpenMore(false)}
        >
          <section
            aria-label="More workspace options"
            className="absolute inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] grid gap-3 rounded-xl border border-slate-700 bg-[#121a2c] p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <nav className="grid gap-1" aria-label="More pages">
              {extra.map((item) => renderLink(item))}
            </nav>
            {roleForm}
          </section>
        </div>
      )}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-800 bg-[#101625] px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {primary.map((item) => renderLink(item, true))}
        <button
          type="button"
          className="bottom-link"
          onClick={() => setOpenMore(!openMore)}
          aria-expanded={openMore}
        >
          <Ellipsis size={18} />
          More
        </button>
      </nav>
    </div>
  );
}
