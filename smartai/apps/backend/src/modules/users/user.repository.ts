import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { UserQueryDto, UpdateUserProfileDto } from './user.validation';

export const SAFE_USER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  avatarUrl: true,
  isSuperAdmin: true,
  isEmailVerified: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class UserRepository {
  /**
   * Find users having membership in an institution with search, role, and status filters.
   */
  async findUsersByInstitution(institutionId: string, query: UserQueryDto) {
    const { page, limit, search, roleId, roleCode, status } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      memberships: {
        some: {
          institutionId,
          ...(status && { status }),
          ...(roleId && { roleId }),
          ...(roleCode && { role: { code: roleCode } }),
        },
      },
      ...(search && {
        OR: [
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
        select: {
          ...SAFE_USER_SELECT,
          memberships: {
            where: { institutionId },
            select: {
              id: true,
              memberNumber: true,
              status: true,
              joinedAt: true,
              role: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  scope: true,
                },
              },
            },
          },
        },
      }),
    ]);

    return {
      items: users,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Find single user by ID with safe field selection.
   */
  async findById(id: string, institutionId?: string) {
    return prisma.user.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      select: {
        ...SAFE_USER_SELECT,
        memberships: {
          where: institutionId ? { institutionId } : undefined,
          select: {
            id: true,
            institutionId: true,
            memberNumber: true,
            status: true,
            joinedAt: true,
            institution: {
              select: {
                id: true,
                name: true,
                code: true,
                slug: true,
                isActive: true,
              },
            },
            role: {
              select: {
                id: true,
                code: true,
                name: true,
                scope: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * Find user memberships with institution and role details.
   */
  async findMembershipsByUserId(userId: string, institutionId?: string) {
    return prisma.institutionMembership.findMany({
      where: {
        userId,
        ...(institutionId && { institutionId }),
      },
      select: {
        id: true,
        institutionId: true,
        memberNumber: true,
        status: true,
        joinedAt: true,
        createdAt: true,
        updatedAt: true,
        institution: {
          select: {
            id: true,
            name: true,
            code: true,
            slug: true,
            isActive: true,
          },
        },
        role: {
          select: {
            id: true,
            code: true,
            name: true,
            scope: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Update permitted profile fields.
   */
  async updateProfile(id: string, dto: UpdateUserProfileDto) {
    return prisma.user.update({
      where: { id },
      data: {
        ...(dto.firstName !== undefined && { firstName: dto.firstName }),
        ...(dto.lastName !== undefined && { lastName: dto.lastName }),
        ...(dto.phone !== undefined && { phone: dto.phone || null }),
        ...(dto.avatarUrl !== undefined && { avatarUrl: dto.avatarUrl || null }),
      },
      select: SAFE_USER_SELECT,
    });
  }
}

export const userRepository = new UserRepository();
