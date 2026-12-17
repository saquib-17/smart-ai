import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../lib/jwt';
import { AppError } from './errorHandler';

export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication token required', 401);
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    throw new AppError('Authentication token required', 401);
  }

  try {
    const decoded = verifyAccessToken(token);
    req.user = decoded;

    if (req.context) {
      req.context.isSuperAdmin = decoded.isSuperAdmin;
      if (decoded.institutionId) req.context.institutionId = decoded.institutionId;
      if (decoded.membershipId) req.context.membershipId = decoded.membershipId;
      if (decoded.roleCode) req.context.roleCode = decoded.roleCode;
      if (decoded.permissions) req.context.permissions = decoded.permissions;
    }

    if (decoded.institutionId) {
      req.institutionId = decoded.institutionId;
    }

    next();
  } catch (error) {
    next(error);
  }
};

export default authenticate;
