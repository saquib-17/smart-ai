import jwt, { SignOptions, VerifyOptions } from 'jsonwebtoken';
import * as crypto from 'crypto';
import { env } from '../config/env';

export interface UserTokenPayload {
  sub: string;
  email: string;
  isSuperAdmin: boolean;
  membershipId?: string;
  institutionId?: string;
  roleCode?: string;
  permissions?: string[];
}

export interface DecodedAccessToken extends UserTokenPayload {
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

/**
 * Sign a short-lived access token with standard claims and audience validation.
 */
export function signAccessToken(payload: UserTokenPayload, options?: { expiresIn?: string }): string {
  const signOptions: SignOptions = {
    expiresIn: options?.expiresIn || (env.JWT_EXPIRES_IN as any),
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  };

  return jwt.sign(payload, env.JWT_SECRET, signOptions);
}

/**
 * Verify and decode an access token, validating signature, expiration, issuer, and audience.
 */
export function verifyAccessToken(token: string): DecodedAccessToken {
  const verifyOptions: VerifyOptions = {
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  };

  return jwt.verify(token, env.JWT_SECRET, verifyOptions) as DecodedAccessToken;
}

/**
 * Generate a cryptographically secure opaque refresh token.
 * Returns both the high-entropy raw token (to return to client)
 * and its SHA-256 hash (to store in database).
 */
export function generateOpaqueRefreshToken(): { rawToken: string; tokenHash: string } {
  // 32 cryptographically random bytes = 64 hexadecimal characters
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashOpaqueToken(rawToken);

  return { rawToken, tokenHash };
}

/**
 * Compute SHA-256 hash of an opaque refresh token for database lookup.
 */
export function hashOpaqueToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
