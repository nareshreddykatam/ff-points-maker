"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";

export async function manageResult(
  id: string,
  group: string,
  match: number,
  version: number,
  operation: "approve" | "finalise" | "resolve",
  form: FormData,
) {
  const { client } = await requireSession();
  const path = `/workspace/tournaments/${id}/${group}?match=${match}`;
  const base = { target_group: group };
  const { error } =
    operation === "approve"
      ? await client.rpc("approve_tournament_match", {
          ...base,
          match_no: match,
          target_version: version,
        })
      : operation === "finalise"
        ? await client.rpc("finalise_qualification", base)
        : await client.rpc("resolve_qualification_correction", {
            ...base,
            match_no: match,
            reason_text: String(form.get("reason") ?? "").trim(),
          });
  redirect(
    path +
      "&notice=" +
      (error ? "conflict" : operation) +
      (error?.code === "P0001"
        ? "&detail=" + encodeURIComponent(error.message)
        : ""),
  );
}
