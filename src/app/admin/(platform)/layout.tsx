import type { ReactNode } from "react";
import { requireSession } from "@/lib/auth/session";
import { notFound } from "next/navigation";
import { isApprovedUiEnabled } from "@/lib/ui/feature-flags";

export default async function PlatformLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { client } = await requireSession("/admin/login");
  const { data } = await client.rpc("is_platform_admin");
  if (data !== true) notFound();
  return (
    <div
      className={isApprovedUiEnabled() ? "approved-ui min-h-dvh" : "min-h-dvh"}
    >
      <header className="border-b border-slate-800 px-5 py-4 font-black">
        FF Points Maker <span className="text-indigo-300">Platform</span>
      </header>
      <nav
        aria-label="Platform sections"
        className="mx-auto flex max-w-6xl flex-wrap gap-2 border-b border-slate-800 px-4 py-3"
      >
        {[
          ["Overview", "overview"],
          ["Users", "users"],
          ["Organisations", "organisations"],
          ["GFX Templates", "templates"],
          ["Audit history", "audit"],
        ].map(([label, key]) => (
          <a
            className="secondary"
            key={key}
            href={
              key === "templates" ? "/admin/gfx-templates" : `/admin#${key}`
            }
          >
            {label}
          </a>
        ))}
      </nav>
      <main className="mx-auto max-w-6xl p-4 sm:p-8">{children}</main>
    </div>
  );
}
