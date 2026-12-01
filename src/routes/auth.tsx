import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { authClient, TURNSTILE_SITE_KEY } from "@/features/auth/auth-client";
import { Turnstile } from "@/features/auth/components/Turnstile";
import { sessionQuery } from "@/features/auth/session.query";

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
  // Already signed in? Go straight to the console (checked on the server).
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData(sessionQuery()).catch(() => null);
    if (user) throw redirect({ to: "/" });
  },
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [captcha, setCaptcha] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (TURNSTILE_SITE_KEY && !captcha) {
      setError("Please wait for the security check to finish.");
      return;
    }
    setBusy(true);
    setError("");
    setNote("");
    const fetchOptions = captcha ? { headers: { "x-captcha-response": captcha } } : undefined;
    try {
      const result =
        mode === "signup"
          ? await authClient.signUp.email({ email, password, name: name.trim() || email.split("@")[0], fetchOptions })
          : await authClient.signIn.email({ email, password, fetchOptions });
      if (result.error) {
        setError(
          result.error.status === 401 || result.error.code === "INVALID_EMAIL_OR_PASSWORD"
            ? "Wrong email or password."
            : result.error.status === 429
              ? "Too many attempts. Wait a minute and try again."
              : result.error.message || "Sign in failed. Try again.",
        );
        setCaptchaReset((n) => n + 1);
        return;
      }
      // New session cookie: forget anything cached for the previous visitor.
      queryClient.clear();
      await router.invalidate();
      navigate({ to: "/", replace: true });
    } catch {
      setError("Sign in failed. Check your connection and try again.");
      setCaptchaReset((n) => n + 1);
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

          {TURNSTILE_SITE_KEY ? (
            <Turnstile siteKey={TURNSTILE_SITE_KEY} onToken={setCaptcha} resetKey={captchaReset} />
          ) : null}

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
