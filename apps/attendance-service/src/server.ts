import app from './app';
import config from './config/config';
import DatabaseService from './services/database';
import { logger } from '@vidyalayaone/logger';

const startServer = async (): Promise<void> => {
  try {
    await DatabaseService.connect();

    const server = app.listen(config.server.port, () => {
      logger.info('attendance-service started', { port: config.server.port, env: config.server.nodeEnv });
    });

    const gracefulShutdown = async (signal: string) => {
      logger.info('shutting down', { signal });

      server.close(async () => {
        try {
          await DatabaseService.disconnect();
          logger.info('shutdown complete');
          process.exit(0);
        } catch (error) {
          logger.error('error during shutdown', { err: error });
          process.exit(1);
        }
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  } catch (error) {
    logger.error('failed to start server', { err: error });
    process.exit(1);
  }
};

startServer();
