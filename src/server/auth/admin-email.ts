/** The one Google account allowed into /admin (server config, never sent to the browser). */
export function adminEmail(): string | null {
  const e = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return e ? e : null;
}

export function isAdminEmail(email: string | null | undefined) {
  const admin = adminEmail();
  return Boolean(admin && email && email.trim().toLowerCase() === admin);
}
