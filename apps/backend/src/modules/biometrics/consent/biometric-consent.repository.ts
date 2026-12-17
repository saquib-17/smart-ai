import { Prisma, ConsentStatus, BiometricConsent } from '@prisma/client';
import { prisma } from '../../../lib/prisma';

export class BiometricConsentRepository {
  /**
   * Finds the currently active GRANTED consent for a student membership.
   */
  async findActiveConsent(
    institutionId: string,
    studentMembershipId: string,
    tx?: Prisma.TransactionClient
  ): Promise<BiometricConsent | null> {
    const client = tx ?? prisma;
    return client.biometricConsent.findFirst({
      where: {
        institutionId,
        studentMembershipId,
        status: ConsentStatus.GRANTED,
      },
    });
  }

  /**
   * Finds the most recent consent record regardless of status.
   */
  async findLatestConsent(
    institutionId: string,
    studentMembershipId: string,
    tx?: Prisma.TransactionClient
  ): Promise<BiometricConsent | null> {
    const client = tx ?? prisma;
    return client.biometricConsent.findFirst({
      where: {
        institutionId,
        studentMembershipId,
      },
      orderBy: {
        consentedAt: 'desc',
      },
    });
  }

  /**
   * Finds a consent record by ID within an institution.
   */
  async findById(
    institutionId: string,
    id: string,
    tx?: Prisma.TransactionClient
  ): Promise<BiometricConsent | null> {
    const client = tx ?? prisma;
    return client.biometricConsent.findFirst({
      where: {
        institutionId,
        id,
      },
    });
  }

  /**
   * Creates a new biometric consent record.
   */
  async create(
    data: Prisma.BiometricConsentUncheckedCreateInput,
    tx?: Prisma.TransactionClient
  ): Promise<BiometricConsent> {
    const client = tx ?? prisma;
    return client.biometricConsent.create({
      data,
    });
  }

  /**
   * Withdraws an active consent record.
   * Updating status to WITHDRAWN triggers database cascade trg_cascade_consent_withdrawal_to_profiles.
   */
  async withdraw(
    _institutionId: string,
    id: string,
    withdrawnAt: Date = new Date(),
    tx?: Prisma.TransactionClient
  ): Promise<BiometricConsent> {
    const client = tx ?? prisma;
    return client.biometricConsent.update({
      where: {
        id,
      },
      data: {
        status: ConsentStatus.WITHDRAWN,
        withdrawnAt,
      },
    });
  }

  /**
   * Retrieves full chronological consent audit history for a student.
   */
  async listHistory(
    institutionId: string,
    studentMembershipId: string,
    tx?: Prisma.TransactionClient
  ): Promise<BiometricConsent[]> {
    const client = tx ?? prisma;
    return client.biometricConsent.findMany({
      where: {
        institutionId,
        studentMembershipId,
      },
      orderBy: {
        consentedAt: 'desc',
      },
    });
  }
}

export const biometricConsentRepository = new BiometricConsentRepository();

