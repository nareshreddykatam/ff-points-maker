"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";

export async function uploadOrganiserTemplate(form: FormData) {
  const { client } = await requireSession();
  const organisation = String(form.get("organisation") ?? "").trim();
  const name = String(form.get("name") ?? "").trim();
  const category = String(form.get("category") ?? "").trim();
  const file = form.get("template_image");
  if (
    !uuidPattern.test(organisation) ||
    name.length < 1 ||
    name.length > 80 ||
    ![
      "overall",
      "match",
      "slots",
      "players",
      "qualification",
      "certificate",
    ].includes(category) ||
    !(file instanceof File) ||
    file.size < 1 ||
    file.size > 20 * 1024 * 1024 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    redirect("/workspace/templates?notice=template-upload-failed");
  const created = await client.rpc("create_organiser_template", {
    target_organisation: organisation,
    template_name: name,
    template_category: category,
  });
  if (
    created.error ||
    typeof created.data !== "string" ||
    !uuidPattern.test(created.data)
  )
    redirect("/workspace/templates?notice=template-upload-failed");
  const object = `${created.data}/template/${crypto.randomUUID()}`;
  const uploaded = await client.storage
    .from("restricted-template-assets")
    .upload(object, file, { contentType: file.type });
  if (uploaded.error)
    redirect("/workspace/templates?notice=template-upload-failed");
  const submitted = await client.rpc("submit_organiser_template", {
    target: created.data,
    object_path: object,
  });
  redirect(
    "/workspace/templates?notice=" +
      (submitted.error ? "template-upload-failed" : "template-uploaded"),
  );
}
