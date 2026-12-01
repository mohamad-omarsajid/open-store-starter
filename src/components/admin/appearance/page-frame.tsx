import Link from "next/link";
import { Icon, PageHeader, btn } from "../ui";

/** Header for every Appearance page: breadcrumbs, a short lead, and "View store". */
export function AppearanceHeader({ title, lead }: { title: string; lead: string }) {
  return (
    <PageHeader
      title={title}
      lead={`${lead} Changes stay in a draft until you press Save at the bottom.`}
      crumbs={[{ label: "Online store" }, { label: "Appearance", href: "/admin/appearance" }]}
    >
      <Link href="/" target="_blank" rel="noopener" className={btn.secondary}>
        <Icon name="external" className="h-5 w-5" />
        View store
      </Link>
    </PageHeader>
  );
}
