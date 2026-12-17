import app from './app';
import config from './config/config';
import DatabaseService from './services/database';
import { logger } from '@vidyalayaone/logger';

const startServer = async (): Promise<void> => {
  try {
    await DatabaseService.connect();

    const server = app.listen(config.server.port, () => {
      logger.info('School service started', {
        port: config.server.port,
        env: config.server.nodeEnv,
      });
    });

    const gracefulShutdown = (signal: string) => {
      logger.info('Shutting down school service', { signal });
      server.close(async () => {
        await DatabaseService.disconnect();
        logger.info('School service stopped');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (error) {
    logger.error('Failed to start school service', { error });
    process.exit(1);
  }
};

startServer();
