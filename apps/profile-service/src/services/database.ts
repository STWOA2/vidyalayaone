import { PrismaClient } from '../generated/client';
import { tenantExtension } from '@vidyalayaone/tenant-extension';
import { logger } from '@vidyalayaone/logger';
import config from '../config/config';

const basePrisma = new PrismaClient({
  log: config.server.nodeEnv === 'development' ? ['query', 'error', 'warn'] : ['error'],
});

const prisma = basePrisma.$extends(
  tenantExtension({
    scoped: ['StudentEnrollment', 'StudentGuardian', 'Document', 'Guardian'],
    global: ['Student', 'Teacher', 'OutboxEvent', 'InboxEvent'],
    entityScoped: [],
  }),
);

export type ExtendedPrismaClient = typeof prisma;

class DatabaseService {
  private static instance: DatabaseService;
  public prisma: ExtendedPrismaClient;

  private constructor() {
    this.prisma = prisma;
  }

  public static getInstance(): DatabaseService {
    if (!DatabaseService.instance) {
      DatabaseService.instance = new DatabaseService();
    }
    return DatabaseService.instance;
  }

  public async connect(): Promise<void> {
    try {
      await basePrisma.$connect();
      logger.info('Profile database connected');
    } catch (error) {
      logger.error('Profile database connection failed', { error });
      throw error;
    }
  }

  public async disconnect(): Promise<void> {
    try {
      await basePrisma.$disconnect();
      logger.info('Profile database disconnected');
    } catch (error) {
      logger.error('Profile database disconnection failed', { error });
      throw error;
    }
  }

  public async healthCheck(): Promise<boolean> {
    try {
      await basePrisma.$queryRaw`SELECT 1`;
      return true;
    } catch (error) {
      logger.error('Profile database health check failed', { error });
      return false;
    }
  }
}

const databaseService = DatabaseService.getInstance();
export default databaseService;
