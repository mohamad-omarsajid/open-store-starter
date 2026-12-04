/**
 * Small, server-safe building blocks shared by the admin screens.
 */
import Link from "next/link";
import type { IconName } from "./strings";

export function Icon({
  name,
  className = "h-5 w-5",
}: {
  name: IconName | "menu" | "close" | "external" | "search" | "alert" | "check" | "arrow" | "print" | "download" | "upload";
  className?: string;
}) {
  const p = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  const paths: Record<string, React.ReactNode> = {
    home: <path {...p} d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" />,
    box: (
      <>
        <path {...p} d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5z" />
        <path {...p} d="M3.5 7.5L12 12l8.5-4.5M12 12v9" />
      </>
    ),
    tag: (
      <>
        <path {...p} d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z" />
        <circle cx="8.5" cy="8.5" r="1.6" fill="currentColor" />
      </>
    ),
    people: (
      <>
        <circle {...p} cx="9" cy="8" r="3.5" />
        <path {...p} d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c1.8.7 3 2.4 3.5 5.2" />
      </>
    ),
    stack: <path {...p} d="M12 3l9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5" />,
    ticket: (
      <>
        <path {...p} d="M3.5 7.5a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1V10a2 2 0 0 0 0 4v2.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V14a2 2 0 0 0 0-4z" />
        <path {...p} d="M14.5 6.5v11" strokeDasharray="2 2" />
      </>
    ),
    star: <path {...p} d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" />,
    truck: (
      <>
        <path {...p} d="M2.5 6.5h11v10h-11zM13.5 10h4l3 3.5v3h-7" />
        <circle {...p} cx="7" cy="17.5" r="1.8" />
        <circle {...p} cx="17" cy="17.5" r="1.8" />
      </>
    ),
    percent: (
      <>
        <path {...p} d="M18.5 5.5l-13 13" />
        <circle {...p} cx="7" cy="7" r="2.3" />
        <circle {...p} cx="17" cy="17" r="2.3" />
      </>
    ),
    chart: <path {...p} d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6" />,
    gear: (
      <>
        <circle {...p} cx="12" cy="12" r="3" />
        <path {...p} d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2L5.5 5.5" />
      </>
    ),
    grid: <path {...p} d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
    layers: (
      <>
        <circle {...p} cx="8" cy="8" r="3" />
        <circle {...p} cx="16" cy="8" r="3" />
        <path {...p} d="M3 20c.6-3.3 2.4-5 5-5s4.4 1.7 5 5M11 20c.6-3.3 2.4-5 5-5s4.4 1.7 5 5" />
      </>
    ),
    palette: (
      <>
        <path
          {...p}
          d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-.8 2-1.7 0-1.4-1.3-1.8-1.3-3 0-1 .8-1.8 1.8-1.8h2.2a3.8 3.8 0 0 0 3.8-3.8C20.5 6.6 16.7 3.5 12 3.5z"
        />
        <circle cx="7.5" cy="11" r="1.2" fill="currentColor" />
        <circle cx="10.5" cy="7.3" r="1.2" fill="currentColor" />
        <circle cx="15" cy="7.8" r="1.2" fill="currentColor" />
      </>
    ),
    card: (
      <>
        <path {...p} d="M3 6.5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
        <path {...p} d="M3 10h18M7 15h4" />
      </>
    ),
    menu: <path {...p} d="M4 7h16M4 12h16M4 17h16" />,
    close: <path {...p} d="M6 6l12 12M18 6L6 18" />,
    external: <path {...p} d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
    search: (
      <>
        <circle {...p} cx="11" cy="11" r="6.5" />
        <path {...p} d="M20 20l-4.2-4.2" />
      </>
    ),
    alert: (
      <>
        <path {...p} d="M12 3.5l9.5 16.5h-19z" />
        <path {...p} d="M12 10v4.5" />
        <circle cx="12" cy="17.3" r="1.1" fill="currentColor" />
      </>
    ),
    check: <path {...p} d="M5 12.5l4.5 4.5L19 7.5" />,
    arrow: <path {...p} d="M5 12h14M13 6l6 6-6 6" />,
    print: (
      <>
        <path {...p} d="M7 8V3.5h10V8M7 17H4.5a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1H17" />
        <path {...p} d="M7 14h10v6.5H7z" />
      </>
    ),
    download: <path {...p} d="M12 4v11M7 10.5l5 5 5-5M4.5 19.5h15" />,
    upload: <path {...p} d="M12 15.5v-11M7 9l5-5 5 5M4.5 19.5h15" />,
  };
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      {paths[name]}
    </svg>
  );
}

export type Crumb = { label: string; href?: string };

/**
 * Page title with breadcrumbs (group › section › page) and the page actions
 * top-right: put the ONE primary action last.
 */
