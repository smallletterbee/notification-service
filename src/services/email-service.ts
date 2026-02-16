import nodemailer from 'nodemailer';
import { ServiceError, ErrorCodes } from '../types/errors';

export class EmailService {
  private transporter: nodemailer.Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'localhost',
      port: parseInt(process.env.SMTP_PORT || '1025'),
      secure: false,
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD || '',
          }
        : undefined,
    });
  }

  async sendEmail(
    to: string,
    subject: string,
    html: string
  ): Promise<{ messageId: string }> {
    try {
      const info = await this.transporter.sendMail({
        from: process.env.EMAIL_FROM || 'noreply@arcanefortune.com',
        to,
        subject,
        html,
      });

      return { messageId: info.messageId };
    } catch (error) {
      console.error('Email sending error:', error);
      throw new ServiceError(
        ErrorCodes.EMAIL_ERROR,
        'Failed to send email',
        500
      );
    }
  }

  renderTemplate(templateId: string, variables: Record<string, unknown>): string {
    const templates: Record<string, (vars: Record<string, unknown>) => string> = {
      welcome: (vars) => `
        <h1>Welcome to Arcane Fortune!</h1>
        <p>Hello ${vars.username || 'Player'},</p>
        <p>Thank you for joining Arcane Fortune. Your account has been created successfully.</p>
        <p>Get started by spinning the 7x7 grid and win amazing rewards!</p>
        <p>Best regards,<br>Arcane Fortune Team</p>
      `,
      password_reset: (vars) => `
        <h1>Password Reset Request</h1>
        <p>Hello ${vars.username || 'Player'},</p>
        <p>We received a request to reset your password. Click the link below to proceed:</p>
        <p><a href="${vars.resetUrl || '#'}">Reset Password</a></p>
        <p>If you didn't request this, please ignore this email.</p>
        <p>Best regards,<br>Arcane Fortune Team</p>
      `,
      promotional: (vars) => `
        <h1>${vars.title || 'Special Offer'}</h1>
        <p>Hello ${vars.username || 'Player'},</p>
        <p>${vars.message || 'Check out our latest promotional offer!'}</p>
        <p>Don't miss out on this limited-time opportunity!</p>
        <p>Best regards,<br>Arcane Fortune Team</p>
      `,
      reward_notification: (vars) => `
        <h1>Congratulations!</h1>
        <p>Hello ${vars.username || 'Player'},</p>
        <p>You've earned a reward: ${vars.rewardAmount || '0'} credits!</p>
        <p>Log in to claim your reward and continue playing.</p>
        <p>Best regards,<br>Arcane Fortune Team</p>
      `,
    };

    const template = templates[templateId];
    if (!template) {
      throw new ServiceError(
        ErrorCodes.INVALID_INPUT,
        `Unknown template: ${templateId}`,
        400
      );
    }

    return template(variables);
  }
}
