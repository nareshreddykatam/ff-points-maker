"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { integer, uuidPattern } from "@/lib/events/input";
import { validatePosterMappingV2 } from "@/lib/posters/mapping-v2";

const path = "/admin";

export async function saveTemplate(target: string | null, form: FormData) {
  const { client } = await requireSession();
  const access = await client.rpc("is_platform_admin");
  if (!access.data) redirect(path);
  if (target && !uuidPattern.test(target)) redirect(path + "?notice=failed");
  const str = (key: string) => String(form.get(key) ?? "").trim();
  const design: Record<string, unknown> = {
    style: str("style"),
    font: str("font"),
    accent: str("accent"),
    background: str("background"),
    text: str("text"),
    category: str("category") || "overall",
  };
  if (
    ![
      "overall",
      "match",
      "slots",
      "players",
      "qualification",
      "certificate",
    ].includes(String(design.category))
  )
    redirect(path + "?notice=failed");
  const mappingJson = str("mapping_json");
  if (mappingJson) {
    let mapping: unknown;
    try {
      mapping = JSON.parse(mappingJson);
    } catch {
      redirect(path + "?notice=failed");
    }
    if (validatePosterMappingV2(mapping)) redirect(path + "?notice=failed");
    design.mapping = mapping;
    design.mapping_reviewed =
      form.has("mapping_reviewed") && str("sample_rendered") === mappingJson;
  } else if (form.has("remove_mapping")) {
    design.mapping = null;
  }
  const templateUpload = form.get("template_image");
  const isTemplateAsset =
    (templateUpload instanceof File && templateUpload.size > 0) ||
    Boolean(str("template_path"));
  const decision = str("review_decision");
  if (
    templateUpload instanceof File &&
    templateUpload.size > 0 &&
    decision === "approved"
  )
    redirect(path + "?notice=failed");
  if (isTemplateAsset && (form.has("published") || decision === "approved")) {
    if (
      !mappingJson ||
      !form.has("mapping_reviewed") ||
      str("sample_rendered") !== mappingJson
    )
      redirect(path + "?notice=failed");
  }
  for (const key of ["template", "background", "sponsor"]) {
    const image = form.get(key + "_image");
    if (image instanceof File && image.size > 0) {
      if (
        !target ||
        image.size > 20971520 ||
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
  let error: { message: string } | null;
  const targetMeta = target
    ? await client
        .from("poster_templates")
        .select("owner_organisation_id")
        .eq("id", target)
        .maybeSingle()
    : null;
  if (targetMeta?.data?.owner_organisation_id) {
    const review = await client.rpc("review_organiser_template", {
      target,
      template_name: str("name"),
      template_category: String(design.category),
      definition: design,
      decision: decision || "pending_review",
    });
    error = review.error;
  } else {
    const saved = await client.rpc("save_platform_template", {
      target,
      title: str("name"),
      access_level: str("visibility"),
      visible: form.has("published"),
      definition: design,
    });
    error = saved.error;
  }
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
