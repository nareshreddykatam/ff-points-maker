import type { ReactNode } from "react";
import { requireSession } from "@/lib/auth/session";
import { WorkspaceShell } from "./navigation";
import { isApprovedUiEnabled } from "@/lib/ui/feature-flags";
export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { demoRole, sharedWorkspace, localUiFixture } = await requireSession();
  const approvedUi = isApprovedUiEnabled();
  return (
    <div className={approvedUi ? "approved-ui" : undefined}>
      <WorkspaceShell demoRole={demoRole === "admin" ? null : demoRole}>
        {localUiFixture ? (
          <p
            className="mb-4 rounded border border-amber-400/40 bg-amber-950/40 px-3 py-2 text-sm text-amber-100"
            role="status"
          >
            Local UI fixture · changes stay in a temporary local file and are
            not saved to Supabase.
          </p>
        ) : sharedWorkspace ? (
          <p className="mb-4 text-xs text-slate-400">
            Shared development workspace. Other visitors can see entries and
            screenshots added here.
          </p>
        ) : (
          process.env.NODE_ENV === "production" && (
            <p className="mb-4 rounded border border-lime-300/30 px-3 py-2 text-sm text-lime-200">
              Private beta
            </p>
          )
        )}
        {children}
      </WorkspaceShell>
    </div>
  );
}
