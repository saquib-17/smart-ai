import { apiRequest } from '@/lib/api';

export type ConsentStatus = 'GRANTED' | 'WITHDRAWN';
export type BiometricProfileStatus = 'ACTIVE' | 'REVOKED' | 'DELETED';

export interface BiometricConsentRecord {
  id: string;
  institutionId: string;
  studentMembershipId: string;
  status: ConsentStatus;
  consentVersion: string;
  purpose: string;
  consentedAt?: string | null;
  withdrawnAt?: string | null;
  withdrawalReason?: string | null;
  createdAt: string;
}

export interface BiometricConsentStatusResponse {
  hasActiveConsent: boolean;
  activeConsent?: BiometricConsentRecord | null;
  latestConsent: BiometricConsentRecord | null;
}

export interface BiometricProfileMetadata {
  id: string;
  institutionId: string;
  studentMembershipId: string;
  biometricConsentId?: string;
  status: BiometricProfileStatus;
  modelName: string;
  modelVersion: string;
  templateVersion: number;
  enrolledAt: string;
  lastVerifiedAt?: string | null;
  deletedAt?: string | null;
}

export const biometricsService = {
  async getConsentStatus(): Promise<BiometricConsentStatusResponse> {
    return apiRequest<BiometricConsentStatusResponse>('/biometrics/consent');
  },

  async getConsentHistory(): Promise<BiometricConsentRecord[]> {
    return apiRequest<BiometricConsentRecord[]>('/biometrics/consent/history');
  },

  async grantConsent(payload: {
    consentVersion?: string;
    purpose?: string;
  } = {}): Promise<BiometricConsentRecord> {
    return apiRequest<BiometricConsentRecord>('/biometrics/consent', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async withdrawConsent(reason?: string): Promise<BiometricConsentRecord> {
    return apiRequest<BiometricConsentRecord>('/biometrics/consent/withdraw', {
      method: 'POST',
      body: JSON.stringify(reason?.trim() ? { reason: reason.trim() } : {}),
    });
  },

  async getProfile(): Promise<BiometricProfileMetadata | null> {
    return apiRequest<BiometricProfileMetadata | null>('/biometrics/profile');
  },

  async enrollProfile(
    faceImageBase64: string,
    replaceExisting = false
  ): Promise<BiometricProfileMetadata> {
    return apiRequest<BiometricProfileMetadata>('/biometrics/enroll', {
      method: 'POST',
      body: JSON.stringify({ faceImageBase64, replaceExisting }),
    });
  },

  async deleteProfile(): Promise<{ deleted: boolean }> {
    return apiRequest<{ deleted: boolean }>('/biometrics/profile', {
      method: 'DELETE',
    });
  },
};
