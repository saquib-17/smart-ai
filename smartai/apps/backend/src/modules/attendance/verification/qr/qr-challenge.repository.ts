import { PrismaClient, Prisma, QrChallenge, QrChallengeStatus } from '@prisma/client';
import { prisma as defaultPrisma } from '../../../../lib/prisma';

export class QrChallengeRepository {
  constructor(private prisma: PrismaClient = defaultPrisma) {}

  async create(
    data: {
      institutionId: string;
      attendanceSessionId: string;
      nonceHash: string;
      expiresAt: Date;
    },
    tx?: Prisma.TransactionClient
  ): Promise<QrChallenge> {
    const client = tx || this.prisma;
    return client.qrChallenge.create({
      data: {
        institutionId: data.institutionId,
        attendanceSessionId: data.attendanceSessionId,
        nonceHash: data.nonceHash,
        expiresAt: data.expiresAt,
        status: QrChallengeStatus.ACTIVE,
      },
    });
  }

  async findById(
    institutionId: string,
    id: string,
    tx?: Prisma.TransactionClient
  ): Promise<QrChallenge | null> {
    const client = tx || this.prisma;
    return client.qrChallenge.findFirst({
      where: {
        id,
        institutionId,
      },
    });
  }

  async findByNonceHash(
    institutionId: string,
    attendanceSessionId: string,
    nonceHash: string,
    tx?: Prisma.TransactionClient
  ): Promise<QrChallenge | null> {
    const client = tx || this.prisma;
    return client.qrChallenge.findFirst({
      where: {
        institutionId,
        attendanceSessionId,
        nonceHash,
      },
    });
  }

  /**
   * Atomically consumes a challenge if and only if it is ACTIVE and not expired.
   * Returns true if successfully consumed, false if already consumed, expired, or revoked.
   */
  async consumeAtomic(
    institutionId: string,
    id: string,
    tx?: Prisma.TransactionClient
  ): Promise<boolean> {
    const client = tx || this.prisma;
    const result = await client.qrChallenge.updateMany({
      where: {
        id,
        institutionId,
        status: QrChallengeStatus.ACTIVE,
        expiresAt: {
          gt: new Date(),
        },
      },
      data: {
        status: QrChallengeStatus.CONSUMED,
        consumedAt: new Date(),
      },
    });

    return result.count > 0;
  }

  async revoke(
    institutionId: string,
    id: string,
    tx?: Prisma.TransactionClient
  ): Promise<QrChallenge> {
    const client = tx || this.prisma;
    return client.qrChallenge.update({
      where: {
        id,
        institutionId,
      },
      data: {
        status: QrChallengeStatus.REVOKED,
      },
    });
  }

  async listBySession(
    institutionId: string,
    attendanceSessionId: string,
    params: { page: number; limit: number; status?: QrChallengeStatus },
    tx?: Prisma.TransactionClient
  ): Promise<{ data: QrChallenge[]; total: number; page: number; limit: number; totalPages: number }> {
    const client = tx || this.prisma;
    const skip = (params.page - 1) * params.limit;

    const where: Prisma.QrChallengeWhereInput = {
      institutionId,
      attendanceSessionId,
      ...(params.status ? { status: params.status } : {}),
    };

    const [total, data] = await Promise.all([
      client.qrChallenge.count({ where }),
      client.qrChallenge.findMany({
        where,
        skip,
        take: params.limit,
        orderBy: { issuedAt: 'desc' },
      }),
    ]);

    return {
      data,
      total,
      page: params.page,
      limit: params.limit,
      totalPages: Math.ceil(total / params.limit) || 1,
    };
  }

  async expireOldChallenges(attendanceSessionId: string): Promise<number> {
    const result = await this.prisma.qrChallenge.updateMany({
      where: {
        attendanceSessionId,
        status: QrChallengeStatus.ACTIVE,
        expiresAt: {
          lte: new Date(),
        },
      },
      data: {
        status: QrChallengeStatus.EXPIRED,
      },
    });
    return result.count;
  }
}

export const qrChallengeRepository = new QrChallengeRepository();
