import { Prisma, AuditLog } from '@prisma/client';
import { auditRepository, CreateAuditLogInput, AuditLogFilterOptions } from './audit.repository';
import { AppError } from '../../middleware/error-handler';

// Prohibited keys for audit payloads to prevent trigger check_audit_log_integrity violations
const FORBIDDEN_AUDIT_STEMS = [
  'password',
  'passwordhash',
  'passhash',
  'passwd',
  'secret',
  'secretbytes',
  'secretkey',
  'privatekey',
  'token',
  'accesstoken',
  'refreshtoken',
  'bearer',
  'authheader',
  'templateciphertext',
  'biometrictemplate',
  'biometricvector',
  'facialembedding',
  'facenetvector',
  'encryptionnonce',
  'initializationvector',
  'authtag',
  'authenticationtag',
  'gcmtag',
];

export function sanitizeAuditPayload(data: any): any {
  if (!data || typeof data !== 'object') return data;
  if (Array.isArray(data)) return data.map(sanitizeAuditPayload);

  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(data)) {
    const norm = key.toLowerCase().replace(/[_\-\s]/g, '');
    const isForbidden = FORBIDDEN_AUDIT_STEMS.some((stem) => norm.includes(stem));
    if (!isForbidden) {
      clean[key] = sanitizeAuditPayload(val);
    } else {
      clean[key] = '[REDACTED_SENSITIVE_DATA]';
    }
  }
  return clean;
}

export class AuditService {
  /**
   * Centralized method to record an append-only audit log entry.
   * Recursively sanitizes any sensitive properties before persisting.
   */
  async log(data: CreateAuditLogInput, tx?: Prisma.TransactionClient): Promise<AuditLog> {
    const cleanPrevious = data.previousState ? sanitizeAuditPayload(data.previousState) : undefined;
    const cleanNew = data.newState ? sanitizeAuditPayload(data.newState) : undefined;

    return auditRepository.create(
      {
        ...data,
        previousState: cleanPrevious,
        newState: cleanNew,
      },
      tx
    );
  }

  /**
   * List paginated audit logs for an institution.
   */
  async listLogs(
    institutionId: string | null,
    filters: AuditLogFilterOptions,
    isSuperAdmin: boolean = false
  ) {
    return auditRepository.findMany(institutionId, filters, isSuperAdmin);
  }

  /**
   * Retrieve a single audit log by ID.
   */
  async getLogById(
    institutionId: string | null,
    id: string,
    isSuperAdmin: boolean = false
  ): Promise<AuditLog> {
    const log = await auditRepository.findById(institutionId, id, isSuperAdmin);
    if (!log) {
      throw AppError.notFound('Audit log entry not found', 'AUDIT_LOG_NOT_FOUND');
    }
    return log;
  }
}

export const auditService = new AuditService();
