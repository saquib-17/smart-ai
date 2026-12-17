import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import {
  UserSummary,
  MembershipSummary,
  AuthTokens,
  LoginResponseData,
  PortalRole,
} from '@/types/auth';
import {
  apiRequest,
  getStoredTokens,
  setStoredTokens,
  getStoredInstitutionId,
  setStoredInstitutionId,
  registerAuthExpiredHandler,
  ApiError,
} from '@/lib/api';

const STORAGE_KEY_USER = 'smartai_auth_user';
const STORAGE_KEY_ACTIVE_MEMBERSHIP = 'smartai_active_membership';

export interface RegisterPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
}

interface AuthContextType {
  user: UserSummary | null;
  tokens: AuthTokens | null;
  activeMembership: MembershipSummary | null;
  memberships: MembershipSummary[];
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string, institutionId?: string) => Promise<LoginResponseData>;
  register: (payload: RegisterPayload) => Promise<UserSummary>;
  logout: () => Promise<void>;
  switchInstitution: (institutionId: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  hasRole: (role: PortalRole) => boolean;
  hasPermission: (permissionCode: string) => boolean;
  defaultPortalPath: string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tokens, setTokensState] = useState<AuthTokens | null>(() => getStoredTokens());
  const [user, setUserState] = useState<UserSummary | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_USER);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [activeMembership, setActiveMembershipState] = useState<MembershipSummary | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ACTIVE_MEMBERSHIP);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [memberships, setMemberships] = useState<MembershipSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Persistence helpers
  const saveSession = useCallback(
    (
      newTokens: AuthTokens | null,
      newUser: UserSummary | null,
      newMembership: MembershipSummary | null,
      allMemberships: MembershipSummary[] = []
    ) => {
      setTokensState(newTokens);
      setStoredTokens(newTokens);

      setUserState(newUser);
      if (newUser) {
        localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(newUser));
      } else {
        localStorage.removeItem(STORAGE_KEY_USER);
      }

      setActiveMembershipState(newMembership);
      if (newMembership) {
        localStorage.setItem(STORAGE_KEY_ACTIVE_MEMBERSHIP, JSON.stringify(newMembership));
        setStoredInstitutionId(newMembership.institutionId);
      } else {
        localStorage.removeItem(STORAGE_KEY_ACTIVE_MEMBERSHIP);
        setStoredInstitutionId(null);
      }

      setMemberships(allMemberships);
    },
    []
  );

  const clearSession = useCallback(() => {
    saveSession(null, null, null, []);
  }, [saveSession]);

  // Handle global token expiration from API client
  useEffect(() => {
    registerAuthExpiredHandler(() => {
      clearSession();
    });
  }, [clearSession]);

  // Session validation on app mount
  const refreshUser = useCallback(async () => {
    const currentTokens = getStoredTokens();
    if (!currentTokens?.accessToken) {
      setIsLoading(false);
      return;
    }

    try {
      const data = await apiRequest<{ user: UserSummary; memberships: MembershipSummary[] }>('/auth/me');
      setUserState(data.user);
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(data.user));
      setMemberships(data.memberships);

      // Verify or update active membership context
      const storedInstId = getStoredInstitutionId();
      if (data.memberships.length > 0) {
        const matched = data.memberships.find((m) => m.institutionId === storedInstId) || data.memberships[0];
        setActiveMembershipState(matched);
        localStorage.setItem(STORAGE_KEY_ACTIVE_MEMBERSHIP, JSON.stringify(matched));
        setStoredInstitutionId(matched.institutionId);
      }
    } catch {
      // If /auth/me fails (e.g. invalid token), clear session cleanly
      clearSession();
    } finally {
      setIsLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Login implementation calling POST /api/v1/auth/login
  const login = useCallback(
    async (email: string, password: string, institutionId?: string): Promise<LoginResponseData> => {
      setIsLoading(true);
      setError(null);

      try {
        const result = await apiRequest<LoginResponseData>('/auth/login', {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({ email, password, institutionId }),
        });

        const active =
          result.activeMembership ||
          (result.memberships.length > 0 ? result.memberships[0] : null);

        saveSession(result.tokens, result.user, active ?? null, result.memberships);
        return result;
      } catch (err: unknown) {
        const msg = err instanceof ApiError ? err.message : 'Login failed. Please check credentials.';
        setError(msg);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [saveSession]
  );

  // Registration implementation calling POST /api/v1/auth/register
  const register = useCallback(async (payload: RegisterPayload): Promise<UserSummary> => {
    setIsLoading(true);
    setError(null);

    try {
      const userSummary = await apiRequest<UserSummary>('/auth/register', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify(payload),
      });
      return userSummary;
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Registration failed. Please try again.';
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Logout implementation calling POST /api/v1/auth/logout
  const logout = useCallback(async () => {
    const currentTokens = getStoredTokens();
    if (currentTokens?.refreshToken) {
      try {
        await apiRequest('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken: currentTokens.refreshToken }),
        });
      } catch {
        // Ignore network failure on logout; local session is always wiped
      }
    }
    clearSession();
  }, [clearSession]);

  // Switch Active Institution context
  const switchInstitution = useCallback(
    async (institutionId: string) => {
      const target = memberships.find((m) => m.institutionId === institutionId);
      if (target) {
        setActiveMembershipState(target);
        localStorage.setItem(STORAGE_KEY_ACTIVE_MEMBERSHIP, JSON.stringify(target));
        setStoredInstitutionId(target.institutionId);
      } else if (user?.isSuperAdmin) {
        setStoredInstitutionId(institutionId);
      }
    },
    [memberships, user]
  );

  // RBAC checks
  const hasRole = useCallback(
    (role: PortalRole): boolean => {
      if (!user) return false;
      if (role === 'SUPER_ADMIN') return Boolean(user.isSuperAdmin);

      const currentRoleCode = activeMembership?.roleCode;
      if (role === 'INSTITUTION_ADMIN') {
        return user.isSuperAdmin || currentRoleCode === 'INSTITUTION_ADMIN';
      }
      if (role === 'TEACHER') {
        return user.isSuperAdmin || currentRoleCode === 'TEACHER';
      }
      if (role === 'STUDENT') {
        return user.isSuperAdmin || currentRoleCode === 'STUDENT';
      }
      return false;
    },
    [user, activeMembership]
  );

  const hasPermission = useCallback(
    (permissionCode: string): boolean => {
      if (!user) return false;
      if (user.isSuperAdmin) return true;
      return Boolean(activeMembership?.permissions?.includes(permissionCode));
    },
    [user, activeMembership]
  );

  // Calculate default entry portal path
  const defaultPortalPath = useMemo((): string => {
    if (!user) return '/login';
    if (user.isSuperAdmin) return '/super-admin';
    const roleCode = activeMembership?.roleCode;
    if (roleCode === 'INSTITUTION_ADMIN') return '/institution';
    if (roleCode === 'TEACHER') return '/teacher';
    if (roleCode === 'STUDENT') return '/student';
    return '/';
  }, [user, activeMembership]);

  const value = useMemo(
    () => ({
      user,
      tokens,
      activeMembership,
      memberships,
      isAuthenticated: Boolean(user && tokens?.accessToken),
      isLoading,
      error,
      login,
      register,
      logout,
      switchInstitution,
      refreshUser,
      hasRole,
      hasPermission,
      defaultPortalPath,
    }),
    [
      user,
      tokens,
      activeMembership,
      memberships,
      isLoading,
      error,
      login,
      register,
      logout,
      switchInstitution,
      refreshUser,
      hasRole,
      hasPermission,
      defaultPortalPath,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
