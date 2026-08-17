import { describe, it, expect } from '@jest/globals';
import { LanguagePreference } from '../../generated/prisma/client';
import { parseOtpLanguage } from './otp-language';

describe('parseOtpLanguage', () => {
  it.each([
    ['EN', LanguagePreference.EN],
    ['RU', LanguagePreference.RU],
    ['AR', LanguagePreference.AR],
  ] as const)('accepts %s', (value, expected) => {
    expect(parseOtpLanguage(value)).toBe(expected);
  });

  it.each([undefined, null, ''])('treats %p as omitted', (value) => {
    expect(parseOtpLanguage(value)).toBeUndefined();
  });

  it.each(['fr', 'EN ', 'en', 1, true, {}])(
    'defaults invalid value %p to EN',
    (value) => {
      expect(parseOtpLanguage(value)).toBe(LanguagePreference.EN);
    },
  );
});
