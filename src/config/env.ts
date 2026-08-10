import { z } from 'zod';

const emptyToUndefined = (value: unknown) =>
  value === '' || value === undefined ? undefined : value;

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
  OTP_PEPPER: z.string().min(1, 'OTP_PEPPER is required'),

  FRONTEND_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),

  RESEND_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  RESEND_FROM: z.preprocess(emptyToUndefined, z.string().optional()),

  CLOUDINARY_CLOUD_NAME: z.preprocess(emptyToUndefined, z.string().optional()),
  CLOUDINARY_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  CLOUDINARY_API_SECRET: z.preprocess(emptyToUndefined, z.string().optional()),

  PANDASCORE_API_TOKEN: z.string().min(1, 'PANDASCORE_API_TOKEN is required'),
  PANDASCORE_BASE_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default('https://api.pandascore.co'),
  ),

  SETTLEMENT_ENABLED: z.enum(['true', 'false']).default('false'),
  SETTLEMENT_POLL_INTERVAL_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(60_000),
  SETTLEMENT_MAX_CONCURRENT_PANDA: z.coerce
    .number()
    .int()
    .positive()
    .default(5),

  FREE_COIN_AMOUNT: z.coerce.number().positive().default(250),
  FREE_COIN_COOLDOWN_SECONDS: z.coerce.number().positive().default(60),
});

export type Env = z.infer<typeof envSchema>;

function formatEnvErrors(error: z.ZodError): string {
  return error.issues
    .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
}

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment variables:\n${formatEnvErrors(parsed.error)}`,
    );
  }
  return parsed.data;
}

export const env = loadEnv();
