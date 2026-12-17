import { Prisma, MembershipStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { MembershipQueryDto } from './membership.validation';
import { SAFE_USER_SELECT } from '../users/user.repository';

export class MembershipRepository {
  async create(data: {
    institutionId: string;
    userId: string;
    roleId: string;
    memberNumber?: string | null;
    status: MembershipStatus;
  }, tx?: Prisma.TransactionClient) {
    const client = tx || prisma;
    return client.institutionMembership.create({
      data: {
        institutionId: data.institutionId,
        userId: data.userId,
        roleId: data.roleId,
        memberNumber: data.memberNumber || null,
        status: data.status,
      },
      include: {
        user: { select: SAFE_USER_SELECT },
        role: {
          select: {
            id: true,
            code: true,
            name: true,
            scope: true,
          },
        },
        institution: {
          select: {
            id: true,
            name: true,
            code: true,
            slug: true,
            isActive: true,
          },
        },
      },
    });
  }

  async findById(id: string) {
    return prisma.institutionMembership.findUnique({
      where: { id },
      include: {
        user: { select: SAFE_USER_SELECT },
        role: {
          select: {
            id: true,
            code: true,
            name: true,
            scope: true,
            permissions: {
              select: {
                permission: {
                  select: {
                    id: true,
                    code: true,
                    module: true,
                    description: true,
                  },
                },
              },
            },
          },
        },
        institution: {
          select: {
            id: true,
            name: true,
            code: true,
            slug: true,
            isActive: true,
          },
        },
      },
    });
  }

  async findByInstitutionAndUser(institutionId: string, userId: string) {
    return prisma.institutionMembership.findFirst({
      where: { institutionId, userId },
      include: {
        user: { select: SAFE_USER_SELECT },
        role: true,
      },
    });
  }

  async findMany(institutionId: string, query: MembershipQueryDto) {
    const { page, limit, roleId, status, search } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.InstitutionMembershipWhereInput = {
      institutionId,
      ...(roleId && { roleId }),
      ...(status && { status }),
      ...(search && {
        OR: [
          { memberNumber: { contains: search, mode: 'insensitive' } },
          { user: { firstName: { contains: search, mode: 'insensitive' } } },
          { user: { lastName: { contains: search, mode: 'insensitive' } } },
          { user: { email: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    };

    const [total, items] = await Promise.all([
      prisma.institutionMembership.count({ where }),
      prisma.institutionMembership.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: SAFE_USER_SELECT },
          role: {
            select: {
              id: true,
              code: true,
              name: true,
              scope: true,
            },
          },
        },
      }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async updateStatus(id: string, status: MembershipStatus, tx?: Prisma.TransactionClient) {
    const client = tx || prisma;
    return client.institutionMembership.update({
      where: { id },
      data: { status },
      include: {
        user: { select: SAFE_USER_SELECT },
        role: {
          select: {
            id: true,
            code: true,
            name: true,
            scope: true,
          },
        },
      },
    });
  }

  async updateRole(id: string, roleId: string, tx?: Prisma.TransactionClient) {
    const client = tx || prisma;
    return client.institutionMembership.update({
      where: { id },
      data: { roleId },
      include: {
        user: { select: SAFE_USER_SELECT },
        role: {
          select: {
            id: true,
            code: true,
            name: true,
            scope: true,
          },
        },
      },
    });
  }

  /**
   * Concurrently lock and count all active administrator memberships in an institution.
   */
  async lockAndCountActiveAdmins(institutionId: string, tx: Prisma.TransactionClient): Promise<number> {
    const rows: any[] = await tx.$queryRawUnsafe(
      `SELECT m.id FROM institution_memberships m
       JOIN roles r ON m.role_id = r.id
       WHERE m.institution_id = $1::uuid
       AND (r.code = 'INSTITUTION_ADMIN' OR r.code = 'SUPER_ADMIN')
       AND m.status = 'ACTIVE'::membership_status
       FOR UPDATE OF m`,
      institutionId
    );
    return rows.length;
  }
}

export const membershipRepository = new MembershipRepository();
