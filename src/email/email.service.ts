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
      this.logger.warn(`RESEND_API_KEY missing — OTP for ${email}: ${code}`);
      return;
    }

    const from = process.env.RESEND_FROM ?? 'Expert <onboarding@resend.dev>';
    const { error } = await this.resend.emails.send({
      from,
      to: email,
      subject: 'Your Expert login code',
      html: `<p>Your code is <strong>${code}</strong>.</p><p>It expires in 10 minutes.</p>`,
    });

    if (error) {
      this.logger.error(`Resend failed for ${email}: ${error.message}`);
      throw error;
    }
  }
}
