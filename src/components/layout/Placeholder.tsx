import { PageTitle } from "./AppShell";

/** Stand-in for a section that a later phase builds. */
export function Placeholder({ title, phase }: { title: string; phase: number }) {
  return (
    <>
      <PageTitle title={title} />
      <div className="rounded-[20px] border border-border bg-card p-8">
        <p className="label">Coming in phase {phase}</p>
        <p className="mt-2 text-[14px] text-muted-foreground">This section is part of the rebuild plan and isn't built yet.</p>
      </div>
    </>
  );
}
