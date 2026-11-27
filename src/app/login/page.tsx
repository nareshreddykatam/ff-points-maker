import { signIn } from "./actions";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { allowsLocalDemo } from "@/lib/auth/demo";

const notices: Record<string, string> = {
  beta: "This account has not been invited to the private beta.",
  "sign-in": "Sign in to open your workspace.",
  provider:
    "Google sign-in is unavailable. Try again after the provider is configured.",
  callback: "This sign-in could not be completed. Start again from this page.",
};

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const request = await headers();
  if (
    allowsLocalDemo(
      process.env.NODE_ENV,
      process.env.FF_LOCAL_DEMO,
      request.get("host"),
      request.get("x-forwarded-host"),
    )
  )
    redirect("/workspace");
  const { notice } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-16">
      <section className="w-full max-w-md border-t-2 border-lime-300 bg-zinc-900 p-8 sm:p-12">
        <p className="mb-4 font-mono text-xs tracking-widest text-lime-300 uppercase">
          Private beta · Tournament operations
        </p>
        <h1 className="text-5xl font-black tracking-tight">FF Points Maker</h1>
        <p className="mt-4 text-zinc-300">
          Manage scrims, tournaments and match results in one workspace.
        </p>
        {notice && Object.hasOwn(notices, notice) && (
          <p role="status" className="mt-5 text-sm text-amber-200">
            {notices[notice]}
          </p>
        )}
        <form action={signIn} className="mt-8">
          <button className="action w-full">Continue with Google</button>
        </form>
      </section>
    </main>
  );
}
