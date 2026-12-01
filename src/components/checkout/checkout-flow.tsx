"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { store } from "@/config/store";
import type { ProductArtSpec } from "@/data/types";
import type { CheckoutQuote } from "@/server/checkout/service";
import { ProductArt } from "../product-art";
import { useMoney } from "../price";
import { useStore } from "../store-provider";

/**
 * Checkout: Address → Delivery → Payment → Review (BRD). The browser only
 * collects choices; the server prices everything again before payment.
 *
 * `preview` (no database) walks through every step using the cart price
 * check (/api/cart/quote) and the store's published delivery rules, but
 * cannot place an order.
 */

type Step = "address" | "delivery" | "payment" | "review";
const STEPS: { id: Step; label: string }[] = [
  { id: "address", label: "Address" },
  { id: "delivery", label: "Delivery" },
  { id: "payment", label: "Payment" },
  { id: "review", label: "Review" },
];

type Address = {
  name: string;
  line1: string;
  line2: string;
  city: string;
  region: string;
  postcode: string;
  country: string;
  phone: string;
};

type Line = {
  variantId: string;
  available: boolean;
  qty?: number;
  lineTotal?: number;
  variantLabel?: string;
  product?: { slug: string; name: string; brand: string; art: ProductArtSpec; optionName: string };
};
type CartQuote = { lines: Line[]; subtotal: number; shipping: number; total: number };

/** Server's error body: { error: { code, message } } */
const errMessage = (data: unknown, fallback: string) =>
  (data as { error?: { message?: string } } | null)?.error?.message ?? fallback;
const errCode = (data: unknown) => (data as { error?: { code?: string } } | null)?.error?.code;

type Rate = { id: string; label: string; detail: string; price: number };
type Method = { id: string; label: string; detail: string; disabled?: string };

const COUNTRIES = [
  { code: "GB", label: "United Kingdom" },
  { code: "US", label: "United States" },
  { code: "PK", label: "Pakistan" },
];

/** Delivery options from the store's published rules (preview only; the server sends real rates). */
function previewRates(subtotal: number): Rate[] {
  const free = subtotal >= store.freeShippingOver;
  return [
    { id: "standard", label: "Standard", detail: "2–3 working days", price: free ? 0 : store.flatShipping },
    { id: "express", label: "Next day", detail: "Order by 3pm, arrives tomorrow", price: 695 },
  ];
}

function methods(total: number): Method[] {
  return [
    { id: "stripe", label: "Card", detail: "Visa, Mastercard, Apple Pay, Google Pay. Paid securely on Stripe." },
    { id: "paypal", label: "PayPal", detail: "You'll confirm on PayPal and come straight back." },
    {
      id: "cod",
      label: "Cash on delivery",
      detail: "Pay the courier when it arrives.",
      disabled: total > store.codMaxOrder ? "Not available on orders this large" : undefined,
    },
  ];
}

const field =
  "h-13 w-full border-2 border-line bg-surface px-4 text-base outline-none transition-colors placeholder:text-ink/40 focus:border-brand aria-[invalid=true]:border-alert";

