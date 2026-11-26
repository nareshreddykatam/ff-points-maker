import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { uuidPattern } from "@/lib/events/input";
import { inviteStaff, updateOrganisation, updateStaff } from "../actions";
import { capabilities } from "../permissions";
import { InvitationForm, RemoveStaff } from "./staff-controls";

export default async function Organisation({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const { notice } = await searchParams;
  const { client, userId } = await requireSession();
  if (!uuidPattern.test(id)) notFound();
  const { data: org } = await client
    .from("organisations")
    .select("name,owner_id,logo_path")
    .eq("id", id)
    .maybeSingle();
  if (!org) notFound();
  const owner = org.owner_id === userId;
  const [staff, grants, logo, activity] = await Promise.all([
    owner ? client.rpc("staff_directory", { target: id }) : null,
    owner
      ? client
          .from("member_permissions")
          .select("user_id,permission")
          .eq("organisation_id", id)
      : null,
    org.logo_path
      ? client.storage
          .from("organisation-branding")
          .createSignedUrl(org.logo_path, 600)
      : null,
    owner
      ? client
          .from("audit_events")
          .select("id,action,occurred_at")
          .eq("organisation_id", id)
          .order("occurred_at", { ascending: false })
          .limit(10)
      : null,
  ]);
  return (
    <div className="space-y-5">
      <Link className="text-lime-300 underline" href="/workspace/organisations">
        Switch organisation
      </Link>
      <div className="flex items-center gap-4">
        {logo?.data?.signedUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo.data.signedUrl}
            alt=""
            className="h-16 w-16 rounded object-contain"
          />
        )}
        <h1 className="text-4xl font-black tracking-tight">{org.name}</h1>
      </div>
      {notice && (
        <p role="status" className="panel">
          {notice === "saved"
            ? "Changes saved."
            : "The operation failed. Check your input and permissions."}
        </p>
      )}
      <Link className="action" href={`/workspace/scrims?org=${id}`}>
        Open organisation scrims
      </Link>
      {owner && (
        <>
          <form
            action={updateOrganisation.bind(null, id)}
            className="panel grid gap-4"
          >
            <h2 className="text-xl font-bold">Organisation settings</h2>
            <label>
              Name
              <input
                name="name"
                defaultValue={org.name}
                maxLength={120}
                required
              />
            </label>
            <label>
              Logo
              <input
                name="logo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
              />
            </label>
            <button className="action justify-self-start">Save settings</button>
          </form>
          <InvitationForm send={inviteStaff.bind(null, id)} />
          <section className="panel space-y-4">
            <h2 className="text-xl font-bold">Staff permissions</h2>
            {staff?.error || grants?.error ? (
              <p role="alert">Staff could not be loaded.</p>
            ) : !staff?.data?.some(
                (member: { user_id: string }) => member.user_id !== userId,
              ) ? (
              <p>No staff have joined yet.</p>
            ) : (
              staff.data
                .filter(
                  (member: { user_id: string }) => member.user_id !== userId,
                )
                .map((member: { user_id: string; label: string }) => (
                  <form
                    key={member.user_id}
                    action={updateStaff.bind(null, id, member.user_id)}
                    className="grid gap-3 border-t border-zinc-800 pt-4"
                  >
                    <h3 className="font-bold">{member.label}</h3>
                    <fieldset className="grid gap-2 sm:grid-cols-2">
                      <legend className="sr-only">
                        Permissions for {member.label}
                      </legend>
                      {capabilities.map(([key, label]) => (
                        <label key={key} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            name="permission"
                            value={key}
                            defaultChecked={grants?.data?.some(
                              (g) =>
                                g.user_id === member.user_id &&
                                g.permission === key,
                            )}
                          />
                          {label}
                        </label>
                      ))}
                    </fieldset>
                    <div className="flex flex-wrap gap-4">
                      <button className="action">Save permissions</button>
                      <RemoveStaff />
                    </div>
                  </form>
                ))
            )}
          </section>
          <section className="panel space-y-3">
            <h2 className="text-xl font-bold">Recent activity</h2>
            {activity?.error ? (
              <p role="alert">Activity is unavailable.</p>
            ) : (
              <ul className="space-y-2">
                {activity?.data?.map((item) => (
                  <li key={item.id}>
                    {item.action.replaceAll("_", " ")} ·{" "}
                    <time>{item.occurred_at}</time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
