import { UserTokenPayload } from '../lib/jwt';

export interface RequestContext {
  requestId: string;
  timestamp: Date;
  ipAddress?: string;
  userAgent?: string;
  institutionId?: string;
  membershipId?: string;
  roleCode?: string;
  permissions?: string[];
  isSuperAdmin: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: UserTokenPayload;
      context?: RequestContext;
      institutionId?: string;
    }
  }
}
