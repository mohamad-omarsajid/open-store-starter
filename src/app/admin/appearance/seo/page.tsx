import type { Metadata } from "next";
import { AppearanceHeader } from "@/components/admin/appearance/page-frame";
import { SeoEditor } from "@/components/admin/appearance/other-editors";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "SEO & texts" };

export default function SeoPage() {
  return (
    <>
      <AppearanceHeader title="SEO & texts" lead="How the shop appears in Google and when shared, plus short texts used around the shop." />
      <SeoEditor />
    </>
  );
}
