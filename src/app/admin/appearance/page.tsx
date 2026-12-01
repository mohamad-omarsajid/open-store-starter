import Link from "next/link";
import type { Metadata } from "next";
import { AppearanceHeader } from "@/components/admin/appearance/page-frame";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Appearance" };

const parts = [
  ["brand", "Brand", "Store name, tagline, logo, favicon"],
  ["theme", "Theme", "Colours, fonts, corners, with a live preview"],
  ["home", "Home page sections", "Edit every section: titles, hero slides, banners, and the category and department tiles"],
  ["intro", "Opening animation", "The short animation when the shop opens: style, text or logo, colours, length"],
  ["announcement", "Announcement bar", "Rotating messages above the header"],
  ["navigation", "Navigation & footer", "Header and menu links, footer columns, social links"],
  ["seo", "SEO & texts", "Google title and description, share image, short texts"],
] as const;

export default function AppearanceIndex() {
  return (
    <>
      <AppearanceHeader title="Appearance" lead="Everything about how the shop looks and reads." />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {parts.map(([href, title, body]) => (
          <li key={href}>
            <Link href={`/admin/appearance/${href}`} className="block h-full rounded-[24px] bg-white p-5 hover:ring-2 hover:ring-ink">
              <p className="font-display text-xl font-bold tracking-[-0.02em]">{title}</p>
              <p className="mt-1 text-ink/70">{body}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
