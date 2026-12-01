import "server-only";
import { Resend } from "resend";

/**
 * Sends email through Resend. Without RESEND_API_KEY (local development) the
 * message is printed to the server log instead, so flows still work.
 */
let client: Resend | null = null;

export type Email = { to: string; subject: string; html: string; text: string; replyTo?: string };

export async function sendEmail(msg: Email): Promise<{ ok: boolean; id?: string; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[email:dev] to=${msg.to} subject="${msg.subject}"\n${msg.text}`);
    } else {
      console.warn("[email] RESEND_API_KEY / EMAIL_FROM not set; email not sent:", msg.subject);
    }
    return { ok: false, error: "not_configured" };
  }
  client ??= new Resend(key);
  try {
    const { data, error } = await client.emails.send({
      from,
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      replyTo: msg.replyTo,
    });
    if (error) {
      console.error("[email] Resend error:", error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true, id: data?.id };
  } catch (err) {
    console.error("[email] send failed:", err);
    return { ok: false, error: "send_failed" };
  }
}
