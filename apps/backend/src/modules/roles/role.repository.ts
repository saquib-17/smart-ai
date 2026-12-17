import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { RoleQueryDto } from './role.validation';

export class RoleRepository {
  async findAvailableRoles(institutionId: string, query?: RoleQueryDto) {
    const where: Prisma.RoleWhereInput = {
      OR: [
        { institutionId },
        { institutionId: null },
      ],
      ...(query?.scope && { scope: query.scope }),
      ...(query?.isSystem !== undefined && { isSystem: query.isSystem }),
    };

    return prisma.role.findMany({
      where,
      orderBy: [{ scope: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: {
            permissions: true,
            memberships: {
              where: { institutionId },
            },
          },
        },
      },
    });
  }

  async findById(id: string) {
    return prisma.role.findUnique({
      where: { id },
      include: {
        permissions: {
          include: {
            permission: true,
          },
        },
        _count: {
          select: {
            memberships: true,
          },
        },
      },
    });
  }

  async findAllPermissions() {
    return prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
    });
  }
}

export const roleRepository = new RoleRepository();
