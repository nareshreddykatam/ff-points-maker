import { PlatformAdmin } from "./platform-admin";

export default function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; notice?: string }>;
}) {
  return <PlatformAdmin searchParams={searchParams} />;
}
