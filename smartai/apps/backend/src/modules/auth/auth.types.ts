import { UserStatus, MembershipStatus, RoleScope } from '@prisma/client';

export interface UserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: UserStatus;
  isSuperAdmin: boolean;
  avatarUrl?: string | null;
  phone?: string | null;
  createdAt: Date;
}

export interface MembershipSummary {
  id: string;
  institutionId: string;
  institutionName: string;
  institutionCode: string;
  memberNumber?: string | null;
  roleId: string;
  roleCode: string;
  roleName: string;
  roleScope: RoleScope;
  status: MembershipStatus;
  permissions: string[];
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
}

export interface LoginResponse {
  tokens: AuthTokens;
  user: UserSummary;
  activeMembership?: MembershipSummary;
  memberships: MembershipSummary[];
}

export interface RegisterResponse {
  user: UserSummary;
  message: string;
}
