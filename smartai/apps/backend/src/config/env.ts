import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  APP_DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters long'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters long').default('smartai_dev_refresh_secret_change_in_production_2026'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  JWT_ISSUER: z.string().default('smartai-api'),
  JWT_AUDIENCE: z.string().default('smartai-client'),
  AI_SERVICE_URL: z.string().url().default('http://localhost:8000'),
  AI_SERVICE_SECRET: z.string().default('smartai_internal_secret_change_in_production'),
  BIOMETRIC_ENCRYPTION_KEY: z
    .string()
    .refine(
      (val) => {
        const trimmed = val.trim();
        // 64-character hexadecimal (32 bytes)
        if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
          return Buffer.from(trimmed, 'hex').length === 32;
        }
        // 44-character Base64 (32 bytes)
        if (/^[A-Za-z0-9+/]{43}={0,2}$/.test(trimmed) || /^[A-Za-z0-9+/]{44}$/.test(trimmed)) {
          const buf = Buffer.from(trimmed, 'base64');
          if (buf.length !== 32) return false;
          const reEncoded = buf.toString('base64');
          return reEncoded === trimmed || reEncoded.replace(/=+$/, '') === trimmed.replace(/=+$/, '');
        }
        return false;
      },
      {
        message:
          'BIOMETRIC_ENCRYPTION_KEY must be a valid 256-bit key encoded in hex (64 hex characters) or base64 (44 characters) representing exactly 32 bytes of cryptographic key material',
      }
    )
    .default('f87667d68457376cdac9c61dc6fbec53edec434b832d7a534bbaf665044ee3d1'),
  BIOMETRIC_MATCH_THRESHOLD: z.coerce.number().min(0).max(1).default(0.363),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
});

export type EnvConfig = z.infer<typeof envSchema>;

export const parseEnv = (customEnv: Record<string, any> = process.env): EnvConfig => {
  const result = envSchema.safeParse(customEnv);
  if (!result.success) {
    const errorDetails = result.error.format();
    const formatted = Object.entries(errorDetails)
      .filter(([k]) => k !== '_errors')
      .map(([k, v]) => `  - ${k}: ${(v as any)?._errors?.join(', ')}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }
  return result.data;
};

// Singleton instance for application runtime
export const env: EnvConfig = (() => {
  try {
    return parseEnv(process.env);
  } catch (err: any) {
    if (process.env.NODE_ENV !== 'test') {
      console.error(`❌ ${err.message}`);
      process.exit(1);
    }
    // Safe fallback for testing environment parsing errors
    return {} as EnvConfig;
  }
})();
