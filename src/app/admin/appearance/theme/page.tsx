import type { Metadata } from "next";
import { AppearanceHeader } from "@/components/admin/appearance/page-frame";
import { ThemeEditor } from "@/components/admin/appearance/theme-editor";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Theme" };

export default function ThemePage() {
  return (
    <>
      <AppearanceHeader title="Theme" lead="Colours, fonts and corner style. The preview shows the shop with your draft." />
      <ThemeEditor />
    </>
  );
}
