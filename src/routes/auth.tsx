import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/features/auth/auth-client";
import { sessionQuery } from "@/features/auth/session.query";

export const Route = createFileRoute("/auth")({
  beforeLoad: async ({ context }) => {
    if (await context.queryClient.ensureQueryData(sessionQuery())) throw redirect({ to: "/" });
  },
  component: SignIn,
});

function SignIn() {
  const router = useRouter();
  const qc = useQueryClient();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email"));
    const password = String(f.get("password"));
    setBusy(true);
    setError(null);
    const res =
      mode === "in"
        ? await authClient.signIn.email({ email, password })
        : await authClient.signUp.email({ email, password, name: String(f.get("name") || email) });
    setBusy(false);
    if (res.error) return setError(res.error.message ?? "Sign-in failed.");
    await qc.invalidateQueries({ queryKey: ["session"] });
    await router.navigate({ to: "/" });
  }

  return (
    <main className="grid min-h-screen place-items-center bg-background p-6">
      <div className="w-full max-w-sm rounded-[16px] bg-card p-8 glow">
        <p className="label">M-Line Link Operation</p>
        <h1 className="display mt-2 text-[44px] leading-none">{mode === "in" ? "Sign in" : "Create owner"}</h1>
        <form onSubmit={submit} className="mt-8 space-y-4">
          {mode === "up" ? (
            <div className="space-y-1.5">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" autoComplete="name" />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" required autoComplete="email" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" required minLength={8} autoComplete={mode === "in" ? "current-password" : "new-password"} />
          </div>
          {error ? <p className="text-[13px] text-destructive">{error}</p> : null}
          <Button type="submit" className="w-full rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80" disabled={busy}>
            {busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create owner account"}
          </Button>
        </form>
        <button
          type="button"
          onClick={() => setMode(mode === "in" ? "up" : "in")}
          className="mt-6 text-[12px] text-muted-foreground underline"
        >
          {mode === "in" ? "First time? Create the owner account" : "Back to sign in"}
        </button>
      </div>
    </main>
  );
}
