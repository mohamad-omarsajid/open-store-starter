import type { Metadata } from "next";
import { AppearanceHeader } from "@/components/admin/appearance/page-frame";
import { AnnouncementEditor } from "@/components/admin/appearance/other-editors";

/** Admin pages are signed-in only: skip Next's instant-navigation check (see app/admin/layout.tsx). */
export const instant = false;

export const metadata: Metadata = { title: "Announcement bar" };

export default function AnnouncementPage() {
  return (
    <>
      <AppearanceHeader title="Announcement bar" lead="The thin bar of rotating messages above the header." />
      <AnnouncementEditor />
    </>
  );
}
