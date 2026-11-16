import "server-only";

import nodemailer, { type Transporter } from "nodemailer";
import { render } from "react-email";

import { getEmailEnv } from "@/lib/env";

type SendEmailInput = {
  to: string;
  subject: string;
  react: React.ReactElement;
  replyTo?: string;
  /** Copy (e.g. the student's own address on their session emails). Ignored when empty or equal to `to`. */
  cc?: string | null;
};

let transporter: Transporter | null = null;

function getTransporter(user: string, pass: string): Transporter {
  transporter ??= nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });
  return transporter;
}

/**
 * Single entry point for every transactional email (swap the transport here to move to Resend).
 * Never throws: email delivery must not undo or block the action that triggered it.
 */
export async function sendEmail({ to, subject, react, replyTo, cc }: SendEmailInput): Promise<boolean> {
  const env = getEmailEnv();
  if (!env) {
    console.warn("[email] GMAIL_USER / GMAIL_APP_PASSWORD missing: email not sent.", { subject });
    return false;
  }

  try {
    const [html, text] = await Promise.all([render(react), render(react, { plainText: true })]);
    await getTransporter(env.gmailUser, env.gmailAppPassword).sendMail({
      from: { name: "Laurent Tutorat", address: env.gmailUser },
      to,
      cc: cc && cc.toLowerCase() !== to.toLowerCase() ? cc : undefined,
      replyTo,
      subject,
      html,
      text,
    });
    return true;
  } catch (error) {
    console.error("[email] Sending failed.", { subject, error });
    return false;
  }
}

/** Where admin notices (new bookings, …) are delivered. Null when email is not configured. */
export function adminNotificationAddress(): string | null {
  return getEmailEnv()?.adminNotificationEmail ?? null;
}
