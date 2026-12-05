"use server";

import { posterCategories } from "@/lib/posters/categories";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { integer, uuidPattern } from "@/lib/events/input";
import { validatePosterMappingV2 } from "@/lib/posters/mapping-v2";

const path = "/admin/gfx-templates";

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
  if (!Object.hasOwn(posterCategories, String(design.category)))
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
  const uploading = templateUpload instanceof File && templateUpload.size > 0;
  const targetMeta = target
    ? await client
        .from("poster_templates")
        .select("owner_organisation_id")
        .eq("id", target)
        .maybeSingle()
    : null;
  const organisation = targetMeta?.data?.owner_organisation_id;
  const managedGlobal =
    !organisation &&
    (uploading || str("template_path").split("/")[1] === "global-gfx");
  if (managedGlobal) {
    const explicit = await client.rpc("is_explicit_template_admin");
    const game = str("game") || "any";
    const capacity = integer(form.get("capacity"));
    if (
      explicit.data !== true ||
      !["any", "free-fire", "free-fire-max", "bgmi"].includes(game) ||
      capacity === null ||
      capacity < 1 ||
      capacity > 100 ||
      form.has("remove_template")
    )
      redirect(path + "?notice=failed");
    if (
      uploading &&
      (!(templateUpload instanceof File) ||
        !["image/png", "image/jpeg"].includes(templateUpload.type) ||
        templateUpload.size > 10_000_000)
    )
      redirect(path + "?notice=failed");
    if (uploading && templateUpload instanceof File) {
      const header = new Uint8Array(
        await templateUpload.slice(0, 8).arrayBuffer(),
      );
      const png = [137, 80, 78, 71, 13, 10, 26, 10].every(
        (byte, index) => header[index] === byte,
      );
      const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
      if (
        (templateUpload.type === "image/png" && !png) ||
        (templateUpload.type === "image/jpeg" && !jpeg)
      )
        redirect(path + "?notice=failed");
    }
    if (uploading && !target) {
      const draft = await client.rpc("save_platform_template", {
        target: null,
        title: str("name"),
        access_level: "public",
        visible: false,
        definition: design,
      });
      if (draft.error || typeof draft.data !== "string")
        redirect(path + "?notice=failed");
      target = draft.data;
    }
    design.global_gfx = { game, capacity };
    if (uploading) {
      delete design.mapping;
      delete design.mapping_reviewed;
    }
  }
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
  if (
    isTemplateAsset &&
    !(managedGlobal && uploading) &&
    (form.has("published") || decision === "approved")
  ) {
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
      const object = `${target}/${managedGlobal && key === "template" ? "global-gfx" : key}/${crypto.randomUUID()}`;
      const upload = await client.storage
        .from("restricted-template-assets")
        .upload(object, image, { contentType: image.type });
      if (upload.error) redirect(path + "?notice=failed");
      design[key + "_path"] = object;
    } else if (!form.has("remove_" + key) && str(key + "_path"))
      design[key + "_path"] = str(key + "_path");
  }
  let error: { message: string } | null;
  if (organisation) {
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
      access_level: managedGlobal ? "public" : str("visibility"),
      visible: form.has("published") && !(managedGlobal && uploading),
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

export async function unpublishGlobalGfx(target: string) {
  const { client } = await requireSession("/admin/login");
  if (
    !uuidPattern.test(target) ||
    (await client.rpc("is_explicit_template_admin")).data !== true
  )
    redirect(path + "?notice=failed");
  const item = await client
    .from("poster_templates")
    .select("name,version,owner_organisation_id")
    .eq("id", target)
    .eq("published", true)
    .maybeSingle();
  if (!item.data || item.data.owner_organisation_id)
    redirect(path + "?notice=failed");
  const definition = await client
    .from("poster_template_versions")
    .select("design")
    .eq("template_id", target)
    .eq("version", item.data.version)
    .maybeSingle();
  if (!definition.data?.design?.global_gfx) redirect(path + "?notice=failed");
  const { error } = await client.rpc("save_platform_template", {
    target,
    title: item.data.name,
    access_level: "public",
    visible: false,
    definition: definition.data.design,
  });
  redirect(path + "?notice=" + (error ? "failed" : "saved"));
}