export function PageHeader({
  title,
  lead,
  children,
  crumbs,
  back,
}: {
  title: string;
  lead?: React.ReactNode;
  children?: React.ReactNode;
  crumbs?: Crumb[];
  back?: { href: string; label: string };
}) {
  const trail = crumbs ?? (back ? [{ label: back.label, href: back.href }] : []);
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {trail.length ? (
          <nav aria-label="Breadcrumb" className="mb-2">
            <ol className="flex flex-wrap items-center gap-1 text-sm font-semibold text-ink/60">
              {trail.map((c, i) => (
                <li key={`${c.label}-${i}`} className="flex items-center gap-1">
                  {c.href ? (
                    <Link href={c.href} className="rounded hover:text-ink hover:underline">
                      {c.label}
                    </Link>
                  ) : (
                    <span>{c.label}</span>
                  )}
                  <span aria-hidden className="text-ink/35">
                    /
                  </span>
                </li>
              ))}
              <li aria-current="page" className="sr-only">
                {title}
              </li>
            </ol>
          </nav>
        ) : null}
        <h1 className="font-display text-[clamp(1.9rem,4vw,2.6rem)] font-extrabold leading-none tracking-[-0.04em]">{title}</h1>
        {lead ? <p className="mt-2 max-w-2xl text-ink/70">{lead}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

/** Empty list: say why it is empty and offer the next step. */
export function EmptyState({ title, body, action }: { title: string; body: React.ReactNode; action?: { href: string; label: string } }) {
  return (
    <div className="rounded-[24px] bg-white px-6 py-10 text-center">
      <p className="font-display text-xl font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-ink/70">{body}</p>
      {action ? (
        <Link href={action.href} className={`${btn.primary} mt-4`}>
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
  id,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} aria-labelledby={title && id ? `${id}-title` : undefined} className={`rounded-[24px] bg-white p-5 sm:p-6 ${className}`}>
      {title ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id={id ? `${id}-title` : undefined} className="font-display text-xl font-bold tracking-[-0.02em]">
            {title}
          </h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

const statusTone: Record<string, string> = {
  placed: "bg-accent-soft text-ink",
  confirmed: "bg-lilac/50 text-ink",
  packed: "bg-lilac/50 text-ink",
  shipped: "bg-brand-soft text-brand-deep",
  delivered: "bg-ok-soft text-ok",
  cancelled: "bg-line/70 text-ink/70",
  refunded: "bg-line/70 text-ink/70",
};

export function StatusBadge({ status, label }: { status: string; label: string }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${statusTone[status] ?? "bg-line"}`}>
      {label}
    </span>
  );
}

export const paymentLabels: Record<string, string> = {
  unpaid: "Unpaid",
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  partially_refunded: "Part refunded",
  refunded: "Refunded",
};

const paymentTone: Record<string, string> = {
  unpaid: "text-ink/70 ring-1 ring-inset ring-line",
  pending: "text-ink/70 ring-1 ring-inset ring-line",
  paid: "text-ok ring-1 ring-inset ring-ok/30",
  failed: "bg-alert-ink text-white",
  partially_refunded: "text-ink/70 ring-1 ring-inset ring-line",
  refunded: "text-ink/70 ring-1 ring-inset ring-line",
};

export function PaymentBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${paymentTone[status] ?? ""}`}>
      {paymentLabels[status] ?? status}
    </span>
  );
}

export const providerLabels: Record<string, string> = { stripe: "Card (Stripe)", paypal: "PayPal", jazzcash: "JazzCash", cod: "Cash on delivery" };

/** Label for an order's payment method, including owner-defined ones ("manual:bank-transfer-1a2b3c" -> "Bank transfer"). */
export function providerLabel(id: string) {
  if (providerLabels[id]) return providerLabels[id];
  if (!id.startsWith("manual:")) return id;
  const words = id
    .slice(7)
    .replace(/-[0-9a-f]{6}$/, "")
    .replace(/-/g, " ")
    .trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Manual payment";
}

/** Pill-shaped button/link styles, shared so every screen matches. */
export const btn = {
  primary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-[15px] font-semibold text-white hover:bg-brand disabled:cursor-not-allowed disabled:opacity-50",
  secondary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-2 border-line bg-white px-5 text-[15px] font-semibold hover:border-ink/40 disabled:cursor-not-allowed disabled:opacity-50",
  danger:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-2 border-alert-ink/30 bg-white px-5 text-[15px] font-semibold text-alert-ink hover:border-alert-ink disabled:cursor-not-allowed disabled:opacity-50",
  small:
    "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border-2 border-line bg-white px-3.5 text-sm font-semibold hover:border-ink/40 disabled:cursor-not-allowed disabled:opacity-50",
};

export const input =
  "block w-full min-h-11 rounded-2xl border-2 border-line bg-white px-3.5 py-2 text-base text-ink placeholder:text-ink/40 hover:border-ink/30 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/20 aria-[invalid=true]:border-alert-ink";

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy className="space-y-4">
      <div className="h-10 w-56 animate-pulse rounded-2xl bg-line" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-28 animate-pulse rounded-[24px] bg-white" />
      ))}
    </div>
  );
}