export function CheckoutFlow({ preview, email, cancelled }: { preview: boolean; email?: string; cancelled?: string }) {
  const router = useRouter();
  const uid = useId();
  const money = useMoney();
  const { cart, ready, currency, clearCart } = useStore();
  const [step, setStep] = useState<Step>("address");
  const [furthest, setFurthest] = useState(0);
  const [address, setAddress] = useState<Address>({ name: "", line1: "", line2: "", city: "", region: "", postcode: "", country: "GB", phone: "" });
  const [rateId, setRateId] = useState("standard");
  const [methodId, setMethodId] = useState("stripe");
  const [coupon, setCoupon] = useState("");
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [server, setServer] = useState<CheckoutQuote | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState(false);
  const [requote, setRequote] = useState(0);
  const [placing, setPlacing] = useState(false);
  const [placeMsg, setPlaceMsg] = useState<string | null>(null);
  const idem = useRef<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const stepsRef = useRef<HTMLOListElement>(null);

  const lines = useMemo(() => cart.map(({ variantId, qty }) => ({ variantId, qty })), [cart]);
  const country = furthest >= 1 ? address.country : undefined;

  // Price everything on the server whenever an input that changes the price changes.
  // Connected: the full checkout quote (rates, coupon, tax, payment options).
  // Preview: the cart price check, plus the store's published delivery rules.
  useEffect(() => {
    if (!ready || lines.length === 0) return;
    const ctrl = new AbortController();
    const url = preview ? "/api/cart/quote" : "/api/checkout/quote";
    const body = preview
      ? { lines }
      : {
          lines,
          address: country ? { country, region: address.region || null } : undefined,
          shippingRateId: rateId,
          couponCode: appliedCoupon,
          currency,
        };
    fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((q) => {
        if (preview) setQuote(q as CartQuote);
        else {
          const sq = q as CheckoutQuote;
          setServer(sq);
          setQuote({ lines: sq.lines as Line[], subtotal: sq.subtotal, shipping: sq.shipping, total: sq.total });
          if (sq.coupon) setCouponMsg(sq.coupon.ok ? `${sq.coupon.code} applied` : sq.coupon.message);
        }
        setQuoteError(false);
      })
      .catch((e) => {
        if (e?.name !== "AbortError") setQuoteError(true);
      });
    return () => ctrl.abort();
  }, [lines, ready, preview, country, address.region, rateId, appliedCoupon, currency, requote]);

  const rates: Rate[] = useMemo(
    () =>
      server
        ? server.shippingOptions.map((o) => ({
            id: o.id,
            label: o.name,
            detail: o.etaDays ? `${o.etaDays} working days` : "",
            price: o.price,
          }))
        : previewRates(quote?.subtotal ?? 0),
    [server, quote?.subtotal],
  );
  const rate =
    rates.find((r) => r.id === rateId) ??
    rates.find((r) => r.id === server?.shippingRateId) ??
    rates[0] ?? { id: "", label: "No delivery option", detail: "", price: 0 };
  const subtotal = quote?.subtotal ?? 0;
  const discount = server?.discount ?? 0;
  const tax = server && server.taxEnabled && !server.pricesIncludeTax ? server.tax : 0;
  const total = server ? server.total : subtotal + rate.price;
  const pay: Method[] = server
    ? server.paymentOptions.map((m) => ({
        id: m.id,
        label: m.name,
        detail: m.description,
        disabled: m.available ? undefined : (m.reason ?? "Not available for this order"),
      }))
    : methods(total);
  // COD can become unavailable if the order grows; then card is used.
  const picked = pay.find((m) => m.id === methodId);
  // undefined when nothing can be used for this order (the server says why)
  const method = picked && !picked.disabled ? picked : pay.find((m) => !m.disabled);
  const noPayment = pay.length === 0 ? "No payment methods are switched on for this store yet." : !method ? pay[0].disabled : null;

  const index = STEPS.findIndex((s) => s.id === step);
  const go = (s: Step) => {
    const i = STEPS.findIndex((x) => x.id === s);
    setStep(s);
    setFurthest((f) => Math.max(f, i));
    // Bring the new step into view on phones, and move focus to its heading.
    requestAnimationFrame(() => {
      const h = panel.current?.querySelector("h2");
      if (h instanceof HTMLElement) h.focus({ preventScroll: true });
      // Only scroll when the step bar has gone off the top (long address form on phones).
      const bar = stepsRef.current;
      const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0;
      const top = bar?.getBoundingClientRect().top ?? 0;
      if (bar && top < header) {
        window.scrollBy({ top: top - header - 12, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
    });
  };

  function submitAddress(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    go("delivery");
  }

  function applyCoupon() {
    const code = coupon.trim();
    if (!code) return;
    if (preview) return setCouponMsg("Coupons are checked on our server, which isn't connected in this preview.");
    setCouponMsg("Checking…");
    setAppliedCoupon(code); // the quote above validates it and reports back
  }

  async function placeOrder() {
    setPlaceMsg(null);
    if (preview) {
      setPlaceMsg("This is a preview: orders can't be placed until the store's database and payments are connected.");
      return;
    }
    if (!rate.id) return setPlaceMsg("There's no delivery option for this address yet. Try another address or contact us.");
    if (!method) return setPlaceMsg(`No payment method is available for this order. ${noPayment ?? ""}`.trim());
    setPlacing(true);
    idem.current ??= crypto.randomUUID();
    try {
      // The server places the order from the account's saved cart: send it the current one.
      const synced = await fetch("/api/cart", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ lines }) });
      if (!synced.ok) {
        setPlaceMsg(errMessage(await synced.json().catch(() => null), "We couldn't save your cart. Please try again."));
        return;
      }
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          address: { ...address, line2: address.line2 || null, region: address.region || null, phone: address.phone || null },
          saveAddress: true,
          shippingRateId: rate.id,
          couponCode: appliedCoupon,
          currency,
          paymentMethod: method?.id,
          idempotencyKey: idem.current,
          expectedTotal: total,
          customerNote: note.trim() || null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const code = errCode(data);
        if (code === "total_changed" || code === "stock_changed" || code === "shipping_unavailable" || code === "coupon_invalid") {
          // Prices or stock moved since the customer looked: show the new numbers before asking again.
          setRequote((n) => n + 1);
          idem.current = null;
        }
        if (code === "login_required") {
          router.replace("/signin?next=/checkout");
          return;
        }
        setPlaceMsg(errMessage(data, "We couldn't place your order. Nothing was charged. Please try again."));
        return;
      }
      // next: { type: "redirect", url } → the payment page (Stripe/PayPal hosted);
      // { type: "none", url } → cash on delivery: straight to the confirmation page.
      const next = data?.next as { type: string; url: string } | undefined;
      clearCart(); // the order took the server cart; keep this device in step
      if (next?.type === "redirect") window.location.assign(next.url);
      else router.push(`/order/${encodeURIComponent(data?.order?.number ?? "")}`);
    } catch {
      setPlaceMsg("We couldn't reach the store. Check your connection; nothing was charged.");
    } finally {
      setPlacing(false);
    }
  }

  if (ready && cart.length === 0) {
    return (
      <div className="mx-auto mt-10 max-w-lg border border-line bg-surface p-8 text-center">
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em]">Your cart is empty</h1>
        <p className="mt-2 text-ink/70">Add something first, then come back to check out.</p>
        <Link href="/shop" className="mt-6 inline-flex h-13 items-center bg-brand px-7 font-bold text-white hover:bg-brand-deep">
          Browse the shop
        </Link>
      </div>
    );
  }

  const addrSummary = [address.line1, address.line2, address.city, address.postcode, COUNTRIES.find((c) => c.code === address.country)?.label]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
      <div>
        {cancelled ? (
          <p role="status" className="mb-5 bg-accent-soft p-4 text-[15px]">
            <span className="font-semibold">Payment not finished.</span> Order {cancelled} wasn&apos;t paid and nothing was charged. You can try again below.
          </p>
        ) : null}
        {preview ? (
          <p className="mb-5 bg-lilac/60 p-4 text-[15px]">
            <span className="font-semibold">Preview.</span> You can try every step, but placing an order needs the store&apos;s database and payments connected.
          </p>
        ) : null}

        {/* Steps: done steps can be revisited */}
        <ol ref={stepsRef} className="flex gap-1.5 overflow-x-auto pb-1 text-sm font-semibold" aria-label="Checkout steps">
          {STEPS.map((s, i) => {
            const now = s.id === step;
            const reachable = i <= furthest && !now;
            return (
              <li key={s.id} className="shrink-0">
                <button
                  type="button"
                  disabled={!reachable}
                  onClick={() => go(s.id)}
                  aria-current={now ? "step" : undefined}
                  className={`flex h-10 items-center gap-2 px-4 transition-colors ${
                    now ? "bg-ink text-white" : i < index || i <= furthest ? "bg-surface text-ink hover:bg-brand-soft" : "bg-white/60 text-ink/45"
                  }`}
                >
                  <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${now ? "bg-accent text-ink" : i <= furthest ? "bg-brand text-white" : "bg-line"}`} aria-hidden>
                    {i < furthest && !now ? "✓" : i + 1}
                  </span>
                  {s.label}
                </button>
              </li>
            );
          })}
        </ol>

        <div ref={panel} key={step} className="animate-step mt-5 border border-line bg-surface p-5 sm:p-8">
          {step === "address" ? (
            <form onSubmit={submitAddress} className="grid gap-4" aria-labelledby={`${uid}-h`}>
              <h2 id={`${uid}-h`} tabIndex={-1} className="font-display text-3xl font-semibold tracking-[-0.03em] outline-none focus-visible:outline-none">Where should we send it?</h2>
              {email ? <p className="-mt-2 text-ink/65">Signed in as {email}</p> : null}
              <Field id={`${uid}-name`} label="Full name">
                <input id={`${uid}-name`} required autoComplete="name" className={field} value={address.name} onChange={(e) => setAddress({ ...address, name: e.target.value })} />
              </Field>
              <Field id={`${uid}-l1`} label="Address">
                <input id={`${uid}-l1`} required autoComplete="address-line1" className={field} value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} />
              </Field>
              <Field id={`${uid}-l2`} label="Flat, suite, etc." optional>
                <input id={`${uid}-l2`} autoComplete="address-line2" className={field} value={address.line2} onChange={(e) => setAddress({ ...address, line2: e.target.value })} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id={`${uid}-city`} label="Town or city">
                  <input id={`${uid}-city`} required autoComplete="address-level2" className={field} value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} />
                </Field>
                <Field id={`${uid}-pc`} label="Postcode">
                  <input id={`${uid}-pc`} required autoComplete="postal-code" className={`${field} uppercase`} value={address.postcode} onChange={(e) => setAddress({ ...address, postcode: e.target.value })} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id={`${uid}-country`} label="Country">
                  <select id={`${uid}-country`} autoComplete="country" className={`${field} appearance-none`} value={address.country} onChange={(e) => setAddress({ ...address, country: e.target.value })}>
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.label}</option>
                    ))}
                  </select>
                </Field>
                <Field id={`${uid}-phone`} label="Phone" hint="For the courier, only if there's a problem">
                  <input id={`${uid}-phone`} type="tel" required autoComplete="tel" inputMode="tel" className={field} value={address.phone} onChange={(e) => setAddress({ ...address, phone: e.target.value })} />
                </Field>
              </div>
              <Next>Continue to delivery</Next>
            </form>
          ) : null}

          {step === "delivery" ? (
            <div className="grid gap-4">
              <h2 tabIndex={-1} className="font-display text-3xl font-semibold tracking-[-0.03em] outline-none focus-visible:outline-none">How fast?</h2>
              <Choices
                name="rate"
                value={rate.id}
                onChange={setRateId}
                options={rates.map((r) => ({ id: r.id, label: r.label, detail: r.detail, aside: r.price === 0 ? "Free" : money(r.price) }))}
              />
              <Next onClick={() => go("payment")}>Continue to payment</Next>
            </div>
          ) : null}

          {step === "payment" ? (
            <div className="grid gap-4">
              <h2 tabIndex={-1} className="font-display text-3xl font-semibold tracking-[-0.03em] outline-none focus-visible:outline-none">How would you like to pay?</h2>
              <Choices name="pay" value={method?.id ?? ""} onChange={setMethodId} options={pay.map((m) => ({ id: m.id, label: m.label, detail: m.disabled ?? m.detail, disabled: Boolean(m.disabled) }))} />
              {noPayment ? (
                <p role="alert" className=" bg-accent-soft p-4 text-[15px]">
                  <span className="font-semibold">No payment method is available for this order.</span> {noPayment}
                </p>
              ) : (
                <p className="text-sm text-ink/60">You enter card details on the payment provider&apos;s page, never on ours. Your order is marked paid only when the provider confirms it.</p>
              )}
              <Next onClick={() => go("review")} disabled={Boolean(noPayment)}>Review order</Next>
            </div>
          ) : null}

          {step === "review" ? (
            <div className="grid gap-5">
              <h2 tabIndex={-1} className="font-display text-3xl font-semibold tracking-[-0.03em] outline-none focus-visible:outline-none">Check and place your order</h2>
              <dl className="grid gap-3 text-[15px]">
                <Summary label="Deliver to" value={`${address.name}, ${addrSummary}`} onEdit={() => go("address")} />
                <Summary label="Delivery" value={`${rate.label}: ${rate.detail}`} onEdit={() => go("delivery")} />
                <Summary label="Payment" value={method?.label ?? "None available"} onEdit={() => go("payment")} />
              </dl>
              <div className="grid gap-1.5">
                <label htmlFor={`${uid}-note`} className="text-sm font-semibold">
                  Note for us <span className="font-normal text-ink/55">(optional)</span>
                </label>
                <textarea id={`${uid}-note`} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} h-auto py-3`} placeholder="Leave with a neighbour, gift message…" />
              </div>
              <p role="status" aria-live="polite" className={placeMsg ? " bg-accent-soft p-4 text-[15px]" : "sr-only"}>
                {placeMsg}
              </p>
              <button
                type="button"
                onClick={placeOrder}
                disabled={placing || !quote}
                className="h-15 bg-brand text-lg font-bold text-white transition-[background-color,transform] hover:bg-brand-deep active:scale-[.98] disabled:opacity-60"
              >
                {placing ? "Placing order…" : `Place order · ${money(total)}`}
              </button>
              <p className="text-sm text-ink/60">By placing your order you agree to our terms. We&apos;ll email your confirmation and every status change.</p>
            </div>
          ) : null}
        </div>
      </div>

      {/* Order summary: sticky beside the steps, first on phones as a compact card */}
      <aside className="order-first border border-line bg-surface p-5 sm:p-6 lg:sticky lg:top-[calc(var(--header-h)+16px)] lg:order-none" aria-label="Order summary">
        <h2 className="font-display text-xl font-bold">Your order</h2>
        {quoteError ? (
          <p className="mt-3 text-ink/70">We couldn&apos;t price your cart. Reload the page to try again.</p>
        ) : !quote ? (
          <div className="mt-4 grid gap-3" aria-busy>
            {[0, 1].map((i) => <div key={i} className="h-16 animate-pulse bg-line/60" />)}
          </div>
        ) : (
          <>
            <ul className="mt-4 grid max-h-[300px] gap-3 overflow-y-auto pr-1">
              {quote.lines.map((l) =>
                l.product && l.available ? (
                  <li key={l.variantId} className="flex items-center gap-3">
                    <span className="relative h-16 w-16 shrink-0">
                      <span className="absolute inset-0 overflow-clip" style={{ background: l.product.art.panel }}>
                        <ProductArt art={l.product.art} brand={l.product.brand} cover sizes="64px" className="absolute inset-0 h-full w-full" />
                      </span>
                      <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1 text-[11px] font-bold text-white ring-2 ring-white">
                        <span className="sr-only">Quantity </span>{l.qty}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{l.product.name}</span>
                      <span className="block text-sm text-ink/60">{l.variantLabel}</span>
                    </span>
                    <span className="font-semibold">{money(l.lineTotal ?? 0)}</span>
                  </li>
                ) : null,
              )}
            </ul>

            <div className="mt-5 flex gap-2">
              <label htmlFor={`${uid}-coupon`} className="sr-only">Coupon code</label>
              <input id={`${uid}-coupon`} value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Coupon code" className={`${field} h-12 uppercase`} />
              <button type="button" onClick={applyCoupon} className="h-12 shrink-0 border-2 border-ink px-5 font-semibold hover:bg-ink hover:text-white">
                Apply
              </button>
            </div>
            {couponMsg ? <p className="mt-2 text-sm text-ink/70" role="status">{couponMsg}</p> : null}

            <dl className="mt-5 space-y-2 text-[15px]">
              <div className="flex justify-between"><dt className="text-ink/70">Subtotal</dt><dd className="font-semibold">{money(subtotal)}</dd></div>
              <div className="flex justify-between">
                <dt className="text-ink/70">Delivery{furthest >= 1 ? ` (${rate.label})` : ""}</dt>
                <dd className="font-semibold">{rate.price === 0 ? "Free" : money(rate.price)}</dd>
              </div>
              {discount > 0 ? (
                <div className="flex justify-between text-ok"><dt>Discount</dt><dd className="font-semibold">−{money(discount)}</dd></div>
              ) : null}
              {tax > 0 ? (
                <div className="flex justify-between"><dt className="text-ink/70">Tax</dt><dd className="font-semibold">{money(tax)}</dd></div>
              ) : null}
              <div className="flex justify-between border-t border-line pt-3 font-display text-2xl font-bold">
                <dt>Total</dt>
                <dd>{money(total)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-sm text-ink/60">Our server checks every price again before you pay.</p>
          </>
        )}
      </aside>
    </div>
  );
}

