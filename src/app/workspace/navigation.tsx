"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Crosshair, Trophy, Ellipsis, ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

const destinations = [
  { label: "Home", path: "", Icon: Home },
  { label: "Scrims", path: "/scrims", Icon: Crosshair },
  { label: "Tournaments", path: "/tournaments", Icon: Trophy },
  { label: "More", path: "/more", Icon: Ellipsis },
];
const home = "/workspace";

export function WorkspaceShell({
  children,
  demoRole,
}: {
  children: ReactNode;
  demoRole: string | null;
}) {
  const pathname = usePathname();
  const section = pathname.slice(home.length).split("/")[1];
  const active =
    destinations.find((item) => item.path === `/${section}`)?.path ??
    (section ? "/more" : "");
  const nested = pathname.split("/").filter(Boolean).length > 2;
  function links(mobile = false) {
    return destinations.map(({ label, path, Icon }) => (
      <Link
        key={path}
        href={home + path}
        aria-current={path === active ? "page" : undefined}
        className={mobile ? "bottom-link" : "shell-link"}
      >
        <Icon size={19} aria-hidden="true" />
        <span>{label}</span>
      </Link>
    ));
  }
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[12rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-r border-zinc-800 bg-zinc-900 px-3 py-6 lg:flex">
        <Link className="flex items-center gap-2 px-2 font-bold" href={home}>
          <Crosshair size={20} className="text-lime-300" aria-hidden="true" />{" "}
          FF Points Maker
        </Link>
        <nav aria-label="Workspace" className="grid gap-1">
          {links()}
        </nav>
        {demoRole && (
          <form
            action="/local-role"
            method="post"
            className="mt-auto grid gap-2"
          >
            <label>
              Local workspace role
              <select name="role" defaultValue={demoRole} key={demoRole}>
                <option value="owner">Organisation owner</option>
                <option value="staff">Staff member</option>
              </select>
            </label>
            <button className="secondary">Switch role</button>
          </form>
        )}
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex min-h-14 items-center gap-2 border-b border-zinc-800 bg-zinc-950 px-4 lg:hidden">
          {nested && (
            <Link
              href={home + active}
              aria-label="Back to section"
              className="icon-action"
            >
              <ChevronLeft size={21} />
            </Link>
          )}
          <span className="font-bold">FF Points Maker</span>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-6xl px-4 pt-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-7 lg:px-9 lg:py-9">
          {children}
        </main>
      </div>
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-zinc-800 bg-zinc-900 px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {links(true)}
      </nav>
    </div>
  );
}
