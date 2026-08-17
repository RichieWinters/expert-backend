import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import { LanguagePreference } from '../../generated/prisma/client';
import { env } from '../config/env';
import { buildLoginCodeEmail } from './otp-email';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly resend?: Resend;

  constructor() {
    if (env.RESEND_API_KEY) {
      this.resend = new Resend(env.RESEND_API_KEY);
    }
  }

  async sendLoginCode(
    email: string,
    code: string,
    language: LanguagePreference = LanguagePreference.EN,
  ): Promise<void> {
    if (!this.resend) {
      if (env.NODE_ENV !== 'production') {
        this.logger.warn(`RESEND_API_KEY missing — OTP for ${email}: ${code}`);
        return;
      }
      this.logger.error(
        `RESEND_API_KEY missing in production — cannot send OTP to ${email}`,
      );
      throw new Error('Email service is not configured');
    }

    const from =
      env.RESEND_FROM ?? 'Expert <no-reply@vadzim.edu.andarrr.co.uk>';
    const { subject, html } = buildLoginCodeEmail(code, language);

    const { error } = await this.resend.emails.send({
      from,
      to: email,
      subject,
      html,
    });

    if (error) {
      this.logger.error(`Resend failed for ${email}: ${error.message}`);
      throw new Error(error.message);
    }
  }
}
