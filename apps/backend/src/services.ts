import { env } from "./env.js";

export async function sendEmail(to: string, subject: string, body: string): Promise<boolean> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    // Development only: show the message in the terminal. Production refuses to pretend it was sent.
    if (env.NODE_ENV === "production") return false;
    console.info(`[email to ${to}] ${subject}\n${body}`);
    return true;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text: body }),
  });
  if (!response.ok) console.error("Resend error", response.status, await response.text().catch(() => ""));
  return response.ok;
}
