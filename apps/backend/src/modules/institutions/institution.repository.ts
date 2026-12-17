import { Prisma, RoleScope, MembershipStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { CreateInstitutionDto, UpdateInstitutionDto, InstitutionQueryDto } from './institution.validation';

export class InstitutionRepository {
  /**
   * Create institution and automatically provision default institutional roles with standard permissions.
   */
  async create(dto: CreateInstitutionDto) {
    const slug =
      dto.slug ||
      dto.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') + `-${Date.now().toString().slice(-4)}`;

    return prisma.$transaction(async (tx) => {
      // 1. Create institution
      const institution = await tx.institution.create({
        data: {
          name: dto.name,
          code: dto.code,
          slug,
          emailDomain: dto.emailDomain,
          logoUrl: dto.logoUrl || null,
          address: dto.address,
          city: dto.city,
          state: dto.state,
          country: dto.country || 'India',
          timezone: dto.timezone || 'Asia/Kolkata',
          isActive: true,
          settings: (dto.settings as any) || {
            default_geofence_radius: 35.0,
            default_session_duration_minutes: 45,
            attendance_threshold_percentage: 75.0,
            allowed_methods: ['BIOMETRIC_GPS', 'DYNAMIC_QR', 'MANUAL'],
          },
        },
      });

      // 2. Fetch available permissions from database catalog
      const allPermissions = await tx.permission.findMany();
      const permMap = new Map(allPermissions.map((p) => [p.code, p.id]));

      // 3. Define standard role definitions
      const adminPermCodes = [
        'INSTITUTION_READ', 'INSTITUTION_UPDATE', 'INSTITUTION_MANAGE_SETTINGS',
        'USER_CREATE', 'USER_READ', 'USER_UPDATE', 'USER_DELETE', 'USER_MANAGE_STATUS',
        'DEPARTMENT_MANAGE', 'PROGRAM_MANAGE', 'SEMESTER_MANAGE', 'SUBJECT_MANAGE', 'CLASSROOM_MANAGE', 'ENROLLMENT_MANAGE',
        'ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_RECORD_VERIFY', 'ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_READ_ALL',
        'REPORT_GENERATE', 'REPORT_VIEW_ANALYTICS', 'REPORT_EXPORT',
        'AUDIT_LOG_READ'
      ];

      const teacherPermCodes = [
        'USER_READ',
        'ATTENDANCE_SESSION_CREATE', 'ATTENDANCE_RECORD_SUBMIT', 'ATTENDANCE_RECORD_VERIFY',
        'ATTENDANCE_MANUAL_OVERRIDE', 'ATTENDANCE_READ_ALL',
        'REPORT_VIEW_ANALYTICS'
      ];

      const studentPermCodes = [
        'ATTENDANCE_RECORD_SUBMIT',
        'ATTENDANCE_READ_OWN',
        'REPORT_VIEW_ANALYTICS'
      ];

      const defaultRoles = [
        {
          code: 'INSTITUTION_ADMIN',
          name: 'Institution Administrator',
          description: `Primary administrative role for ${institution.name}`,
          scope: RoleScope.INSTITUTION,
          perms: adminPermCodes,
        },
        {
          code: 'TEACHER',
          name: 'Faculty Instructor',
          description: `Academic teaching faculty for ${institution.name}`,
          scope: RoleScope.INSTITUTION,
          perms: teacherPermCodes,
        },
        {
          code: 'STUDENT',
          name: 'Enrolled Student',
          description: `Enrolled student learner for ${institution.name}`,
          scope: RoleScope.INSTITUTION,
          perms: studentPermCodes,
        },
      ];

      // 4. Provision default roles and bind permissions
      for (const r of defaultRoles) {
        const createdRole = await tx.role.create({
          data: {
            institutionId: institution.id,
            code: r.code,
            name: r.name,
            description: r.description,
            scope: r.scope,
            isSystem: true,
          },
        });

        const rolePermData = r.perms
          .map((code) => permMap.get(code))
          .filter((id): id is string => Boolean(id))
          .map((permissionId) => ({
            roleId: createdRole.id,
            permissionId,
          }));

        if (rolePermData.length > 0) {
          await tx.rolePermission.createMany({
            data: rolePermData,
            skipDuplicates: true,
          });
        }
      }

      return institution;
    });
  }

  async findById(id: string) {
    return prisma.institution.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            memberships: true,
            departments: true,
            programs: true,
            classSections: true,
            classrooms: true,
            subjectOfferings: true,
            attendanceSessions: true,
          },
        },
      },
    });
  }

  async findByCode(code: string) {
    return prisma.institution.findUnique({
      where: { code },
    });
  }

  async findBySlug(slug: string) {
    return prisma.institution.findUnique({
      where: { slug },
    });
  }

  async findMany(query: InstitutionQueryDto) {
    const { page, limit, search, isActive } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.InstitutionWhereInput = {
      deletedAt: null,
      ...(isActive !== undefined && { isActive }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { code: { contains: search, mode: 'insensitive' } },
          { slug: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [total, items] = await Promise.all([
      prisma.institution.count({ where }),
      prisma.institution.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          _count: {
            select: {
              memberships: true,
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

  async update(id: string, dto: UpdateInstitutionDto) {
    return prisma.institution.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.emailDomain !== undefined && { emailDomain: dto.emailDomain || null }),
        ...(dto.logoUrl !== undefined && { logoUrl: dto.logoUrl || null }),
        ...(dto.address !== undefined && { address: dto.address || null }),
        ...(dto.city !== undefined && { city: dto.city || null }),
        ...(dto.state !== undefined && { state: dto.state || null }),
        ...(dto.country !== undefined && { country: dto.country }),
        ...(dto.timezone !== undefined && { timezone: dto.timezone }),
        ...(dto.settings !== undefined && { settings: dto.settings as any }),
      },
    });
  }

  async updateStatus(id: string, isActive: boolean) {
    return prisma.institution.update({
      where: { id },
      data: { isActive },
    });
  }

  async getStats(id: string) {
    const [
      activeMembers,
      pendingMembers,
      suspendedMembers,
      archivedMembers,
      totalDepartments,
      totalPrograms,
      totalClassSections,
      totalClassrooms,
      totalSubjectOfferings,
      totalSessions,
      totalAttendanceRecords,
    ] = await Promise.all([
      prisma.institutionMembership.count({ where: { institutionId: id, status: MembershipStatus.ACTIVE } }),
      prisma.institutionMembership.count({ where: { institutionId: id, status: MembershipStatus.PENDING } }),
      prisma.institutionMembership.count({ where: { institutionId: id, status: MembershipStatus.SUSPENDED } }),
      prisma.institutionMembership.count({ where: { institutionId: id, status: MembershipStatus.ARCHIVED } }),
      prisma.department.count({ where: { institutionId: id } }),
      prisma.program.count({ where: { institutionId: id } }),
      prisma.classSection.count({ where: { institutionId: id } }),
      prisma.classroom.count({ where: { institutionId: id } }),
      prisma.subjectOffering.count({ where: { institutionId: id } }),
      prisma.attendanceSession.count({ where: { institutionId: id } }),
      prisma.attendanceRecord.count({ where: { institutionId: id } }),
    ]);

    return {
      institutionId: id,
      memberships: {
        total: activeMembers + pendingMembers + suspendedMembers + archivedMembers,
        active: activeMembers,
        pending: pendingMembers,
        suspended: suspendedMembers,
        archived: archivedMembers,
      },
      academic: {
        departments: totalDepartments,
        programs: totalPrograms,
        classSections: totalClassSections,
        classrooms: totalClassrooms,
        subjectOfferings: totalSubjectOfferings,
      },
      attendance: {
        sessions: totalSessions,
        records: totalAttendanceRecords,
      },
    };
  }
}

export const institutionRepository = new InstitutionRepository();
