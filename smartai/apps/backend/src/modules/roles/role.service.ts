import { AppError } from '../../middleware/errorHandler';
import { roleRepository } from './role.repository';
import { RoleQueryDto } from './role.validation';
import { AdminUserContext } from '../institutions/institution.service';

export class RoleService {
  /**
   * List available roles for an institution (institution-scoped roles + applicable global roles).
   */
  async listRoles(
    institutionId: string,
    query: RoleQueryDto,
    context: AdminUserContext
  ) {
    if (!context.isSuperAdmin && context.institutionId !== institutionId) {
      throw AppError.forbidden('Access denied: Cannot query roles for another institution', 'ACCESS_DENIED');
    }

    return roleRepository.findAvailableRoles(institutionId, query);
  }

  /**
   * View details of a specific role.
   */
  async getRole(
    roleId: string,
    institutionId: string | undefined,
    context: AdminUserContext
  ) {
    const role = await roleRepository.findById(roleId);
    if (!role) {
      throw AppError.notFound('Role not found', 'ROLE_NOT_FOUND');
    }

    // Tenant check: If role is institution-specific, must match caller's institution
    if (
      role.institutionId !== null &&
      !context.isSuperAdmin &&
      role.institutionId !== institutionId &&
      role.institutionId !== context.institutionId
    ) {
      throw AppError.forbidden('Access denied: Role belongs to another institution', 'ACCESS_DENIED');
    }

    return {
      id: role.id,
      code: role.code,
      name: role.name,
      description: role.description,
      scope: role.scope,
      isSystem: role.isSystem,
      institutionId: role.institutionId,
      permissions: role.permissions.map((rp) => ({
        id: rp.permission.id,
        code: rp.permission.code,
        module: rp.permission.module,
        description: rp.permission.description,
      })),
      memberCount: role._count.memberships,
    };
  }

  /**
   * Retrieve all available system permissions in the platform.
   */
  async listPermissions(_context: AdminUserContext) {
    return roleRepository.findAllPermissions();
  }
}

export const roleService = new RoleService();
