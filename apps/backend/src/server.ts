import { createApp } from './app';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/database';
import { logger } from './lib/logger';

const app = createApp();

const startServer = async () => {
  try {
    // 1. Establish database connection
    await connectDatabase();
    logger.info('Database connection established successfully');

    // 2. Start HTTP listener
    const server = app.listen(env.PORT, () => {
      logger.info(`🚀 SmartAI 2.0 Backend running on port ${env.PORT} [${env.NODE_ENV}]`);
      logger.info(`📡 Health Check: http://localhost:${env.PORT}/api/v1/health`);
    });

    // 3. Graceful shutdown handler
    const gracefulShutdown = async (signal: string) => {
      logger.info(`Received ${signal}. Shutting down gracefully...`);

      server.close(async () => {
        logger.info('HTTP server closed.');
        try {
          await disconnectDatabase();
          logger.info('Database connection closed.');
          process.exit(0);
        } catch (err) {
          logger.error('Error during database disconnection', err);
          process.exit(1);
        }
      });

      // Force termination if graceful cleanup times out
      setTimeout(() => {
        logger.error('Force shutdown triggered after 10s timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (error) {
    logger.error('Fatal error during application startup', error);
    process.exit(1);
  }
};

startServer();
