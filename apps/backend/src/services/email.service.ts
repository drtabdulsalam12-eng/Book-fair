
import { env } from "../config/env.js";

export async function sendVerificationEmail(
  email: string,
  token: string
): Promise<void> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new Error(
      "Email service is not configured. Set RESEND_API_KEY and EMAIL_FROM."
    );
  }

  const verificationUrl = new URL("/verify-email", env.APP_URL);
  verificationUrl.searchParams.set("token", token);

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email],
      subject: "تأكيد البريد الإلكتروني | BOOKVERSE",
      html: `
        <!doctype html>
        <html lang="ar" dir="rtl">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
        </head>
        <body style="margin:0;background:#f7f5f0;font-family:Arial,sans-serif;color:#292720">
          <main style="max-width:560px;margin:40px auto;padding:34px 28px;background:#fff;border:1px solid #e8e2d9;border-radius:10px">
            <div style="font-size:23px;font-weight:700;letter-spacing:1px;color:#765a43">BOOKVERSE</div>
            <div style="height:1px;background:#e8e2d9;margin:24px 0"></div>
            <h2 style="font-size:22px;font-weight:600">أهلًا بك في BOOKVERSE</h2>
            <p style="font-size:15px;line-height:2;color:#625d54">
              لتفعيل حسابك، أكّدي بريدك الإلكتروني من خلال الزر التالي.
            </p>
            <a href="${verificationUrl.toString()}" style="display:inline-block;margin:18px 0;padding:14px 24px;background:#765a43;color:#fff;text-decoration:none;border-radius:5px">
              تأكيد البريد الإلكتروني
            </a>
            <p style="font-size:13px;line-height:1.8;color:#8a847a">
              الرابط صالح لمدة دقيقتين فقط ويُستخدم مرة واحدة.
            </p>
            <p style="font-size:12px;line-height:1.8;color:#999">
              إذا لم تطلب إنشاء الحساب، يمكنك تجاهل هذه الرسالة.
            </p>
            <div style="height:1px;background:#e8e2d9;margin:24px 0"></div>
            <p style="font-size:11px;color:#999">BOOKVERSE — Read beyond the pages.</p>
          </main>
        </body>
        </html>
      `,
    }),
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    console.error("Resend API error:", response.status, details);
    throw new Error("Failed to send verification email.");
  }
}

export async function sendPasswordCodeEmail(
  email: string,
  code: string
): Promise<void> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new Error("Email service is not configured.");
  }

  if (!/^\d{6}$/.test(code)) {
    throw new Error("Invalid password verification code.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email],
      subject: "كود تأكيد تغيير كلمة المرور | BOOKVERSE",
      html: `
        <!doctype html>
        <html lang="ar" dir="rtl">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
        </head>
        <body style="margin:0;background:#f7f5f0;font-family:Arial,sans-serif;color:#292720;padding:30px">
          <main style="max-width:500px;margin:40px auto;background:white;padding:30px;border:1px solid #e8e2d9;border-radius:10px">
            <div style="font-size:23px;font-weight:700;color:#765a43">BOOKVERSE</div>
            <div style="height:1px;background:#e8e2d9;margin:24px 0"></div>
            <h2>تأكيد تغيير كلمة المرور</h2>
            <p style="font-size:15px;line-height:2;color:#625d54">
              استخدمي الكود التالي لإكمال عملية تغيير كلمة المرور:
            </p>
            <div style="font-size:32px;font-weight:bold;letter-spacing:8px;padding:20px;background:#f7f5f0;text-align:center;border-radius:8px">
              ${code}
            </div>
            <p style="font-size:13px;line-height:1.8;color:#8a847a">
              الكود صالح لمدة 10 دقائق ويُستخدم مرة واحدة فقط.
            </p>
            <p style="font-size:12px;color:#999">
              إذا لم تطلبي تغيير كلمة المرور، تجاهلي هذه الرسالة.
            </p>
            <div style="height:1px;background:#e8e2d9;margin:24px 0"></div>
            <p style="font-size:11px;color:#999">BOOKVERSE — Read beyond the pages.</p>
          </main>
        </body>
        </html>
      `,
    }),
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    console.error("Resend password email error:", response.status, details);
    throw new Error("Failed to send password verification code.");
  }
}
