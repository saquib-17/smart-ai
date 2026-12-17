import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { requestContext } from './middleware/request-context';
import { healthRoutes } from './modules/health/health.routes';
import { authRoutes } from './modules/auth/auth.routes';
import { userRoutes } from './modules/users/users.routes';
import { academicRoutes } from './modules/academic/academic.routes';
import { academicRelationshipsRoutes } from './modules/academic-relationships/academic-relationships.routes';
import { attendanceRoutes } from './modules/attendance/attendance.routes';
import { biometricRoutes } from './modules/biometrics/biometrics.routes';
import { notificationRoutes } from './modules/notifications/notification.routes';
import { correctionRoutes } from './modules/attendance-corrections/correction.routes';
import { auditRoutes } from './modules/audit/audit.routes';
import { institutionRoutes } from './modules/institutions/institution.routes';
import { membershipRoutes } from './modules/memberships/membership.routes';
import { roleRoutes } from './modules/roles/role.routes';

export const createApp = (): Application => {
  const app: Application = express();

  // 1. Security & Core Middleware
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-institution-id', 'x-request-id'],
    })
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // 2. Telemetry, Context & Request Logging
  app.use(requestContext);
  app.use(requestLogger);

  // 3. API Version 1 Routes
  const apiV1Router = express.Router();
  apiV1Router.use('/health', healthRoutes);
  apiV1Router.use('/auth', authRoutes);
  apiV1Router.use('/users', userRoutes);
  apiV1Router.use(academicRoutes);
  apiV1Router.use(academicRelationshipsRoutes);
  apiV1Router.use(attendanceRoutes);
  apiV1Router.use('/biometrics', biometricRoutes);
  apiV1Router.use('/notifications', notificationRoutes);
  apiV1Router.use('/attendance-corrections', correctionRoutes);
  apiV1Router.use('/audit-logs', auditRoutes);
  apiV1Router.use('/institutions', institutionRoutes);
  apiV1Router.use('/memberships', membershipRoutes);
  apiV1Router.use('/roles', roleRoutes);

  app.use('/api/v1', apiV1Router);

  // Backward compatibility alias for legacy /api/health and /health
  app.use('/api/health', healthRoutes);
  app.use('/health', healthRoutes);

  // 4. 404 Route Handler
  app.use((req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      message: `Route not found: ${req.method} ${req.originalUrl}`,
      requestId: req.context?.requestId,
    });
  });

  // 5. Centralized Error Handling
  app.use(errorHandler);

  return app;
};

export default createApp;
