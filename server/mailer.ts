import nodemailer from 'nodemailer';
import {
  buildCustomizationConfirmationEmail,
  buildEventBookingConfirmationEmail,
  buildLoginSuccessEmail,
  buildTicketConfirmationEmail,
  type CustomizationEmailInput,
  type EventBookingEmailInput,
  type LoginNotificationEmailInput,
  type RenderedEmailTemplate,
  type TicketConfirmationEmailInput,
} from '../src/utils/emailTemplates.ts';

export type EmailNotificationKind =
  | 'ticket_confirmation'
  | 'booking_confirmation'
  | 'customization_confirmation'
  | 'login_notification'
  | 'test_notification';

export type EmailProviderKind = 'resend' | 'brevo' | 'smtp' | 'custom' | 'unconfigured';

export interface EmailDispatchResult {
  sent: boolean;
  provider: EmailProviderKind;
  recipient: string;
  subject: string;
  kind: EmailNotificationKind;
  messageId?: string;
  error?: string;
  sentAt: string;
}

export interface EmailTransportAdapter {
  provider: EmailProviderKind;
  send(message: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<{ messageId?: string }>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidRecipientEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function createEnvEmailTransport(
  env: Record<string, string | undefined> = process.env
): EmailTransportAdapter | null {
  const brevoKey = (env.BREVO_API_KEY || '').trim();
  const resendKey = (env.RESEND_API_KEY || '').trim();
  const explicitFrom = (env.EMAIL_FROM || '').trim();

  if (brevoKey) {
    const emailMatch = explicitFrom.match(/<([^>]+)>/);
    const senderEmail = emailMatch ? emailMatch[1].trim() : explicitFrom || 'rmariselvam2007@gmail.com';
    const senderName = explicitFrom.replace(/<[^>]+>/, '').trim() || 'MM EventNest';
    return {
      provider: 'brevo',
      async send({ to, subject, html, text }) {
        const res = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': brevoKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sender: { name: senderName, email: senderEmail },
            to: [{ email: to }],
            subject,
            htmlContent: html,
            textContent: text,
          }),
        });
        const payload = (await res.json().catch(() => ({}))) as {
          messageId?: string;
          message?: string;
        };
        if (!res.ok) {
          throw new Error(payload.message || `Brevo HTTP ${res.status}`);
        }
        return { messageId: payload.messageId };
      },
    };
  }

  if (resendKey) {
    const fromHeader = explicitFrom || 'MM EventNest <onboarding@resend.dev>';
    return {
      provider: 'resend',
      async send({ to, subject, html, text }) {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ from: fromHeader, to: [to], subject, html, text }),
        });
        const payload = (await res.json().catch(() => ({}))) as {
          id?: string;
          message?: string;
        };
        if (!res.ok) {
          throw new Error(payload.message || `Resend HTTP ${res.status}`);
        }
        return { messageId: payload.id };
      },
    };
  }

  const gmailUser = (env.GMAIL_USER || '').trim();
  const gmailPass = (env.GMAIL_APP_PASSWORD || '').trim();
  const smtpHost = (env.SMTP_HOST || '').trim() || (gmailUser && gmailPass ? 'smtp.gmail.com' : '');
  const smtpUser = (env.SMTP_USER || '').trim() || gmailUser;
  const smtpPass = (env.SMTP_PASS || '').trim() || gmailPass;

  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(env.SMTP_PORT) || (smtpHost === 'smtp.gmail.com' ? 465 : 587);
    const secure =
      env.SMTP_SECURE !== undefined ? env.SMTP_SECURE === 'true' : port === 465;
    const fromHeader = explicitFrom || `MM EventNest <${smtpUser}>`;

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port,
      secure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    return {
      provider: 'smtp',
      async send({ to, subject, html, text }) {
        const info = await transporter.sendMail({
          from: fromHeader,
          to,
          subject,
          html,
          text,
        });
        return { messageId: info.messageId };
      },
    };
  }

  return null;
}

export class EmailNotificationService {
  private transport: EmailTransportAdapter | null;
  private emailFrom: string;
  public readonly history: EmailDispatchResult[] = [];

  constructor(transport?: EmailTransportAdapter | null, env: Record<string, string | undefined> = process.env) {
    this.transport = transport === undefined ? createEnvEmailTransport(env) : transport;
    this.emailFrom = (env.EMAIL_FROM || '').trim() || 'MM EventNest <onboarding@resend.dev>';
  }

  get isConfigured(): boolean {
    return Boolean(this.transport);
  }

  get provider(): EmailProviderKind {
    return this.transport?.provider ?? 'unconfigured';
  }

