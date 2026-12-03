import { requireSession } from "@/lib/auth/session";
import { Gallery } from "./gallery";
import { isApprovedUiEnabled } from "@/lib/ui/feature-flags";

export default async function Templates() {
  const { client, localUiFixture } = await requireSession();
  const [templates, events] = await Promise.all([
    client
      .from("poster_templates")
      .select("id,name,slug,version,visibility")
      .order("name"),
    client
      .from("events")
      .select("id,name,kind,event_groups(id,name,match_count)")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (templates.error || events.error)
    return (
      <p className="panel" role="alert">
        Poster templates are unavailable. Reload to try again.
      </p>
    );
  return (
    <Gallery
      templates={templates.data}
      events={events.data}
      approvedUi={isApprovedUiEnabled()}
      fixtureMode={localUiFixture ?? false}
    />
  );
}
