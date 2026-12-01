import type { Metadata } from "next";
import Link from "next/link";
import { loadSite } from "@/components/site-data";
import { ConsentSwitch } from "@/components/cookie-consent";

export const metadata: Metadata = { title: "Privacy policy" };

/**
 * Plain-language privacy policy covering what this starter actually stores.
 * Store owners should review it with their own adviser before going live.
 */
export default async function PrivacyPage() {
  const site = await loadSite();
  const name = site.brand.name;
  const h2 = "mt-10 text-[13px] font-semibold uppercase tracking-[0.12em]";
  return (
    <article className="mx-auto max-w-[720px] px-4 pb-10 pt-10 text-[15px] leading-relaxed text-ink/80 sm:px-6">
      <h1 className="font-display text-[clamp(1.8rem,4vw,2.6rem)] font-semibold tracking-[-0.02em] text-ink">Privacy policy</h1>
      <p className="mt-4">This explains what {name} stores about you, why, and how to have it removed.</p>

      <h2 className={h2}>What we store</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        <li><strong>Your account:</strong> name, email, a securely hashed password (or your Google sign-in), and saved addresses.</li>
        <li><strong>Your orders:</strong> what you bought, delivery address, phone number for the courier, and payment status. Card and PayPal details are handled by the payment provider; we never see or store them.</li>
        <li><strong>Reviews:</strong> the text and any photos you choose to post, with your first name.</li>
        <li><strong>On this device only:</strong> your bag, wishlist and currency choice are kept in your browser until you sign in.</li>
      </ul>

      <h2 className={h2}>Cookies</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        <li><strong>Sign-in cookie</strong> (necessary): keeps you signed in. Removed when you sign out.</li>
        <li><strong>store_cid</strong> (optional, only if you allow it): a random id with no personal data, used to count abandoned bags so we can improve checkout. Kept for 60 days.</li>
        <li>If you allow it, we also count daily visits anonymously from a one-way hash; it can&apos;t be traced back to you.</li>
      </ul>
      <p className="mt-3">We don&apos;t use advertising or third-party tracking cookies.</p>
      <ConsentSwitch />

      <h2 className={h2}>Why we use it</h2>
      <p className="mt-3">To deliver your orders, send order updates by email, handle returns and refunds, keep the shop secure, and meet tax and accounting rules.</p>

      <h2 className={h2}>How long we keep it</h2>
      <p className="mt-3">Order records are kept for as long as tax law requires. Everything else is deleted when you delete your account.</p>

      <h2 className={h2}>Your choices</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        <li>See and update your details and addresses in <Link href="/account" className="underline underline-offset-4">your account</Link>.</li>
        <li>Delete your account from your account page: your personal data is removed; order totals stay for our accounts, without your name.</li>
        <li>Questions or requests: email <a href={`mailto:${site.footer.columns.flatMap((c) => c.links).find((l) => l.href.startsWith("mailto:"))?.href.slice(7) ?? "help@example.com"}`} className="underline underline-offset-4">us</a>.</li>
      </ul>
    </article>
  );
}
