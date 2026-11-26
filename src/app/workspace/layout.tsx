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
      {children}
    </WorkspaceShell>
  );
}
