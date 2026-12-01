import type { Metadata } from "next";
import { AppearanceHeader } from "@/components/admin/appearance/page-frame";
import { NavigationEditor } from "@/components/admin/appearance/other-editors";

export const metadata: Metadata = { title: "Navigation & footer" };

export default function NavigationPage() {
  return (
    <>
      <AppearanceHeader title="Navigation & footer" lead="Header links, menu links and everything in the footer." />
      <NavigationEditor />
    </>
  );
}
