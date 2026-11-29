import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — M-LINE LINK OPERATION Dispatch Console" },
      {
        name: "description",
        content:
          "Secure sign-in for the M-LINE LINK OPERATION dispatch console. Owner and driver accounts only.",
      },
      { property: "og:title", content: "Sign in — M-LINE LINK OPERATION Dispatch Console" },
      {
        property: "og:description",
        content: "Secure sign-in for the M-LINE LINK OPERATION dispatch console.",
      },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/", replace: true });
    });
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNote("");
    try {
      if (mode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: name },
          },
        });
        if (err) throw err;
        if (!data.session) {
          setNote("Check your email and click the confirmation link, then sign in.");
          setMode("signin");
          return;
        }
        navigate({ to: "/", replace: true });
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
        navigate({ to: "/", replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <div className="panel border border-border bg-card px-5 py-6">
        <h1 className="display text-[24px] leading-none">M-LINE LINK OPERATION</h1>
        <p className="mt-2 text-[13px] text-muted-foreground">
          {mode === "signin"
            ? "Sign in to the dispatch console."
            : "Create the owner account for this console."}
        </p>

        <form onSubmit={submit} className="mt-5 space-y-3">
          {mode === "signup" ? (
            <label className="block text-[12px] uppercase tracking-[0.1em] text-faint">
              Full name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-sm border border-input bg-background px-2.5 py-2 text-[13px] normal-case tracking-normal text-foreground"
                autoComplete="name"
              />
            </label>
          ) : null}

          <label className="block text-[12px] uppercase tracking-[0.1em] text-faint">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-sm border border-input bg-background px-2.5 py-2 text-[13px] normal-case tracking-normal text-foreground"
              autoComplete="username"
            />
          </label>

          <label className="block text-[12px] uppercase tracking-[0.1em] text-faint">
            Password
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-sm border border-input bg-background px-2.5 py-2 text-[13px] normal-case tracking-normal text-foreground"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
            />
          </label>

          {error ? <p className="text-[12px] text-destructive">{error}</p> : null}
          {note ? <p className="text-[12px] text-muted-foreground">{note}</p> : null}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-sm bg-primary px-3 py-2 text-[13px] font-medium text-primary-foreground disabled:opacity-60"
          >
            {busy ? "Working…" : mode === "signin" ? "Sign in" : "Create owner account"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setError("");
            setNote("");
          }}
          className="mt-4 text-[12px] text-muted-foreground underline underline-offset-2"
        >
          {mode === "signin"
            ? "First time here? Create the owner account"
            : "Already have an account? Sign in"}
        </button>

        <p className="mt-5 border-t border-border pt-3 text-[11px] text-faint">
          Driver logins are created by the owner on the Drivers page.
        </p>
      </div>
    </main>
  );
}
