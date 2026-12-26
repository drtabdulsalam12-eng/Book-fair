import { env } from "./env.js";
import type { Llm } from "./core/http.js";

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

async function ask(system: string, content: unknown): Promise<string> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({ model: env.AI_MODEL, max_tokens: 600, system, messages: [{ role: "user", content }] }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Model request failed with status ${response.status}`);
  const data = (await response.json()) as { content: { type: string; text?: string }[] };
  return data.content.map((part) => part.text ?? "").join("");
}

export const llm: Llm | null = env.ANTHROPIC_API_KEY
  ? {
      text: (system, prompt) => ask(system, prompt),
      readImage: (system, data, media_type) =>
        ask(system, [{ type: "image", source: { type: "base64", media_type, data } }]),
    }
  : null;