function Field({ id, label, optional, hint, children }: { id: string; label: string; optional?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label} {optional ? <span className="font-normal text-ink/55">(optional)</span> : null}
      </label>
      {children}
      {hint ? <p className="text-sm text-ink/55">{hint}</p> : null}
    </div>
  );
}

function Next({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      type={onClick ? "button" : "submit"}
      onClick={onClick}
      disabled={disabled}
      className="mt-2 h-14 bg-ink text-base font-bold text-white transition-[background-color,transform] hover:bg-brand active:scale-[.98] disabled:opacity-50 sm:justify-self-start sm:px-10"
    >
      {children}
    </button>
  );
}

function Choices({
  name,
  value,
  onChange,
  options,
}: {
  name: string;
  value: string;
  onChange: (id: string) => void;
  options: { id: string; label: string; detail: string; aside?: string; disabled?: boolean }[];
}) {
  return (
    <fieldset className="grid gap-3">
      <legend className="sr-only">{name === "rate" ? "Delivery speed" : "Payment method"}</legend>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <label
            key={o.id}
            className={`flex cursor-pointer items-center gap-4 border-2 p-4 transition-[border-color,background-color] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand ${
              o.disabled ? "cursor-not-allowed border-line opacity-55" : on ? "border-brand bg-brand-soft/50" : "border-line hover:border-ink/40"
            }`}
          >
            <input type="radio" name={name} value={o.id} checked={on} disabled={o.disabled} onChange={() => onChange(o.id)} className="sr-only" />
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${on ? "border-brand" : "border-line"}`} aria-hidden>
              <span className={`h-3 w-3 rounded-full bg-brand transition-transform duration-200 ${on ? "scale-100" : "scale-0"}`} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{o.label}</span>
              <span className="block text-sm text-ink/65">{o.detail}</span>
            </span>
            {o.aside ? <span className="font-bold">{o.aside}</span> : null}
          </label>
        );
      })}
    </fieldset>
  );
}

function Summary({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4 bg-surface p-4">
      <div className="min-w-0">
        <dt className="text-sm text-ink/60">{label}</dt>
        <dd className="font-semibold">{value}</dd>
      </div>
      <button type="button" onClick={onEdit} className="shrink-0 px-3 py-1.5 text-sm font-semibold underline underline-offset-4 hover:bg-panel">
        Change
      </button>
    </div>
  );
}
