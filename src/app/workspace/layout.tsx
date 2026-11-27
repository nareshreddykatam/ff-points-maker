import type { ReactNode } from "react";
import { requireSession } from "@/lib/auth/session";
import { WorkspaceShell } from "./navigation";
export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { demoRole } = await requireSession();
  return (
    <WorkspaceShell demoRole={demoRole === "admin" ? null : demoRole}>
      {process.env.NODE_ENV === "production" && (
        <p className="mb-4 rounded border border-lime-300/30 px-3 py-2 text-sm text-lime-200">
          Private beta
        </p>
      )}
      {children}
    </WorkspaceShell>
  );
}
