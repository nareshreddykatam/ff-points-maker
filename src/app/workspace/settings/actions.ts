"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";

export async function updateProfile(form: FormData) {
  const { client, userId } = await requireSession();
  const name = form.get("display_name");
  if (typeof name !== "string" || name.trim().length > 80)
    redirect("/workspace/settings?notice=invalid");
  const { error } = await client
    .from("profiles")
    .update({ display_name: name.trim() || null })
    .eq("user_id", userId);
  redirect(`/workspace/settings?notice=${error ? "error" : "saved"}`);
}