  get fromAddress(): string {
    return this.emailFrom;
  }

  configureFromCredentials(config: {
    resendApiKey?: string;
    brevoApiKey?: string;
    gmailUser?: string;
    gmailAppPassword?: string;
    emailFrom?: string;
  }): void {
    const nextEnv: Record<string, string | undefined> = {
      BREVO_API_KEY: config.brevoApiKey?.trim() || process.env.BREVO_API_KEY,
      RESEND_API_KEY: config.resendApiKey?.trim() || process.env.RESEND_API_KEY,
      GMAIL_USER: config.gmailUser?.trim() || process.env.GMAIL_USER,
      GMAIL_APP_PASSWORD: config.gmailAppPassword?.trim() || process.env.GMAIL_APP_PASSWORD,
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_PORT: process.env.SMTP_PORT,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASS: process.env.SMTP_PASS,
      EMAIL_FROM: config.emailFrom?.trim() || process.env.EMAIL_FROM || this.emailFrom,
    };
    this.emailFrom = nextEnv.EMAIL_FROM || this.emailFrom;
    this.transport = createEnvEmailTransport(nextEnv);
  }

  private async dispatch(
    kind: EmailNotificationKind,
    recipientEmail: string,
    template: RenderedEmailTemplate
  ): Promise<EmailDispatchResult> {
    const cleanRecipient = recipientEmail.trim();
    const sentAt = new Date().toISOString();

    if (!isValidRecipientEmail(cleanRecipient)) {
      const invalidResult: EmailDispatchResult = {
        sent: false,
        provider: this.transport?.provider ?? 'unconfigured',
        recipient: cleanRecipient,
        subject: template.subject,
        kind,
        error: 'Recipient email address is missing or invalid.',
        sentAt,
      };
      this.history.unshift(invalidResult);
      return invalidResult;
    }

    if (!this.transport) {
      const skipped: EmailDispatchResult = {
        sent: false,
        provider: 'unconfigured',
        recipient: cleanRecipient,
        subject: template.subject,
        kind,
        error:
          'Email provider not configured. Set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS (or GMAIL_USER/GMAIL_APP_PASSWORD).',
        sentAt,
      };
      this.history.unshift(skipped);
      return skipped;
    }

    try {
      const sentInfo = await this.transport.send({
        to: cleanRecipient,
        subject: template.subject,
        html: template.html,
        text: template.text,
      });
      const result: EmailDispatchResult = {
        sent: true,
        provider: this.transport.provider,
        recipient: cleanRecipient,
        subject: template.subject,
        kind,
        messageId: sentInfo.messageId,
        sentAt,
      };
      this.history.unshift(result);
      return result;
    } catch (err) {
      const failed: EmailDispatchResult = {
        sent: false,
        provider: this.transport.provider,
        recipient: cleanRecipient,
        subject: template.subject,
        kind,
        error: err instanceof Error ? err.message : 'Failed to send email.',
        sentAt,
      };
      console.error(`[MM EventNest Mailer] ${kind} to ${cleanRecipient} failed:`, failed.error);
      this.history.unshift(failed);
      return failed;
    }
  }

  async sendTicketConfirmation(
    input: TicketConfirmationEmailInput
  ): Promise<EmailDispatchResult> {
    return this.dispatch(
      'ticket_confirmation',
      input.recipientEmail,
      buildTicketConfirmationEmail(input)
    );
  }

  async sendEventBookingConfirmation(
    input: EventBookingEmailInput
  ): Promise<EmailDispatchResult> {
    return this.dispatch(
      'booking_confirmation',
      input.recipientEmail,
      buildEventBookingConfirmationEmail(input)
    );
  }

  async sendLoginSuccessNotification(
    input: LoginNotificationEmailInput
  ): Promise<EmailDispatchResult> {
    return this.dispatch(
      'login_notification',
      input.recipientEmail,
      buildLoginSuccessEmail(input)
    );
  }

  async sendCustomizationConfirmation(
    input: CustomizationEmailInput
  ): Promise<EmailDispatchResult> {
    return this.dispatch(
      'customization_confirmation',
      input.recipientEmail,
      buildCustomizationConfirmationEmail(input)
    );
  }

  async sendTestEmail(recipientEmail: string): Promise<EmailDispatchResult> {
    const template = buildLoginSuccessEmail({
      recipientEmail,
      userName: 'EventNest Admin Test',
      loginTimestampIso: new Date().toISOString(),
      loginChannel: 'SMTP / Email Delivery Verification',
    });
    return this.dispatch('test_notification', recipientEmail, {
      ...template,
      subject: 'MM EventNest · Automated Email Delivery Verified',
    });
  }
}
