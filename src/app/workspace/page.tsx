import { requireSession } from "@/lib/auth/session";

export default async function Dashboard() {
  const { client } = await requireSession();
  const { count, error } = await client
    .from("organisations")
    .select("id", { count: "exact", head: true });
  return (
    <>
      <h1 className="mb-6 text-4xl font-black tracking-tight">Dashboard</h1>
      <section className="panel">
        <h2 className="text-lg font-bold">Organisations</h2>
        {error ? (
          <p role="alert">Organisation activity is unavailable.</p>
        ) : count ? (
          <p className="mt-2 text-3xl font-bold text-lime-300">{count}</p>
        ) : (
          <p className="mt-2 text-zinc-300">
            You don’t belong to an organisation yet.
          </p>
        )}
      </section>
    </>
  );
}
