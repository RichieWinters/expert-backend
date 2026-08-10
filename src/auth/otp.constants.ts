import { env } from '../config/env';

export const MAX_OTP_ATTEMPTS = 5;

export const OTP_TTL_MS = 10 * 60 * 1000;

export function getOtpPepper(): string {
  const pepper = env.OTP_PEPPER;
  if (!pepper) {
    throw new Error('OTP_PEPPER environment variable is required');
  }
  return pepper;
}
