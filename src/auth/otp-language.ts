import { LanguagePreference } from '../../generated/prisma/client';

const LANGUAGE_VALUES = new Set<string>(Object.values(LanguagePreference));

export function parseOtpLanguage(
  value: unknown,
): LanguagePreference | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'string' && LANGUAGE_VALUES.has(value)) {
    return value as LanguagePreference;
  }
  return LanguagePreference.EN;
}
