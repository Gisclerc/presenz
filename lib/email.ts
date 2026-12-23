export const SUPPORT_FROM_EMAIL =
  process.env.CONTACT_FROM_EMAIL || "Presenz Support <support@presenz.tech>";

export const SUPPORT_REPLY_TO = "support@presenz.tech";

export const ADMIN_NOTIFY_EMAIL =
  process.env.CONTACT_NOTIFY_EMAIL || "gmorisset@jdvlabs.tech";

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

/**
 * Escapes user-supplied strings for safe interpolation inside HTML email templates ONLY.
 * Never use for React JSX rendering.
 */
export function escapeHtmlForEmail(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMultilineHtml(str: string): string {
  return escapeHtmlForEmail(str).replace(/\r?\n/g, "<br />");
}

export interface SendResendEmailParams {
  from?: string;
  to: string | string[];
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}

export interface SendResendEmailResult {
  sent: boolean;
  id?: string;
  error?: string;
}

export async function sendResendEmail(
  params: SendResendEmailParams
): Promise<SendResendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, error: "RESEND_API_KEY is not configured" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const payload: Record<string, unknown> = {
      from: params.from || SUPPORT_FROM_EMAIL,
      to: Array.isArray(params.to) ? params.to : [params.to],
      subject: params.subject,
      text: params.text,
      html: params.html,
    };

    if (params.replyTo) {
      payload.reply_to = params.replyTo;
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => null)) as {
      id?: string;
      message?: string;
      error?: string;
    } | null;

    if (res.ok) {
      return { sent: true, id: data?.id };
    }

    const errorMessage =
      data?.message || data?.error || `HTTP ${res.status}`;
    return { sent: false, error: errorMessage };
  } catch (err) {
    const message =
      err instanceof Error && err.name === "AbortError"
        ? "Resend request timed out after 15s"
        : err instanceof Error
          ? err.message
          : "Unknown email delivery error";
    return { sent: false, error: message };
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendContactNotificationEmail(params: {
  messageId: string;
  name: string;
  email: string;
  subject: string;
  description: string;
}): Promise<SendResendEmailResult> {
  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "https://presenz.tech"
  ).replace(/\/+$/, "");
  const adminUrl = `${appUrl}/dashboard/admin`;

  const text = [
    "New Presenz Contact Message",
    "===========================",
    `Message ID: ${params.messageId}`,
    `Name: ${params.name}`,
    `Email: ${params.email}`,
    `Subject: ${params.subject}`,
    "",
    "Message:",
    params.description,
    "",
    `Reply from Admin Console: ${adminUrl}`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#0A0A0A;color:#F5F5F0;font-family:Inter,Arial,sans-serif;">
    <div style="max-width:600px;margin:0 auto;background-color:#121827;border:1px solid rgba(200,200,200,0.16);border-radius:16px;overflow:hidden;">
      <div style="padding:20px 24px;border-bottom:1px solid rgba(26,110,255,0.35);background:linear-gradient(135deg,#0D3B99 0%,#121827 100%);">
        <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#93C5FD;">Presenz Contact Inbox</p>
        <h1 style="margin:0;font-size:20px;font-weight:800;color:#F5F5F0;">New Contact Submission</h1>
      </div>
      <div style="padding:24px;">
        <table role="presentation" style="width:100%;border-collapse:collapse;margin-bottom:20px;">
          <tr>
            <td style="padding:6px 0;color:#C8C8C8;font-size:13px;width:96px;vertical-align:top;">Name</td>
            <td style="padding:6px 0;color:#F5F5F0;font-size:14px;font-weight:600;">${escapeHtmlForEmail(params.name)}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#C8C8C8;font-size:13px;vertical-align:top;">Email</td>
            <td style="padding:6px 0;color:#60A5FA;font-size:14px;">${escapeHtmlForEmail(params.email)}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#C8C8C8;font-size:13px;vertical-align:top;">Subject</td>
            <td style="padding:6px 0;color:#F5F5F0;font-size:14px;font-weight:600;">${escapeHtmlForEmail(params.subject)}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#C8C8C8;font-size:13px;vertical-align:top;">Message ID</td>
            <td style="padding:6px 0;color:#9CA3AF;font-size:12px;font-family:monospace;">${escapeHtmlForEmail(params.messageId)}</td>
          </tr>
        </table>
        <div style="padding:16px;background-color:#0A0A0A;border:1px solid rgba(200,200,200,0.12);border-radius:12px;margin-bottom:24px;">
          <p style="margin:0 0 8px 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#C8C8C8;">Description</p>
          <p style="margin:0;font-size:14px;line-height:1.6;color:#F5F5F0;">${formatMultilineHtml(params.description)}</p>
        </div>
        <a href="${escapeHtmlForEmail(adminUrl)}" style="display:inline-block;padding:12px 20px;background-color:#1A6EFF;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:700;border-radius:9999px;">Open Admin Messages Console</a>
      </div>
    </div>
  </body>
</html>`;

  return sendResendEmail({
    from: SUPPORT_FROM_EMAIL,
    to: ADMIN_NOTIFY_EMAIL,
    replyTo: params.email,
    subject: `[Presenz Contact] ${params.subject}`,
    text,
    html,
  });
}

export async function sendSupportReplyEmail(params: {
  toEmail: string;
  toName: string;
  originalSubject: string;
  originalDescription: string;
  replyBody: string;
}): Promise<SendResendEmailResult> {
  const replySubject = params.originalSubject.toLowerCase().startsWith("re:")
    ? params.originalSubject
    : `Re: ${params.originalSubject}`;

  const text = [
    `Hi ${params.toName},`,
    "",
    params.replyBody,
    "",
    "— Presenz Support",
    "support@presenz.tech",
    "",
    "--- Original Message ---",
    `Subject: ${params.originalSubject}`,
    params.originalDescription,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#0A0A0A;color:#F5F5F0;font-family:Inter,Arial,sans-serif;">
    <div style="max-width:600px;margin:0 auto;background-color:#121827;border:1px solid rgba(200,200,200,0.16);border-radius:16px;overflow:hidden;">
      <div style="padding:20px 24px;border-bottom:1px solid rgba(26,110,255,0.35);background:linear-gradient(135deg,#0D3B99 0%,#121827 100%);">
        <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#93C5FD;">Presenz Support</p>
        <h1 style="margin:0;font-size:18px;font-weight:800;color:#F5F5F0;">${escapeHtmlForEmail(replySubject)}</h1>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 16px 0;font-size:14px;color:#C8C8C8;">Hi ${escapeHtmlForEmail(params.toName)},</p>
        <div style="margin:0 0 24px 0;font-size:15px;line-height:1.65;color:#F5F5F0;">
          ${formatMultilineHtml(params.replyBody)}
        </div>
        <p style="margin:0 0 24px 0;font-size:13px;color:#C8C8C8;">
          — <strong style="color:#F5F5F0;">Presenz Support</strong><br />
          <span style="color:#60A5FA;">support@presenz.tech</span>
        </p>
        <div style="padding:14px 16px;background-color:#0A0A0A;border-left:3px solid #1A6EFF;border-radius:8px;">
          <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#9CA3AF;">Your Original Inquiry</p>
          <p style="margin:0 0 6px 0;font-size:13px;font-weight:600;color:#E5E7EB;">${escapeHtmlForEmail(params.originalSubject)}</p>
          <p style="margin:0;font-size:13px;line-height:1.55;color:#C8C8C8;">${formatMultilineHtml(params.originalDescription)}</p>
        </div>
      </div>
    </div>
  </body>
</html>`;

  return sendResendEmail({
    from: SUPPORT_FROM_EMAIL,
    to: params.toEmail,
    replyTo: SUPPORT_REPLY_TO,
    subject: replySubject,
    text,
    html,
  });
}

export async function sendPasswordResetEmail(params: {
  toEmail: string;
  toName?: string | null;
  resetUrl: string;
}): Promise<SendResendEmailResult> {
  const greetingName =
    params.toName?.trim() || params.toEmail.split("@")[0] || "there";

  const text = [
    `Hi ${greetingName},`,
    "",
    "We received a request to reset the password for your Presenz account.",
    "",
    "Reset your password using the link below (expires in 1 hour):",
    params.resetUrl,
    "",
    "If you did not request a password reset, you can safely ignore this email — your password will remain unchanged.",
    "",
    "— Presenz Support",
    "support@presenz.tech",
  ].join("\n");

  const safeUrl = escapeHtmlForEmail(params.resetUrl);

  const html = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#0A0A0A;color:#F5F5F0;font-family:Inter,Arial,sans-serif;">
    <div style="max-width:600px;margin:0 auto;background-color:#121827;border:1px solid rgba(200,200,200,0.16);border-radius:16px;overflow:hidden;">
      <div style="padding:20px 24px;border-bottom:1px solid rgba(26,110,255,0.35);background:linear-gradient(135deg,#0D3B99 0%,#121827 100%);">
        <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#93C5FD;">Presenz Account Security</p>
        <h1 style="margin:0;font-size:20px;font-weight:800;color:#F5F5F0;">Reset Your Password</h1>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 16px 0;font-size:14px;color:#C8C8C8;">Hi ${escapeHtmlForEmail(greetingName)},</p>
        <p style="margin:0 0 20px 0;font-size:15px;line-height:1.65;color:#F5F5F0;">
          We received a request to reset the password for your Presenz account. Click the button below to choose a new password.
        </p>
        <div style="margin:0 0 24px 0;">
          <a href="${safeUrl}" style="display:inline-block;padding:13px 24px;background-color:#1A6EFF;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:700;border-radius:9999px;">Reset Password</a>
        </div>
        <p style="margin:0 0 12px 0;font-size:13px;line-height:1.6;color:#C8C8C8;">
          This link expires in <strong style="color:#F5F5F0;">1 hour</strong>. If the button above doesn&apos;t work, copy and paste this URL into your browser:
        </p>
        <div style="padding:12px 14px;background-color:#0A0A0A;border:1px solid rgba(200,200,200,0.12);border-radius:10px;margin-bottom:20px;word-break:break-all;">
          <a href="${safeUrl}" style="font-size:12px;color:#60A5FA;text-decoration:none;font-family:monospace;">${safeUrl}</a>
        </div>
        <p style="margin:0 0 20px 0;font-size:13px;line-height:1.6;color:#9CA3AF;">
          If you didn&apos;t request a password reset, you can safely ignore this email. Your password will stay unchanged.
        </p>
        <p style="margin:0;font-size:13px;color:#C8C8C8;">
          — <strong style="color:#F5F5F0;">Presenz Support</strong><br />
          <span style="color:#60A5FA;">support@presenz.tech</span>
        </p>
      </div>
    </div>
  </body>
</html>`;

  return sendResendEmail({
    from: SUPPORT_FROM_EMAIL,
    to: params.toEmail,
    replyTo: SUPPORT_REPLY_TO,
    subject: "Reset your Presenz password",
    text,
    html,
  });
}
