"use client";

import { ConfirmButton } from "./confirm";
import { SubmitFeedback, useAdminSubmit } from "./form-kit";
import { submitBlockCustomer } from "./submit";
import { btn } from "./ui";

/** Block / unblock, confirmed in a dialog (and with the 2FA code the server asks for). */
export function BlockButton({ id, name, blocked }: { id: string; name: string; blocked: boolean }) {
  const s = useAdminSubmit(submitBlockCustomer);
  const run = () => s.run({ customerId: id, blocked: !blocked });
  return (
    <span className="inline-flex flex-col items-end gap-1 text-left">
      {s.needsCode ? (
        <button type="button" disabled={s.pending} onClick={run} className={`${btn.small} text-alert-ink`}>
          Confirm with code
        </button>
      ) : blocked ? (
        <ConfirmButton
          label="Unblock"
          title={`Unblock ${name}?`}
          body={<p>They can sign in and place orders again.</p>}
          confirmLabel="Unblock"
          tone="neutral"
          disabled={s.pending}
          onConfirm={run}
          className={btn.small}
        />
      ) : (
        <ConfirmButton
          label="Block"
          title={`Block ${name}?`}
          body={<p>They are signed out everywhere and can&apos;t sign in or place orders. Their past orders stay, and you can unblock them later.</p>}
          confirmLabel="Block customer"
          disabled={s.pending}
          onConfirm={run}
          className={`${btn.small} text-alert-ink`}
        />
      )}
      <span className="max-w-xs">
        <SubmitFeedback s={s} />
      </span>
    </span>
  );
}
