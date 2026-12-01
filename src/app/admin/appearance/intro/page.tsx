import type { Metadata } from "next";
import { AppearanceHeader } from "@/components/admin/appearance/page-frame";
import { IntroEditor } from "@/components/admin/appearance/intro-editor";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Opening animation" };

export default function IntroPage() {
  return (
    <>
      <AppearanceHeader title="Opening animation" lead="The short animation shoppers see when the shop opens: style, text or logo, colours and length." />
      <IntroEditor />
    </>
  );
}
