import type { OrderStatus } from "@/server/orders/service";
import { store } from "@/config/store";

/** What the order pages show. Mirrors the backend order + status events. */
export type OrderEventView = { status: OrderStatus; at: string; note?: string | null };
export type OrderTrackingView = {
  number: string;
  status: OrderStatus;
  placedAt: string;
  events: OrderEventView[];
  courier?: string | null;
  trackingNumber?: string | null;
};

const flow: OrderStatus[] = ["placed", "confirmed", "packed", "shipped", "delivered"];

// Kept on the frontend (the backend's statusLabels lives in server code).
export const orderStatusLabel: Record<OrderStatus, string> = {
  placed: "Placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

const hint: Record<OrderStatus, string> = {
  placed: "We've got your order.",
  confirmed: "Payment checked and order accepted.",
  packed: "Boxed up and waiting for the courier.",
  shipped: "On its way to you.",
  delivered: "Delivered. Enjoy!",
  cancelled: "This order was cancelled.",
  refunded: "Your money has been sent back.",
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: store.timeZone }).format(new Date(iso));

/**
 * Placed → Confirmed → Packed → Shipped → Delivered, with Cancelled/Refunded
 * as an end state. Vertical on phones, horizontal from 640px.
 */
export function OrderTimeline({ order }: { order: OrderTrackingView }) {
  const ended = order.status === "cancelled" || order.status === "refunded";
  const reached = new Map(order.events.map((e) => [e.status, e]));
  // Last normal step reached (for cancelled orders, the step before it stopped)
  let current = flow.indexOf(order.status);
  if (current < 0) current = Math.max(0, ...flow.map((s, i) => (reached.has(s) ? i : 0)));
  const steps = ended ? [...flow.slice(0, current + 1), order.status] : flow;
  const last = ended ? steps.length - 1 : current;
  const pct = steps.length > 1 ? (last / (steps.length - 1)) * 100 : 0;

  return (
    <div>
      <ol className="relative grid gap-6 sm:flex sm:justify-between sm:gap-2" aria-label="Order progress">
        {/* track + fill: vertical on phones, horizontal on wider screens */}
        <span aria-hidden className="absolute bottom-3 left-[15px] top-3 w-[3px] rounded-full bg-line sm:inset-x-6 sm:bottom-auto sm:left-6 sm:top-[14px] sm:h-[3px] sm:w-auto" />
        <span
          aria-hidden
          className={`timeline-fill absolute left-[15px] top-3 rounded-full sm:left-6 sm:top-[14px] ${ended ? "bg-alert" : "bg-brand"}`}
          style={{ ["--p" as string]: pct / 100 }}
        />
        {steps.map((s, i) => {
          const done = i <= last;
          const now = i === last;
          const ev = reached.get(s);
          const bad = s === "cancelled" || s === "refunded";
          return (
            <li key={s} className="relative flex items-start gap-4 sm:flex-1 sm:flex-col sm:items-center sm:gap-2 sm:text-center" aria-current={now ? "step" : undefined}>
              <span
                className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ring-4 ring-white transition-colors ${
                  done ? (bad ? "bg-alert text-white" : "bg-brand text-white") : "bg-line text-ink/50"
                } ${now && !ended && s !== "delivered" ? "after:absolute after:inset-0 after:animate-ping after:rounded-full after:bg-brand/40 motion-reduce:after:hidden" : ""}`}
                aria-hidden
              >
                {done ? (
                  bad ? "✕" : (
                    <svg viewBox="0 0 16 16" className="h-4 w-4"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  )
                ) : i + 1}
              </span>
              <span className="min-w-0">
                <span className={`block font-semibold ${done ? "" : "text-ink/50"}`}>{orderStatusLabel[s]}</span>
                {ev ? <span className="block text-sm text-ink/60">{when(ev.at)}</span> : null}
                {now ? <span className="mt-0.5 block text-sm text-ink/75 sm:max-w-[16ch]">{hint[s]}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>

      {order.courier || order.trackingNumber ? (
        <p className="mt-7 bg-surface p-4 text-[15px]">
          <span className="font-semibold">Courier:</span> {order.courier ?? "Not set"}
          {order.trackingNumber ? (
            <>
              {" "}
              <span className="text-ink/40" aria-hidden>|</span> <span className="font-semibold">Tracking number:</span>{" "}
              <span className="font-mono">{order.trackingNumber}</span>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/** From the backend's order view (dates may be Date or ISO strings after JSON). */
export function toTracking(v: {
  number: string;
  status: OrderStatus;
  createdAt: string | Date;
  steps: { status: OrderStatus; at: string | Date | null }[];
  courier?: string | null;
  trackingNumber?: string | null;
}): OrderTrackingView {
  const iso = (d: string | Date) => (typeof d === "string" ? d : d.toISOString());
  return {
    number: v.number,
    status: v.status,
    placedAt: iso(v.createdAt),
    events: v.steps.filter((s) => s.at).map((s) => ({ status: s.status, at: iso(s.at!) })),
    courier: v.courier,
    trackingNumber: v.trackingNumber,
  };
}
