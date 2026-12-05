import { PlatformAdmin } from "../platform-admin";

export default function GfxTemplates({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; notice?: string }>;
}) {
  return <PlatformAdmin searchParams={searchParams} gfx />;
}
