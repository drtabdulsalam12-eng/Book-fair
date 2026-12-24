
import { Resend } from "resend";

const apiKey = process.env.RESEND_API_KEY;
const sender = process.env.EMAIL_FROM;
const appUrl = process.env.APP_URL || "http://localhost:5173";

const resend = apiKey ? new Resend(apiKey) : null;

export async function sendVerificationEmail(
  email: string,
  token: string
) {
  if (!resend || !sender) {
    throw new Error("Email service is not configured.");
  }

  const verificationUrl =
    `${appUrl}/verify-email?token=${encodeURIComponent(token)}`;

  const { error } = await resend.emails.send({
    from: sender,
    to: email,
    subject: "Verify your BOOKVERSE email",
    html: `
      <div dir="rtl" style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#292720">
        <h1 style="color:#765a43">BOOKVERSE</h1>
        <h2>تأكيد البريد الإلكتروني</h2>
        <p>شكرًا لانضمامك إلى BOOKVERSE.</p>
        <p>اضغطي على الرابط التالي لتأكيد بريدك الإلكتروني:</p>
        <a href="${verificationUrl}"
          style="display:inline-block;background:#765a43;color:white;padding:13px 22px;text-decoration:none;border-radius:6px">
          تأكيد البريد الإلكتروني
        </a>
        <p>إذا لم تنشئي هذا الحساب، يمكنك تجاهل الرسالة.</p>
      </div>
    `,
  });

  if (error) {
    throw new Error("Failed to send verification email.");
  }
}
