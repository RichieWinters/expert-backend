import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { EmailService } from './email.service';

describe('EmailService', () => {
  let warn: jest.MockedFunction<(...args: unknown[]) => void>;
  let error: jest.MockedFunction<(...args: unknown[]) => void>;

  beforeEach(() => {
    warn = jest.fn();
    error = jest.fn();
  });

  it('logs OTP to console when RESEND_API_KEY is missing outside production', async () => {
    const service = new EmailService();
    (
      service as unknown as {
        logger: { warn: typeof warn; error: typeof error };
        resend: undefined;
      }
    ).logger = { warn, error };
    (service as unknown as { resend: undefined }).resend = undefined;

    await service.sendLoginCode('a@b.com', '1234');

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('OTP for a@b.com: 1234'),
    );
    expect(error).not.toHaveBeenCalled();
  });
});
