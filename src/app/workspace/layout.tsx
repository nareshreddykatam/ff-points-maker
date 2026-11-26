import type { ReactNode } from "react";
import { requireSession } from "@/lib/auth/session";
import { Navigation } from "./navigation";

export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { client } = await requireSession();
  const { data: admin } = await client.rpc("is_platform_admin");
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="border-b border-zinc-800 bg-zinc-900 px-4 py-5 md:border-r md:border-b-0 md:px-5 md:py-8">
        <p className="mb-4 text-xl font-black tracking-tight md:mb-8">
          FF <span className="text-lime-300">Points Maker</span>
        </p>
        <Navigation admin={admin === true} />
      </aside>
      <main className="mx-auto w-full max-w-7xl p-5 sm:p-8">{children}</main>
    </div>
  );
}
