import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

import { authClient } from "../auth-client";

const inputCls = "w-full rounded-[10px] border-0 bg-secondary px-3 py-2 text-[14px] outline-none focus:ring-2 focus:ring-ring";

/** Any signed-in user can change their own password; other devices are signed out. */
export function ChangePassword({ children, who }: { children: ReactNode; who: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-sm border-0 bg-card">
        <DialogTitle className="display text-[24px] font-light">Your account</DialogTitle>
        <p className="-mt-2 text-[13px] text-muted-foreground">{who}</p>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const next = String(f.get("next"));
            if (next.length < 8) return toast.error("Use at least 8 characters.");
            if (next !== String(f.get("again"))) return toast.error("The new passwords don't match.");
            setBusy(true);
            const { error } = await authClient.changePassword({ currentPassword: String(f.get("current")), newPassword: next, revokeOtherSessions: true });
            setBusy(false);
            if (error) return toast.error(error.message ?? "Could not change the password.");
            toast.success("Password changed");
            setOpen(false);
          }}
        >
          <input name="current" type="password" required autoComplete="current-password" placeholder="Current password" className={inputCls} />
          <input name="next" type="password" required autoComplete="new-password" placeholder="New password (8+ characters)" className={inputCls} />
          <input name="again" type="password" required autoComplete="new-password" placeholder="New password again" className={inputCls} />
          <Button type="submit" disabled={busy} className="w-full rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
            {busy ? "Saving…" : "Change password"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
