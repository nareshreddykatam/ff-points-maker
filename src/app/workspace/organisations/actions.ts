"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { capabilities } from "./permissions";

const base = "/workspace/organisations";

export async function createOrganisation(form: FormData) {
  const { client } = await requireSession();
  const name = String(form.get("name") ?? "").trim();
  if (!name || name.length > 120) redirect(base + "?notice=invalid");
  const { data, error } = await client.rpc("create_organisation", {
    org_name: name,
  });
  redirect(error ? base + "?notice=failed" : `${base}/${data}`);
}

export async function acceptInvitation(form: FormData) {
  const { client } = await requireSession();
  const code = String(form.get("code") ?? "").trim();
  if (!/^[a-f0-9]{64}$/.test(code)) redirect(base + "?notice=invitation");
  const { data, error } = await client.rpc("accept_staff_invite", {
    invitation: code,
  });
  redirect(error ? base + "?notice=invitation" : `${base}/${data}`);
}

export async function inviteStaff(
  id: string,
  _previous: { message: string; code?: string },
  form: FormData,
) {
  const { client } = await requireSession();
  const email = String(form.get("email") ?? "").trim();
  if (email.length > 254 || !email.includes("@"))
    return { message: "Enter the recipient’s Google account email." };
  const { data, error } = await client.rpc("invite_staff", {
    target: id,
    recipient: email,
  });
  return error
    ? { message: "The invitation could not be created." }
    : {
        message:
          "Share this one-time code privately. It expires in seven days.",
        code: String(data),
      };
}

export async function updateOrganisation(id: string, form: FormData) {
  const { client } = await requireSession();
  const path = `${base}/${id}`;
  const name = String(form.get("name") ?? "").trim();
  if (!name || name.length > 120) redirect(path + "?notice=failed");
  const file = form.get("logo");
  let object = null;
  if (file instanceof File && file.size > 0) {
    if (
      file.size > 2097152 ||
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
    )
      redirect(path + "?notice=failed");
    object = `${id}/${crypto.randomUUID()}`;
    const { error } = await client.storage
      .from("organisation-branding")
      .upload(object, file, { contentType: file.type });
    if (error) redirect(path + "?notice=failed");
  }
  const { error } = await client.rpc("update_organisation", {
    target: id,
    org_name: name,
    object_path: object,
  });
  redirect(path + "?notice=" + (error ? "failed" : "saved"));
}

export async function updateStaff(id: string, member: string, form: FormData) {
  const { client } = await requireSession();
  const allowed = new Set<string>(capabilities.map(([key]) => key));
  const selections = form.getAll("permission").map(String);
  if (selections.some((key) => !allowed.has(key)))
    redirect(`${base}/${id}?notice=failed`);
  const { error } = await client.rpc("set_staff_permissions", {
    target: id,
    member,
    capabilities: selections,
    remove_member: form.get("mode") === "remove",
  });
  redirect(`${base}/${id}?notice=${error ? "failed" : "saved"}`);
}
