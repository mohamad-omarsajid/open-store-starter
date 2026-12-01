import type { Metadata } from "next";
import { AppearanceHeader } from "@/components/admin/appearance/page-frame";
import { IntroEditor } from "@/components/admin/appearance/intro-editor";

export const metadata: Metadata = { title: "Opening animation" };

export default function IntroPage() {
  return (
    <>
      <AppearanceHeader title="Opening animation" lead="The short animation shoppers see when the shop opens: style, text or logo, colours and length." />
      <IntroEditor />
    </>
  );
}
