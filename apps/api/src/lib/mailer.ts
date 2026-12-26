import { STORE_NAME, formatMoney } from "@repo/shared";
import { env } from "../env.js";
import { inBackground } from "./background.js";
import { logger } from "./logger.js";

interface Mail {
  to: string;
  subject: string;
  text: string;
}
/** Filled only while tests run. */
export const testOutbox: Mail[] = [];

async function deliver(mail: Mail) {
  if (env.isTest) return void testOutbox.push(mail);
  if (env.EMAIL_PROVIDER === "console") {
    logger.info({ to: mail.to, subject: mail.subject }, `email (not sent, EMAIL_PROVIDER=console):\n${mail.text}`);
    return;
  }
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: STORE_NAME, email: env.EMAIL_FROM },
      to: [{ email: mail.to }],
      subject: mail.subject,
      textContent: mail.text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Brevo answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
/** Runs in the background so response time never hints at whether an account exists. */
function send(mail: Mail) {
  inBackground(deliver(mail).catch((err: unknown) => logger.error({ err, subject: mail.subject }, "email failed")));
}

// Tokens sit after "#", which browsers never send to servers, so they stay out of access logs.
export const mailer = {
  verifyEmail: (to: string, token: string) =>
    send({
      to,
      subject: `Confirm your email for ${STORE_NAME}`,
      text: `Confirm your email address to finish setting up your account:\n\n${env.WEB_URL}/verify-email#token=${token}\n\nThe link works for 24 hours. If you didn't sign up, ignore this email.`,
    }),
  accountExists: (to: string) =>
    send({
      to,
      subject: `You already have a ${STORE_NAME} account`,
      text: `Someone tried to create an account with this email address, but you already have one.\n\nSign in: ${env.WEB_URL}/login\nForgot your password? ${env.WEB_URL}/forgot-password\n\nIf this wasn't you, nothing has changed and you can ignore this email.`,
    }),
  resetPassword: (to: string, token: string) =>
    send({
      to,
      subject: `Reset your ${STORE_NAME} password`,
      text: `Choose a new password:\n\n${env.WEB_URL}/reset-password#token=${token}\n\nThe link works for 30 minutes. If you didn't ask for this, ignore this email.`,
    }),
  passwordChanged: (to: string) =>
    send({
      to,
      subject: `Your ${STORE_NAME} password was changed`,
      text: `Your password was just changed. If this wasn't you, reset it now: ${env.WEB_URL}/forgot-password`,
    }),
  orderPlaced: (to: string, order: { id: string; number: string; total: number }) =>
    send({
      to,
      subject: `Order ${order.number} received`,
      text: `We've received order ${order.number}. The total is ${formatMoney(order.total)}, payable in cash on delivery.\n\nFollow it here: ${env.WEB_URL}/orders/${order.id}`,
    }),
  orderStatus: (to: string, order: { id: string; number: string }, status: string) =>
    send({
      to,
      subject: `Order ${order.number} is ${status.toLowerCase()}`,
      text: `Order ${order.number} is now ${status.toLowerCase()}.\n\n${env.WEB_URL}/orders/${order.id}`,
    }),
};
