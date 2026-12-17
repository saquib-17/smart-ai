import crypto from 'crypto';
import { env } from '../../../config/env';
import { AppError } from '../../../middleware/error-handler';

export interface EncryptedBiometricEnvelope {
  templateCiphertext: string; // Base64
  encryptionNonce: string; // Hex (12 bytes)
  authenticationTag: string; // Hex (16 bytes)
  encryptionAlgorithm: string; // 'AES-256-GCM'
  encryptionKeyVersion: string; // 'v1'
}

/**
 * Decodes and validates that the biometric master key material represents exactly 32 bytes (256 bits).
 * Accepts strict 64-character hexadecimal or 44-character Base64 encodings.
 * Rejects malformed encodings, insufficient material, and never truncates or pads.
 */
export function parseAndValidateMasterKey(rawKey: string): Buffer {
  if (!rawKey || typeof rawKey !== 'string') {
    throw new AppError('Biometric master encryption key is missing or invalid', 500);
  }

  const trimmed = rawKey.trim();

  // 1. Strict 64-character hexadecimal check (32 bytes)
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    const buf = Buffer.from(trimmed, 'hex');
    if (buf.length === 32) {
      return buf;
    }
  }

  // 2. Strict 44-character Base64 check (32 bytes)
  if (/^[A-Za-z0-9+/]{43}={0,2}$/.test(trimmed) || /^[A-Za-z0-9+/]{44}$/.test(trimmed)) {
    const buf = Buffer.from(trimmed, 'base64');
    if (buf.length === 32) {
      const reEncoded = buf.toString('base64');
      if (reEncoded === trimmed || reEncoded.replace(/=+$/, '') === trimmed.replace(/=+$/, '')) {
        return buf;
      }
    }
  }

  throw new AppError(
    'BIOMETRIC_ENCRYPTION_KEY must be a valid 256-bit key encoded in hex (64 characters) or base64 (44 characters). Raw character length and arbitrary text strings are rejected to ensure 256 bits of cryptographic entropy.',
    500
  );
}

export class BiometricCryptoService {
  private readonly masterKey: Buffer;
  private readonly activeKeyVersion: string = 'v1';

  constructor(masterKeyInput: string | Buffer = env.BIOMETRIC_ENCRYPTION_KEY) {
    if (Buffer.isBuffer(masterKeyInput)) {
      if (masterKeyInput.length !== 32) {
        throw new AppError('Biometric master encryption key buffer must be exactly 32 bytes (256 bits)', 500);
      }
      this.masterKey = masterKeyInput;
    } else if (typeof masterKeyInput === 'string') {
      this.masterKey = parseAndValidateMasterKey(masterKeyInput);
    } else {
      throw new AppError('Biometric master encryption key must be provided as a 32-byte hex/base64 string or Buffer', 500);
    }
  }

  /**
   * Derives a tenant-specific 256-bit Key Encryption Key (KEK) using HKDF-SHA256.
   * RFC 5869: HKDF-Extract and HKDF-Expand with tenant UUID as salt.
   */
  deriveTenantKey(institutionId: string): Buffer {
    if (!institutionId || institutionId.trim().length === 0) {
      throw new AppError('Institution context required for cryptographic key derivation', 500);
    }

    const salt = crypto.createHash('sha256').update('smartai-biometric-salt-v1:' + institutionId.trim()).digest();
    const info = Buffer.from('smartai-biometric-kek-v1:institution:' + institutionId.trim(), 'utf8');
    const derived = crypto.hkdfSync('sha256', this.masterKey, salt, info, 32);
    return Buffer.from(derived);
  }

  /**
   * Encrypts a 128-dimensional floating point embedding vector using AES-256-GCM.
   * Generates a fresh 96-bit (12-byte) cryptographic nonce for every invocation.
   */
  encryptVector(institutionId: string, embedding: number[]): EncryptedBiometricEnvelope {
    if (!Array.isArray(embedding) || embedding.length !== 128) {
      throw AppError.badRequest(
        `Biometric vector must contain exactly 128 floating-point elements (received ${embedding?.length ?? 0})`,
        'INVALID_VECTOR_DIMENSION'
      );
    }

    const tenantKey = this.deriveTenantKey(institutionId);
    const nonce = crypto.randomBytes(12); // 96-bit IV recommended for AES-GCM

    const cipher = crypto.createCipheriv('aes-256-gcm', tenantKey, nonce);

    // Serialize vector to compact JSON string
    const plaintext = Buffer.from(JSON.stringify(embedding), 'utf8');
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return {
      templateCiphertext: ciphertext.toString('base64'),
      encryptionNonce: nonce.toString('hex'),
      authenticationTag: authTag.toString('hex'),
      encryptionAlgorithm: 'AES-256-GCM',
      encryptionKeyVersion: this.activeKeyVersion,
    };
  }

  /**
   * Decrypts a stored biometric template ciphertext back to a 128-dimensional floating point vector.
   * Verifies the 128-bit authentication tag before releasing the decrypted vector.
   */
  decryptVector(
    institutionId: string,
    envelope: {
      templateCiphertext: string;
      encryptionNonce: string;
      authenticationTag: string;
      encryptionAlgorithm?: string;
      encryptionKeyVersion?: string;
    }
  ): number[] {
    const { templateCiphertext, encryptionNonce, authenticationTag } = envelope;

    if (!templateCiphertext || !encryptionNonce || !authenticationTag) {
      throw new AppError('Incomplete cryptographic parameters in biometric template', 500, true, 'CORRUPTED_TEMPLATE');
    }

    if (templateCiphertext === '[SCRUBBED_GDPR_COMPLIANCE]' || templateCiphertext.startsWith('[SCRUBBED')) {
      throw new AppError('Biometric template has been deleted and cannot be decrypted', 410, true, 'PROFILE_DELETED');
    }

    const tenantKey = this.deriveTenantKey(institutionId);
    const nonce = Buffer.from(encryptionNonce, 'hex');
    const tag = Buffer.from(authenticationTag, 'hex');
    const ciphertext = Buffer.from(templateCiphertext, 'base64');

    if (nonce.length !== 12) {
      throw new AppError('Invalid encryption nonce length (must be 12 bytes)', 500, true, 'INVALID_NONCE_LENGTH');
    }

    if (tag.length !== 16) {
      throw new AppError('Invalid authentication tag length (must be 16 bytes)', 500, true, 'INVALID_TAG_LENGTH');
    }

    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', tenantKey, nonce);
      decipher.setAuthTag(tag);

      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      const vector = JSON.parse(decrypted.toString('utf8'));

      if (!Array.isArray(vector) || vector.length !== 128) {
        throw new AppError(
          'Decrypted biometric vector has invalid dimension',
          500,
          true,
          'CORRUPTED_VECTOR_DIMENSION'
        );
      }

      return vector as number[];
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        'Biometric template integrity check failed (authentication tag mismatch or corrupted ciphertext)',
        500,
        true,
        'CRYPTO_INTEGRITY_FAILURE'
      );
    }
  }

  /**
   * Returns sanitized sentinel values for Right to Erasure / GDPR compliance shredding.
   */
  getScrubbedValues(): {
    templateCiphertext: string;
    encryptionNonce: string;
    authenticationTag: string;
  } {
    return {
      templateCiphertext: '[SCRUBBED_GDPR_COMPLIANCE]',
      encryptionNonce: '0'.repeat(24),
      authenticationTag: '0'.repeat(32),
    };
  }
}

export const biometricCryptoService = new BiometricCryptoService();
