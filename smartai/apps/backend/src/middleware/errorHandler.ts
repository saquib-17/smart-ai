import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';
import { env } from '../config/env';
import { logger } from '../lib/logger';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly code?: string;

  constructor(message: string, statusCode = 500, isOperational = true, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message: string, code?: string): AppError {
    return new AppError(message, 400, true, code);
  }

  static unauthorized(message: string = 'Unauthorized', code?: string): AppError {
    return new AppError(message, 401, true, code);
  }

  static forbidden(message: string = 'Forbidden', code?: string): AppError {
    return new AppError(message, 403, true, code);
  }

  static notFound(message: string = 'Resource not found', code?: string): AppError {
    return new AppError(message, 404, true, code);
  }

  static conflict(message: string, code?: string): AppError {
    return new AppError(message, 409, true, code);
  }

  static tooManyRequests(message: string = 'Too many requests', code?: string): AppError {
    return new AppError(message, 429, true, code);
  }

  static internal(message: string = 'Internal server error', code?: string): AppError {
    return new AppError(message, 500, false, code);
  }
}

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const requestId = req.context?.requestId;

  // 1. Zod Validation Errors
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
      requestId,
    });
    return;
  }

  // 2. JWT Authentication Errors
  if (err instanceof TokenExpiredError) {
    res.status(401).json({
      success: false,
      message: 'Authentication token has expired',
      requestId,
    });
    return;
  }

  if (err instanceof JsonWebTokenError) {
    res.status(401).json({
      success: false,
      message: 'Invalid authentication token',
      requestId,
    });
    return;
  }

  // 3. Custom Application Errors
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.code && { code: err.code }),
      requestId,
      ...(env.NODE_ENV === 'development' && { stack: err.stack }),
    });
    return;
  }

  // 4. Unhandled Server Errors
  logger.error('Unhandled Server Exception', err, { requestId, url: req.originalUrl, method: req.method });

  res.status(500).json({
    success: false,
    message: env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
    requestId,
    ...(env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

export default errorHandler;
