"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  ["Dashboard", ""],
  ["Daily Scrims", "/scrims"],
  ["Tournaments", "/tournaments"],
  ["Organisations", "/organisations"],
  ["Templates", "/templates"],
  ["Event History", "/history"],
  ["Settings", "/settings"],
];

export function Navigation({ admin }: { admin: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Workspace" className="flex flex-wrap gap-1 md:grid">
      {(admin ? [...links, ["Platform admin", "/admin"]] : links).map(
        ([label, suffix]) => {
          const href = "/workspace" + suffix;
          const current =
            path === href || (!!suffix && path.startsWith(href + "/"));
          return (
            <Link
              href={href}
              key={href}
              aria-current={current ? "page" : undefined}
              className={`rounded-md px-3 py-2.5 text-sm font-semibold transition-colors ${current ? "bg-lime-300 text-zinc-950" : "text-zinc-300 hover:bg-zinc-800 hover:text-white"}`}
            >
              {label}
            </Link>
          );
        },
      )}
    </nav>
  );
}
