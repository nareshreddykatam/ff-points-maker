import { requireSession } from "@/lib/auth/session";
import { Gallery } from "./gallery";
import { isApprovedUiEnabled } from "@/lib/ui/feature-flags";
import { isPosterMappingV2 } from "@/lib/posters/mapping-v2";
import { isMissingTemplateReviewStatus } from "@/lib/posters/template-schema-compat";

export default async function Templates({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { client, localUiFixture } = await requireSession();
  const { notice } = await searchParams;
  const [templates, events] = await Promise.all([
    client
      .from("poster_templates")
      .select("id,name,slug,version,visibility,published,review_status")
      .order("name"),
    client
      .from("events")
      .select("id,name,kind,event_groups(id,name,match_count)")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  let templateRows = templates.data;
  let templateError = templates.error;
  let templateManagementAvailable = !templates.error;
  if (isMissingTemplateReviewStatus(templates.error)) {
    const legacyTemplates = await client
      .from("poster_templates")
      .select("id,name,slug,version,visibility,published")
      .order("name");
    templateRows =
      legacyTemplates.data?.map((template) => ({
        ...template,
        review_status: null,
      })) ?? null;
    templateError = legacyTemplates.error;
    templateManagementAvailable = false;
  }
  if (templateError || events.error)
    return (
      <p className="panel" role="alert">
        Poster templates are unavailable. Reload to try again.
      </p>
    );
  const organisations =
    localUiFixture || !templateManagementAvailable
      ? []
      : ((await client.from("organisations").select("id,name").order("name"))
          .data ?? []);
  const enriched = await Promise.all(
    (templateRows ?? []).map(async (template) => {
      const version = await client
        .from("poster_template_versions")
        .select("design")
        .eq("template_id", template.id)
        .eq("version", template.version)
        .maybeSingle();
      const design = version.data?.design as
        Record<string, unknown> | undefined;
      const path =
        typeof design?.template_path === "string"
          ? design.template_path
          : undefined;
      const previewUrl = path
        ? (
            await client.storage
              .from("restricted-template-assets")
              .createSignedUrl(path, 600)
          ).data?.signedUrl
        : undefined;
      const custom = Boolean(path);
      const status: "Ready" | "Setting up" | "Setup failed" = !custom
        ? "Ready"
        : template.review_status === "rejected" ||
            (design?.mapping && !isPosterMappingV2(design.mapping))
          ? "Setup failed"
          : template.review_status === "approved" &&
              template.published &&
              isPosterMappingV2(design?.mapping)
            ? "Ready"
            : "Setting up";
      return {
        ...template,
        category:
          typeof design?.category === "string" ? design.category : "all",
        previewUrl,
        status,
      };
    }),
  );
  return (
    <Gallery
      templates={enriched}
      events={events.data}
      approvedUi={isApprovedUiEnabled()}
      fixtureMode={localUiFixture ?? false}
      templateManagementAvailable={templateManagementAvailable}
      organisations={organisations}
      notice={notice}
    />
  );
}
