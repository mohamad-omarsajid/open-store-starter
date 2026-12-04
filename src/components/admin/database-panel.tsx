"use client";

import { useState } from "react";
import { SubmitFeedback, useAdminSubmit } from "./form-kit";
import { submitDatabaseTest } from "./submit";
import { Panel, btn } from "./ui";
import { fmt } from "./format";

type Status = {
  connected: boolean;
  kind: string | null;
  host: string | null;
  database: string | null;
  latencyMs: number | null;
  migrationsUpToDate: boolean | null;
  productCount: number | null;
  lastCheckedAt: string | null;
  error?: string;
};

/** A command or setting shown as text with a Copy button (no secrets are ever shown here). */
function CopyText({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <code className="min-w-0 flex-1 overflow-x-auto whitespace-pre rounded-xl bg-ink px-3 py-2.5 font-mono text-[14px] text-white">{text}</code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            setCopied(false);
          }
        }}
        className={btn.small}
        aria-label={`Copy ${label}`}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? `${label} copied` : ""}
      </span>
    </div>
  );
}

export function DatabasePanel({ status, mode }: { status: Status; mode: "preview" | "live" }) {
  const test = useAdminSubmit(submitDatabaseTest);
  const state = mode === "preview" ? "none" : status.error ? "error" : status.connected ? "ok" : "error";
  const badge =
    state === "ok"
      ? { text: "Connected", cls: "bg-ok-soft text-ok" }
      : state === "none"
        ? { text: "Not configured", cls: "bg-line/70 text-ink" }
        : { text: "Error", cls: "bg-alert-ink text-white" };
  const temporary =
    state === "none" ||
    (status.kind ?? "").toLowerCase().includes("pglite") ||
    (status.host ?? "").includes("localhost") ||
    (status.host ?? "").includes("127.0.0.1");

  return (
    <div className="space-y-6">
      <Panel title="Status">
        <div className="flex flex-wrap items-center gap-3">
          <span className={`rounded-full px-3 py-1 text-sm font-bold ${badge.cls}`}>{badge.text}</span>
          {state === "ok" && status.latencyMs !== null ? <span className="text-[15px] text-ink/70">Answers in {status.latencyMs} ms</span> : null}
        </div>
        {state === "none" ? (
          <p className="mt-3 text-[15px] text-ink/75">
            No database is set up, so the admin shows sample data and nothing you change is saved. Follow the steps below to connect one.
          </p>
        ) : state === "error" ? (
          <p className="mt-3 text-[15px] text-alert-ink">
            {status.error ?? "The shop can't reach its database."} Check the address in DATABASE_URL and that the database is running.
          </p>
        ) : null}
        {state !== "none" ? (
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Type", status.kind ?? "—"],
              ["Server", status.host ?? "—"],
              ["Database", status.database ?? "—"],
              ["Set-up up to date", status.migrationsUpToDate === null ? "—" : status.migrationsUpToDate ? "Yes" : "No: run the setup command"],
              ["Products stored", status.productCount === null ? "—" : String(status.productCount)],
              ["Last checked", status.lastCheckedAt ? fmt.dateTime(status.lastCheckedAt) : "—"],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-surface px-4 py-3">
                <dt className="text-sm text-ink/60">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <SubmitFeedback s={test} />
        <button type="button" disabled={test.pending} onClick={() => test.run({})} className={`${btn.secondary} mt-4`}>
          {test.pending ? "Testing…" : "Test connection"}
        </button>
      </Panel>

      {temporary ? (
        <div role="note" className="rounded-[24px] border-2 border-accent bg-accent-soft p-5 sm:p-6">
          <p className="font-display text-lg font-bold">This is a temporary development database.</p>
          <p className="mt-1 text-[15px]">Data here is for testing only. Before you take real orders, switch to a real database using the steps below.</p>
        </div>
      ) : null}

      <Panel title="Switch to a real database">
        <ol className="space-y-5 text-[15px]">
          <li>
            <p className="font-semibold">1. Create a Postgres database</p>
            <p className="text-ink/75">
              A free Neon database works well: sign up at neon.tech, create a project, and copy its connection string (it starts with postgresql://). Any
              Postgres 15 or newer works too.
            </p>
          </li>
          <li>
            <p className="font-semibold">2. Put its address in the server&apos;s settings</p>
            <p className="text-ink/75">
              Where your shop runs (your hosting dashboard&apos;s environment variables, or the .env.local file on your computer), add a setting called
              DATABASE_URL and paste the connection string as its value. Keep it there only: never paste it into this admin, an email or a chat.
            </p>
            <CopyText text="DATABASE_URL" label="the setting name" />
          </li>
          <li>
            <p className="font-semibold">3. Run the setup command once</p>
            <p className="text-ink/75">From the shop&apos;s folder, this creates the tables and loads the starting products.</p>
            <CopyText text="npm run setup" label="the setup command" />
          </li>
          <li>
            <p className="font-semibold">4. Restart the shop</p>
            <p className="text-ink/75">Redeploy on your host, or stop and start the server on your computer. Then come back here and press Test connection.</p>
            <CopyText text="npm run build && npm run start" label="the restart commands" />
          </li>
        </ol>
      </Panel>
    </div>
  );
}
