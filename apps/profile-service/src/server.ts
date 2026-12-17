import app from './app';
import config from './config/config';
import DatabaseService from './services/database';
import { startOutboxRelay, stopOutboxRelay } from './services/outboxRelay';
import { logger } from '@vidyalayaone/logger';


const startServer = async (): Promise<void> => {
  try {
    await DatabaseService.connect();

    startOutboxRelay();

    const server = app.listen(config.server.port, () => {
      logger.info('Profile Service started', {
        port: config.server.port,
        env: config.server.nodeEnv,
      });
    });

    const gracefulShutdown = (signal: string) => {
      logger.info('Shutdown signal received', { signal });
      stopOutboxRelay();
      server.close(async () => {
        await DatabaseService.disconnect();
        logger.info('Server closed successfully');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  } catch (error) {
    logger.error('Failed to start server', { error });
    process.exit(1);
  }
};

startServer();
