import { notFound } from "next/navigation";

const modules: Record<string, string> = {
  scrims: "Daily Scrims",
  tournaments: "Tournaments",
  organisations: "Organisations",
  templates: "Templates",
  history: "Event History",
};

export default async function Section({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!Object.hasOwn(modules, section)) notFound();
  return (
    <>
      <h1 className="mb-6 text-4xl font-black tracking-tight">
        {modules[section]}
      </h1>
      <p className="panel text-zinc-300">
        This module is scheduled for a later implementation phase.
      </p>
    </>
  );
}
