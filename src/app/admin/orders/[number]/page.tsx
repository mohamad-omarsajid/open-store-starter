import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { nextStatuses, statusLabels } from "@/server/orders/service";
import { loadSite } from "@/components/site-data";
import { getStoreContact } from "@/server/site";
import { allowed, requireAdmin } from "@/components/admin/guard";
import { loadOrder, type OrderDetail as Detail } from "@/components/admin/data";
import { PageHeader, Panel, PaymentBadge, Skeleton, StatusBadge, paymentLabels, providerLabels } from "@/components/admin/ui";
import { CashReceived, OrderStatusActions, PrintButtons, RefundForm, TrackingForm } from "@/components/admin/order-actions";
import { fmt, money } from "@/components/admin/format";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/admin/orders/[number]">): Promise<Metadata> {
  const { number } = await params;
  return { title: `Order ${decodeURIComponent(number).slice(0, 20)}` };
}

export default function OrderPage({ params }: PageProps<"/admin/orders/[number]">) {
  return (
    <Suspense fallback={<Skeleton rows={3} />}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

async function OrderDetail({ params }: { params: PageProps<"/admin/orders/[number]">["params"] }) {
  const { number } = await params;
  const ctx = await requireAdmin(`/admin/orders/${number}`);
  if (!allowed(ctx)) return null;
  const [o, site, contact] = await Promise.all([loadOrder(ctx, decodeURIComponent(number)), loadSite(), getStoreContact()]);
  if (!o) notFound();
  const brand = site.brand.name;
  const email = contact.supportEmail;

  const next = (o.nextAllowed ?? nextStatuses[o.status]).filter((st): st is typeof o.status => st in statusLabels).map((s) => ({ status: s, label: statusLabels[s] }));
  const units = o.items.reduce((s, i) => s + i.qty, 0);
  const addr = o.shippingAddress;
  const canRefund = o.canRefund;
  const cashDue = o.canMarkPaid;

  return (
    <>
      <div data-noprint>
        <PageHeader
          title={o.number}
          crumbs={[{ label: "Sales" }, { label: "Orders", href: "/admin/orders" }]}
          lead={
            <>
              Placed {fmt.dateTime(o.createdAt)} by {o.name} · {units} {units === 1 ? "item" : "items"} · {money(o.total)}
            </>
          }
        >
          <PrintButtons />
        </PageHeader>

        <div className="mb-6 flex flex-wrap items-center gap-2">
          <StatusBadge status={o.status} label={statusLabels[o.status]} />
          <PaymentBadge status={o.paymentStatus} />
          <span className="text-sm text-ink/65">{providerLabels[o.paymentProvider]}</span>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            <Panel title="Items" id="items">
              <ul className="divide-y divide-line">
                {o.items.map((i) => (
                  <li key={i.variantId} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-3">
                    <span className="min-w-0 flex-1">
                      <Link href={`/admin/products/${i.productId}`} className="rounded font-semibold hover:underline">
                        {i.name}
                      </Link>
                      <span className="block text-sm text-ink/60">
                        {i.variantLabel} · SKU {i.sku}
                      </span>
                    </span>
                    <span className="text-sm tabular-nums text-ink/70">
                      {i.qty} × {money(i.unitPrice)}
                    </span>
                    <span className="w-24 text-right font-semibold tabular-nums">{money(i.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <Totals o={o} />
            </Panel>

            <Panel title="Status" id="status">
              <OrderStatusActions
                number={o.number}
                status={o.status}
                statusLabel={statusLabels[o.status]}
                next={next}
                paymentProvider={o.paymentProvider}
                paymentStatus={o.paymentStatus}
                total={o.total}
                refunded={o.refunded}
                courier={o.courier}
                trackingNumber={o.trackingNumber}
              />
            </Panel>

            <Panel title="Timeline" id="timeline">
              <ol className="relative ml-2 border-l-2 border-line">
                {[...o.events].reverse().map((e, i) => (
                  <li key={i} className="relative pb-5 pl-6 last:pb-0">
                    <span aria-hidden className={`absolute -left-[7px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white ${i === 0 ? "bg-brand" : "bg-line"}`} />
                    <p className="font-semibold">
                      {e.status ? statusLabels[e.status] : null}
                      {e.status && e.paymentStatus ? " · " : null}
                      {e.paymentStatus ? `Payment ${paymentLabels[e.paymentStatus].toLowerCase()}` : null}
                    </p>
                    <p className="text-sm text-ink/60">
                      {fmt.dateTime(e.at)} · by {actorLabel(e.actor)}
                    </p>
                    {e.note ? <p className="mt-1 text-[15px] text-ink/80">{e.note}</p> : null}
                  </li>
                ))}
              </ol>
            </Panel>
          </div>

          <div className="min-w-0 space-y-6">
            <Panel title="Customer" id="customer">
              <p className="font-semibold">{o.name}</p>
              <a href={`mailto:${o.email}`} className="break-all rounded text-brand underline underline-offset-4">
                {o.email}
              </a>
              <p className="mt-1 text-sm text-ink/60">{o.customerId ? "Has an account" : "Checked out as a guest"}</p>
              {o.customerNote ? (
                <p className="mt-3 rounded-2xl bg-accent-soft px-4 py-3 text-[15px]">
                  <span className="font-semibold">Note from customer:</span> {o.customerNote}
                </p>
              ) : null}
            </Panel>

            <Panel title="Delivery" id="delivery">
              <address className="not-italic leading-relaxed">
                {addr.name}
                <br />
                {addr.line1}
                {addr.line2 ? (
                  <>
                    <br />
                    {addr.line2}
                  </>
                ) : null}
                <br />
                {addr.city} {addr.postcode}
                <br />
                {addr.country}
                {addr.phone ? (
                  <>
                    <br />
                    {addr.phone}
                  </>
                ) : null}
              </address>
              <p className="mt-3 text-sm text-ink/65">{o.shippingMethod}</p>
              {["confirmed", "packed", "shipped", "delivered"].includes(o.status) ? (
                <div className="mt-4 border-t border-line pt-4">
                  <h3 className="mb-2 font-semibold">Courier and tracking</h3>
                  <TrackingForm number={o.number} courier={o.courier} trackingNumber={o.trackingNumber} />
                </div>
              ) : null}
            </Panel>

            <Panel title="Payment" id="payment">
              <p className="text-[15px]">
                {providerLabels[o.paymentProvider]} · <PaymentBadge status={o.paymentStatus} />
              </p>
              <div className="mt-4 space-y-5">
                {cashDue ? <CashReceived number={o.number} total={o.total} /> : null}
                {canRefund || o.refunded > 0 ? (
                  <div className={cashDue ? "border-t border-line pt-4" : ""}>
                    <h3 className="mb-1 font-semibold">Refund</h3>
                    <RefundForm number={o.number} total={o.total} refunded={o.refunded} />
                  </div>
                ) : null}
                {!cashDue && !canRefund && !o.refunded ? (
                  <p className="text-[15px] text-ink/70">
                    {o.paymentStatus === "failed" ? "The payment failed, so there is nothing to refund. The customer can try again from their order email." : "Nothing to collect or refund."}
                  </p>
                ) : null}
              </div>
            </Panel>
          </div>
        </div>
      </div>

      <PrintDoc o={o} kind="invoice" brand={brand} email={email} />
      <PrintDoc o={o} kind="slip" brand={brand} email={email} />
    </>
  );
}

function actorLabel(actor: string) {
  if (actor.startsWith("webhook:")) return `${providerLabels[actor.slice(8)] ?? actor.slice(8)} (automatic)`;
  return { admin: "you", customer: "the customer", system: "the store (automatic)" }[actor] ?? actor;
}

function Totals({ o }: { o: Detail }) {
  const row = (label: React.ReactNode, v: React.ReactNode, strong = false) => (
    <div className={`flex justify-between gap-4 ${strong ? "pt-2 text-lg font-bold" : "text-ink/75"}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{v}</dd>
    </div>
  );
  return (
    <dl className="mt-2 space-y-1 border-t border-line pt-3 text-[15px]">
      {row("Subtotal", money(o.subtotal))}
      {o.discount ? row(`Discount${o.couponCode ? ` (${o.couponCode})` : ""}`, `−${money(o.discount)}`) : null}
      {row("Shipping", o.shipping ? money(o.shipping) : "Free")}
      {row("Total", money(o.total), true)}
      {row("Includes VAT (20%)", money(o.tax))}
      {o.refunded ? row("Refunded", `−${money(o.refunded)}`) : null}
    </dl>
  );
}

/** Print-only documents: shown by the print stylesheet in the admin layout. */
function PrintDoc({ o, kind, brand, email }: { o: Detail; kind: "invoice" | "slip"; brand: string; email: string }) {
  const a = o.shippingAddress;
  return (
    <section data-print-doc={kind} className="text-[12pt] text-black">
      <header className="flex items-start justify-between border-b-2 border-black pb-4">
        <div>
          <p className="font-display text-[22pt] font-bold leading-none">{brand}</p>
          <p className="mt-1">{email}</p>
        </div>
        <div className="text-right">
          <p className="text-[16pt] font-bold">{kind === "invoice" ? "Invoice" : "Packing slip"}</p>
          <p>Order {o.number}</p>
          <p>{fmt.date(o.createdAt)}</p>
        </div>
      </header>
      <div className="mt-5 grid grid-cols-2 gap-6">
        <div>
          <p className="font-bold">{kind === "invoice" ? "Bill to" : "Ship to"}</p>
          <p>
            {a.name}
            <br />
            {a.line1}
            {a.line2 ? (
              <>
                <br />
                {a.line2}
              </>
            ) : null}
            <br />
            {a.city} {a.postcode}
            <br />
            {a.country}
          </p>
        </div>
        <div>
          <p className="font-bold">Delivery</p>
          <p>{o.shippingMethod}</p>
          {o.courier ? (
            <p>
              {o.courier} {o.trackingNumber}
            </p>
          ) : null}
          {kind === "invoice" ? <p className="mt-2">Paid by: {providerLabels[o.paymentProvider]}</p> : null}
        </div>
      </div>
      <table className="mt-6 w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-black">
            {kind === "slip" ? <th className="w-10 py-1">✓</th> : null}
            <th className="py-1">Item</th>
            <th className="py-1">SKU</th>
            <th className="py-1 text-right">Qty</th>
            {kind === "invoice" ? (
              <>
                <th className="py-1 text-right">Price</th>
                <th className="py-1 text-right">Total</th>
              </>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {o.items.map((i) => (
            <tr key={i.variantId} className="border-b border-black/30">
              {kind === "slip" ? (
                <td className="py-2">
                  <span className="inline-block h-4 w-4 border border-black" />
                </td>
              ) : null}
              <td className="py-2">
                {i.name}
                <br />
                <span className="text-[10pt]">{i.variantLabel}</span>
              </td>
              <td className="py-2">{i.sku}</td>
              <td className="py-2 text-right">{i.qty}</td>
              {kind === "invoice" ? (
                <>
                  <td className="py-2 text-right">{money(i.unitPrice)}</td>
                  <td className="py-2 text-right">{money(i.lineTotal)}</td>
                </>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      {kind === "invoice" ? (
        <div className="ml-auto mt-4 w-64">
          <Totals o={o} />
        </div>
      ) : (
        <p className="mt-6">{o.customerNote ? `Customer note: ${o.customerNote}` : "Thank you for your order."}</p>
      )}
    </section>
  );
}
