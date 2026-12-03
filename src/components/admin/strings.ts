/**
 * Admin panel copy, kept in one place (storefront copy lives in
 * src/config/strings.ts; this file is the admin's equivalent).
 */
export const a = {
  title: "Admin",
  viewStore: "View store",
  menu: "Menu",
  closeMenu: "Close menu",
  navLabel: "Admin sections",
  previewBanner: "Preview — database not connected. Showing sample data; nothing you change is saved.",
  previewSave: "Saving needs the database — not connected in this preview.",
  stepUp: {
    title: "Confirm it's you",
    body: "This change needs a fresh code from your authenticator app.",
    label: "6-digit code",
    invalid: "Enter the 6 digits shown in your authenticator app (or a backup code).",
  },
  sampleAsOf: (when: string) => `Sample data as of ${when}`,
} as const;

export type NavItem = { href: string; label: string; icon: IconName; children?: { href: string; label: string; exact?: boolean }[] };

/** Sidebar, grouped the way a store owner thinks about the work. */
export const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [
      { href: "/admin", label: "Dashboard", icon: "home" },
      { href: "/admin/reports", label: "Reports", icon: "chart" },
    ],
  },
  {
    label: "Sales",
    items: [
      { href: "/admin/orders", label: "Orders", icon: "box" },
      { href: "/admin/customers", label: "Customers", icon: "people" },
    ],
  },
  {
    label: "Catalog",
    items: [
      { href: "/admin/products", label: "Products", icon: "tag" },
      { href: "/admin/inventory", label: "Inventory", icon: "stack" },
      { href: "/admin/categories", label: "Categories", icon: "grid" },
      { href: "/admin/departments", label: "Departments", icon: "layers" },
      { href: "/admin/ranges", label: "Ranges", icon: "tag" },
    ],
  },
  {
    label: "Marketing",
    items: [
      { href: "/admin/coupons", label: "Coupons", icon: "ticket" },
      { href: "/admin/reviews", label: "Reviews", icon: "star" },
    ],
  },
  {
    label: "Online store",
    items: [
      {
        href: "/admin/appearance",
        label: "Appearance",
        icon: "palette",
        children: [
          { href: "/admin/appearance/brand", label: "Brand" },
          { href: "/admin/appearance/theme", label: "Theme" },
          { href: "/admin/appearance/home", label: "Edit sections" },
          { href: "/admin/appearance/intro", label: "Opening animation" },
          { href: "/admin/appearance/announcement", label: "Announcement bar" },
          { href: "/admin/appearance/navigation", label: "Navigation & footer" },
          { href: "/admin/appearance/seo", label: "SEO & texts" },
        ],
      },
      { href: "/admin/shipping", label: "Shipping", icon: "truck" },
      { href: "/admin/tax", label: "Tax", icon: "percent" },
      { href: "/admin/pages", label: "Pages", icon: "grid" },
      { href: "/admin/payments", label: "Payments", icon: "card" },
    ],
  },
  {
    label: "Settings",
    items: [
      {
        href: "/admin/settings",
        label: "Settings",
        icon: "gear",
        children: [
          { href: "/admin/settings", label: "General", exact: true },
          { href: "/admin/settings/security", label: "Password & security" },
          { href: "/admin/settings/emails", label: "Email templates" },
          { href: "/admin/settings/maintenance", label: "Maintenance" },
          { href: "/admin/settings/database", label: "Database" },
          { href: "/admin/settings/activity", label: "Activity log" },
        ],
      },
    ],
  },
];

export type IconName =
  | "home"
  | "box"
  | "tag"
  | "people"
  | "stack"
  | "ticket"
  | "star"
  | "truck"
  | "percent"
  | "chart"
  | "gear"
  | "grid"
  | "layers"
  | "palette"
  | "card";
