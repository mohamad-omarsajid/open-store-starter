import type { Metadata } from "next";
import { AppearanceHeader } from "@/components/admin/appearance/page-frame";
import { HomeEditor } from "@/components/admin/appearance/home-editor";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Home page sections" };

export default function HomePageEditor() {
  return (
    <>
      <AppearanceHeader title="Home page sections" lead="Every section of the home page, top to bottom. Open one with Edit to change its title, photos and texts." />
      <HomeEditor />
    </>
  );
}
