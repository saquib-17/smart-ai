import { Prisma, BiometricProfileStatus, BiometricProfile } from '@prisma/client';
import { prisma } from '../../../lib/prisma';

export class BiometricProfileRepository {
  /**
   * Finds the currently ACTIVE biometric profile for a student.
   */
  async findActiveProfile(
    institutionId: string,
    studentMembershipId: string,
    tx?: Prisma.TransactionClient
  ): Promise<BiometricProfile | null> {
    const client = tx ?? prisma;
    return client.biometricProfile.findFirst({
      where: {
        institutionId,
        studentMembershipId,
        status: BiometricProfileStatus.ACTIVE,
      },
      include: {
        biometricConsent: true,
      },
    });
  }

  /**
   * Finds the most recent biometric profile for a student.
   */
  async findLatestProfile(
    institutionId: string,
    studentMembershipId: string,
    tx?: Prisma.TransactionClient
  ): Promise<BiometricProfile | null> {
    const client = tx ?? prisma;
    return client.biometricProfile.findFirst({
      where: {
        institutionId,
        studentMembershipId,
      },
      orderBy: {
        templateVersion: 'desc',
      },
      include: {
        biometricConsent: true,
      },
    });
  }

  /**
   * Finds a biometric profile by ID within an institution.
   */
  async findById(
    institutionId: string,
    id: string,
    tx?: Prisma.TransactionClient
  ): Promise<BiometricProfile | null> {
    const client = tx ?? prisma;
    return client.biometricProfile.findFirst({
      where: {
        institutionId,
        id,
      },
      include: {
        biometricConsent: true,
      },
    });
  }

  /**
   * Persists an encrypted biometric profile.
   */
  async create(
    data: Prisma.BiometricProfileUncheckedCreateInput,
    tx?: Prisma.TransactionClient
  ): Promise<BiometricProfile> {
    const client = tx ?? prisma;
    return client.biometricProfile.create({
      data,
    });
  }

  /**
   * Deactivates an existing profile during audited replacement.
   */
  async deactivate(
    _institutionId: string,
    id: string,
    tx?: Prisma.TransactionClient
  ): Promise<BiometricProfile> {
    const client = tx ?? prisma;
    return client.biometricProfile.update({
      where: {
        id,
      },
      data: {
        status: BiometricProfileStatus.INACTIVE,
      },
    });
  }

  /**
   * Marks a profile as deleted and records the timestamp.
   */
  async markDeleted(
    _institutionId: string,
    id: string,
    deletedAt: Date = new Date(),
    tx?: Prisma.TransactionClient
  ): Promise<BiometricProfile> {
    const client = tx ?? prisma;
    return client.biometricProfile.update({
      where: {
        id,
      },
      data: {
        status: BiometricProfileStatus.DELETED,
        deletedAt,
      },
    });
  }

  /**
   * Updates lastVerifiedAt timestamp after successful face verification.
   */
  async updateLastVerified(
    _institutionId: string,
    id: string,
    lastVerifiedAt: Date = new Date(),
    tx?: Prisma.TransactionClient
  ): Promise<BiometricProfile> {
    const client = tx ?? prisma;
    return client.biometricProfile.update({
      where: {
        id,
      },
      data: {
        lastVerifiedAt,
      },
    });
  }
}

export const biometricProfileRepository = new BiometricProfileRepository();

