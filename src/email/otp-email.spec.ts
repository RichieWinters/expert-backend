import { describe, it, expect } from '@jest/globals';
import { LanguagePreference } from '../../generated/prisma/client';
import { buildLoginCodeEmail, OTP_EMAIL_COPY } from './otp-email';

describe('buildLoginCodeEmail', () => {
  const CODE = '4829';

  it.each([
    [LanguagePreference.EN, OTP_EMAIL_COPY.EN],
    [LanguagePreference.RU, OTP_EMAIL_COPY.RU],
    [LanguagePreference.AR, OTP_EMAIL_COPY.AR],
  ] as const)('uses the %s subject and body copy', (locale, copy) => {
    const email = buildLoginCodeEmail(CODE, locale);

    expect(email.locale).toBe(locale);
    expect(email.subject).toBe(copy.subject);
    expect(email.html).toContain(copy.intro);
    expect(email.html).toContain(copy.expiry);
    expect(email.html).toContain(CODE);
  });

  it('keeps the OTP as Latin digits in every locale', () => {
    for (const locale of Object.values(LanguagePreference)) {
      const email = buildLoginCodeEmail(CODE, locale);
      expect(email.html).toContain(CODE);
      expect(email.html).not.toMatch(/[٠-٩۰-۹]/);
    }
  });

  it('renders Arabic as RTL-friendly HTML while keeping center layout', () => {
    const email = buildLoginCodeEmail(CODE, LanguagePreference.AR);

    expect(email.html).toContain('dir="rtl"');
    expect(email.html).toContain('direction: rtl');
    expect(email.html).toContain('text-align: center');
    expect(email.html).toContain('align="center"');
    expect(email.html).toContain('dir="ltr"');
    expect(email.html).toContain(CODE);
  });

  it('defaults to the English template', () => {
    const email = buildLoginCodeEmail(CODE);

    expect(email.locale).toBe(LanguagePreference.EN);
    expect(email.subject).toBe(OTP_EMAIL_COPY.EN.subject);
    expect(email.html).toContain(OTP_EMAIL_COPY.EN.intro);
  });
});
