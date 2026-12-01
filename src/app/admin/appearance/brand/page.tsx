import type { Metadata } from "next";
import { AppearanceHeader } from "@/components/admin/appearance/page-frame";
import { BrandEditor } from "@/components/admin/appearance/brand-editor";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Brand" };

export default function BrandPage() {
  return (
    <>
      <AppearanceHeader title="Brand" lead="Store name, tagline, logo and the browser tab icon." />
      <BrandEditor />
    </>
  );
}
