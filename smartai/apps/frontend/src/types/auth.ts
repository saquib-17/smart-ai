export type PortalRole = 'SUPER_ADMIN' | 'INSTITUTION_ADMIN' | 'TEACHER' | 'STUDENT';

export interface UserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  isSuperAdmin: boolean;
  avatarUrl?: string | null;
  phone?: string | null;
  createdAt?: string;
}

export interface MembershipSummary {
  id: string;
  institutionId: string;
  institutionName: string;
  institutionCode: string;
  memberNumber?: string | null;
  roleId: string;
  roleCode: string; // e.g. 'INSTITUTION_ADMIN', 'TEACHER', 'STUDENT'
  roleName: string;
  roleScope: 'GLOBAL' | 'INSTITUTION';
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'ARCHIVED';
  permissions: string[];
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
}

export interface LoginResponseData {
  tokens: AuthTokens;
  user: UserSummary;
  activeMembership?: MembershipSummary;
  memberships: MembershipSummary[];
}

export interface AuthState {
  user: UserSummary | null;
  tokens: AuthTokens | null;
  activeMembership: MembershipSummary | null;
  memberships: MembershipSummary[];
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}
