import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { acceptInvitation, createOrganisation } from "./actions";

export default async function Organisations({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const { client, userId } = await requireSession();
  const { data, error } = await client
    .from("organisations")
    .select("id,name,owner_id")
    .order("name");
  return (
    <div className="space-y-5">
      <h1 className="text-4xl font-black tracking-tight">Organisations</h1>
      {notice && (
        <p role="alert" className="panel text-amber-200">
          {notice === "invitation"
            ? "This invitation is unavailable. Use the invited Google account and a current code."
            : "The organisation could not be created. Check its name and try again."}
        </p>
      )}
      <section className="panel">
        <h2 className="mb-4 text-xl font-bold">Your workspaces</h2>
        {error ? (
          <p role="alert">Workspaces are unavailable.</p>
        ) : data.length ? (
          <ul className="divide-y divide-zinc-800">
            {data.map((org) => (
              <li key={org.id}>
                <Link
                  className="flex justify-between gap-3 py-3 font-semibold hover:text-lime-300"
                  href={`/workspace/organisations/${org.id}`}
                >
                  {org.name}
                  <span className="text-zinc-400">
                    {org.owner_id === userId ? "Owner" : "Staff"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-zinc-300">
            Create an organisation or accept a staff invitation.
          </p>
        )}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <form className="panel grid gap-4" action={createOrganisation}>
          <h2 className="text-xl font-bold">Create organisation</h2>
          <label>
            Name
            <input name="name" maxLength={120} required />
          </label>
          <button className="action justify-self-start">
            Create organisation
          </button>
        </form>
        <form className="panel grid gap-4" action={acceptInvitation}>
          <h2 className="text-xl font-bold">Join as staff</h2>
          <label>
            Invitation code
            <input name="code" maxLength={64} required autoComplete="off" />
          </label>
          <button className="action justify-self-start">
            Accept invitation
          </button>
        </form>
      </div>
    </div>
  );
}
