import type { ReactNode } from "react";
import { requireSession } from "@/lib/auth/session";
import { Navigation } from "./navigation";

export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { client, demoRole } = await requireSession();
  const { data: admin } = await client.rpc("is_platform_admin");
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="border-b border-zinc-800 bg-zinc-900 px-4 py-5 md:sticky md:top-0 md:h-dvh md:overflow-y-auto md:border-r md:border-b-0 md:px-5 md:py-8">
        <div className="mb-5 flex items-center gap-3 md:mb-9">
          <span
            aria-hidden="true"
            className="grid size-10 place-items-center rounded-md bg-lime-300 text-sm font-black text-zinc-950"
          >
            FF
          </span>
          <p className="text-lg font-black tracking-tight">Points Maker</p>
        </div>
        <Navigation admin={admin === true} />
        {demoRole && (
          <form
            action="/local-role"
            method="post"
            className="mt-7 grid gap-2 border-t border-zinc-700 pt-4"
          >
            <label>
              Local demo role
              <select name="role" key={demoRole} defaultValue={demoRole}>
                <option value="owner">Organisation owner</option>
                <option value="staff">Staff member</option>
                <option value="admin">Super Admin</option>
              </select>
            </label>
            <button className="action">Switch role</button>
          </form>
        )}
      </aside>
      <main className="mx-auto w-full min-w-0 max-w-7xl p-4 sm:p-8 xl:p-10">
        {children}
      </main>
    </div>
  );
}
