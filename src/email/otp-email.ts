import { LanguagePreference } from '../../generated/prisma/client';

type OtpEmailCopy = {
  subject: string;
  intro: string;
  expiry: string;
  dir: 'ltr' | 'rtl';
};

export const OTP_EMAIL_COPY: Record<LanguagePreference, OtpEmailCopy> = {
  [LanguagePreference.EN]: {
    subject: 'Your Expert login code',
    intro: 'Your code is',
    expiry: 'It expires in 10 minutes.',
    dir: 'ltr',
  },
  [LanguagePreference.RU]: {
    subject: 'Ваш код для входа в Expert',
    intro: 'Ваш код',
    expiry: 'Срок действия — 10 минут.',
    dir: 'ltr',
  },
  [LanguagePreference.AR]: {
    subject: 'رمز الدخول إلى Expert',
    intro: 'رمزك هو',
    expiry: 'ينتهي خلال 10 دقائق.',
    dir: 'rtl',
  },
};

export function buildLoginCodeEmail(
  code: string,
  language: LanguagePreference = LanguagePreference.EN,
): { locale: LanguagePreference; subject: string; html: string } {
  const copy =
    OTP_EMAIL_COPY[language] ?? OTP_EMAIL_COPY[LanguagePreference.EN];

  const html = `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
        dir="${copy.dir}"
        style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Tahoma, Arial, sans-serif; direction: ${copy.dir};">
        <tr>
          <td align="center" dir="${copy.dir}" style="padding: 40px 24px; text-align: center; direction: ${copy.dir};">
            <p style="margin: 0 0 24px; font-size: 16px; line-height: 1.5; color: #1a1a1a; text-align: center; direction: ${copy.dir};">
              ${copy.intro}
            </p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0"
              dir="ltr" style="margin: 0 auto 24px; direction: ltr;">
              <tr>
                <td align="center" dir="ltr"
                  style="border: 2px solid #d4d4d4; border-radius: 8px; padding: 20px 36px; background-color: #fafafa; direction: ltr;">
                  <span dir="ltr"
                    style="font-size: 32px; font-weight: 700; letter-spacing: 8px; font-family: Monaco, 'Courier New', monospace; color: #111111; direction: ltr; unicode-bidi: isolate;">
                    ${code}
                  </span>
                </td>
              </tr>
            </table>
            <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #666666; text-align: center; direction: ${copy.dir};">
              ${copy.expiry}
            </p>
          </td>
        </tr>
      </table>
    `.trim();

  return { locale: language, subject: copy.subject, html };
}
