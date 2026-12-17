import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';

export const requestContext = (req: Request, res: Response, next: NextFunction): void => {
  const requestId = (req.headers['x-request-id'] as string) || crypto.randomUUID();

  // Attach request ID to response headers for distributed tracing
  res.setHeader('x-request-id', requestId);

  req.context = {
    requestId,
    timestamp: new Date(),
    ipAddress: req.ip || req.socket.remoteAddress,
    userAgent: req.headers['user-agent'],
    isSuperAdmin: false,
  };

  next();
};

export default requestContext;
