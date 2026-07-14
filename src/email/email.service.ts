import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly resend?: Resend;

  constructor() {
    const apiKey = process.env.RESEND_API_KEY;
    if (apiKey) {
      this.resend = new Resend(apiKey);
    }
  }

  async sendLoginCode(email: string, code: string): Promise<void> {
    if (!this.resend) {
      if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(`RESEND_API_KEY missing — OTP for ${email}: ${code}`);
        return;
      }
      this.logger.error(
        `RESEND_API_KEY missing in production — cannot send OTP to ${email}`,
      );
      throw new Error('Email service is not configured');
    }

    const from =
      process.env.RESEND_FROM ?? 'Expert <no-reply@vadzim.edu.andarrr.co.uk>';
    const html = `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
        style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <tr>
          <td align="center" style="padding: 40px 24px;">
            <p style="margin: 0 0 24px; font-size: 16px; line-height: 1.5; color: #1a1a1a;">
              Your code is
            </p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto 24px;">
              <tr>
                <td align="center"
                  style="border: 2px solid #d4d4d4; border-radius: 8px; padding: 20px 36px; background-color: #fafafa;">
                  <span
                    style="font-size: 32px; font-weight: 700; letter-spacing: 8px; font-family: Monaco, 'Courier New', monospace; color: #111111;">
                    ${code}
                  </span>
                </td>
              </tr>
            </table>
            <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #666666;">
              It expires in 10 minutes.
            </p>
          </td>
        </tr>
      </table>
    `.trim();

    const { error } = await this.resend.emails.send({
      from,
      to: email,
      subject: 'Your Expert login code',
      html,
    });

    if (error) {
      this.logger.error(`Resend failed for ${email}: ${error.message}`);
      throw new Error(error.message);
    }
  }
}
