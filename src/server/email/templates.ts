/**
 * Plain, accessible email templates. Store owners edit the subject line and
 * per-status intro text in /admin (settings key "emailTemplates").
 */
import type { Settings } from "../settings";

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => vars[k] ?? "");
}

export function formatMoney(minor: number, currency: string, locale = "en-GB") {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 100);
}

function layout(store: string, title: string, bodyHtml: string, footer: string) {
  return `<!doctype html><html><body style="margin:0;background:#f6f6f4;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:12px;padding:28px">
<tr><td><p style="margin:0 0 8px;font-weight:700;font-size:18px">${esc(store)}</p>
<h1 style="font-size:22px;margin:0 0 16px">${esc(title)}</h1>${bodyHtml}
${footer ? `<p style="margin-top:28px;color:#666;font-size:13px">${esc(footer)}</p>` : ""}
</td></tr></table></td></tr></table></body></html>`;
}

const defaultIntro: Record<string, string> = {
  placed: "Thanks for your order. We'll let you know when it's confirmed.",
  confirmed: "Your order is confirmed and we're getting it ready.",
  packed: "Your order is packed and waiting for the courier.",
  shipped: "Your order is on its way.",
  delivered: "Your order has been delivered. We hope you love it.",
  cancelled: "Your order has been cancelled. If you paid, the money will come back to you.",
  refunded: "We've refunded your order.",
};

export type OrderEmailData = {
  storeName: string;
  number: string;
  customerName: string;
  status: string;
  statusLabel: string;
  note?: string | null;
  courier?: string | null;
  trackingNumber?: string | null;
  items: { name: string; variantLabel: string; qty: number; lineTotal: number }[];
  total: number;
  currency: string;
  trackUrl: string;
};

export function orderStatusEmail(d: OrderEmailData, tpl: Settings<"emailTemplates">) {
  const vars = { number: d.number, name: d.customerName, store: d.storeName, status: d.statusLabel };
  const subject = fill(tpl.statusSubject, vars);
  const intro = fill(tpl.statusIntro[d.status] ?? defaultIntro[d.status] ?? `Your order is now ${d.statusLabel}.`, vars);
  const tracking = d.courier || d.trackingNumber ? `${d.courier ?? "Courier"}${d.trackingNumber ? ` · tracking number ${d.trackingNumber}` : ""}` : "";
  const rows = d.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0">${esc(i.name)} <span style="color:#666">(${esc(i.variantLabel)}) × ${i.qty}</span></td><td align="right">${esc(formatMoney(i.lineTotal, d.currency))}</td></tr>`,
    )
    .join("");
  const html = layout(
    d.storeName,
    `Order ${d.number}: ${d.statusLabel}`,
    `<p>Hi ${esc(d.customerName)},</p><p>${esc(intro)}</p>
${d.note ? `<p>${esc(d.note)}</p>` : ""}
${tracking ? `<p><strong>${esc(tracking)}</strong></p>` : ""}
<table role="presentation" width="100%" style="border-top:1px solid #eee;margin-top:12px">${rows}
<tr><td style="padding-top:8px;font-weight:700">Total</td><td align="right" style="padding-top:8px;font-weight:700">${esc(formatMoney(d.total, d.currency))}</td></tr></table>
<p style="margin-top:20px"><a href="${esc(d.trackUrl)}" style="background:#111;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Track your order</a></p>`,
    tpl.footer,
  );
  const text = [
    `Hi ${d.customerName},`,
    intro,
    d.note ?? "",
    tracking,
    ...d.items.map((i) => `- ${i.name} (${i.variantLabel}) x ${i.qty}: ${formatMoney(i.lineTotal, d.currency)}`),
    `Total: ${formatMoney(d.total, d.currency)}`,
    `Track your order: ${d.trackUrl}`,
    tpl.footer,
  ]
    .filter(Boolean)
    .join("\n");
  return { subject, html, text };
}

export function linkEmail(storeName: string, title: string, intro: string, url: string, action: string) {
  const html = layout(
    storeName,
    title,
    `<p>${esc(intro)}</p><p><a href="${esc(url)}" style="background:#111;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">${esc(action)}</a></p>
<p style="color:#666;font-size:13px">If you didn't ask for this, you can ignore this email.</p>`,
    "",
  );
  return { subject: `${storeName}: ${title}`, html, text: `${intro}\n\n${action}: ${url}\n\nIf you didn't ask for this, ignore this email.` };
}
