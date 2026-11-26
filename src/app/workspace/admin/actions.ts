"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { integer, uuidPattern } from "@/lib/events/input";

const path = "/workspace/admin";

export async function saveTemplate(target: string | null, form: FormData) {
  const { client } = await requireSession();
  const access = await client.rpc("is_platform_admin");
  if (!access.data) redirect(path);
  if (target && !uuidPattern.test(target)) redirect(path + "?notice=failed");
  const str = (key: string) => String(form.get(key) ?? "").trim();
  const design: Record<string, string> = {
    style: str("style"),
    font: str("font"),
    accent: str("accent"),
    background: str("background"),
    text: str("text"),
  };
  for (const key of ["background", "sponsor"]) {
    const image = form.get(key + "_image");
    if (image instanceof File && image.size > 0) {
      if (
        !target ||
        image.size > 5242880 ||
        !["image/png", "image/jpeg", "image/webp"].includes(image.type)
      )
        redirect(path + "?notice=failed");
      const object = `${target}/${key}/${crypto.randomUUID()}`;
      const upload = await client.storage
        .from("restricted-template-assets")
        .upload(object, image, { contentType: image.type });
      if (upload.error) redirect(path + "?notice=failed");
      design[key + "_path"] = object;
    } else if (!form.has("remove_" + key) && str(key + "_path"))
      design[key + "_path"] = str(key + "_path");
  }
  const { error } = await client.rpc("save_platform_template", {
    target,
    title: str("name"),
    access_level: str("visibility"),
    visible: form.has("published"),
    definition: design,
  });
  redirect(path + "?notice=" + (error ? "failed" : "saved"));
}

export async function setTemplateGrant(
  target: string,
  allow: boolean,
  form: FormData,
) {
  const { client } = await requireSession();
  const email = String(form.get("email") ?? "").trim();
  if (!uuidPattern.test(target) || !email || email.length > 254)
    redirect(path + "?notice=failed");
  const { error } = await client.rpc("set_platform_template_grant", {
    target,
    recipient: email,
    allow_use: allow,
  });
  redirect(path + "?notice=" + (error ? "failed" : "saved"));
}

export async function activateVersion(target: string, form: FormData) {
  const { client } = await requireSession();
  const version = integer(form.get("version"));
  if (!uuidPattern.test(target) || !version || version < 1)
    redirect(path + "?notice=failed");
  const { error } = await client.rpc("activate_template_version", {
    target,
    target_version: version,
  });
  redirect(path + "?notice=" + (error ? "failed" : "saved"));
}
