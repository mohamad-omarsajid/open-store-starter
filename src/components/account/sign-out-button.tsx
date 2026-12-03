"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "../auth-client";

/** Signs out and goes to the home page. Pass className to restyle (the admin sidebar uses a quieter look). */
export function SignOutButton({ className }: { className?: string } = {}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await authClient.signOut();
        } finally {
          window.dispatchEvent(new Event("store:auth"));
          router.replace("/");
          router.refresh();
        }
      }}
      className={className ?? "h-11 border-2 border-line px-5 font-semibold transition-colors hover:border-ink disabled:opacity-60"}
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
