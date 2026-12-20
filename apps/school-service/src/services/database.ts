import { PrismaClient } from '../generated/client';
import { tenantExtension } from '@noviq/tenant-extension';
import { logger } from '@noviq/logger';
import config from '../config/config';

function createExtendedClient() {
  const base = new PrismaClient({
    log: config.server.nodeEnv === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

  return base.$extends(
    tenantExtension({
      scoped: ['Class', 'FeeStructure', 'Timetable'],
      // FeeStructureItem and TimetableEntry have no schoolId: they are only reached through their (scoped) parent.
      global: ['School', 'Subject', 'FeeStructureItem', 'TimetableEntry'],
      entityScoped: ['Section'],
    }),
  );
}

export type ExtendedPrismaClient = ReturnType<typeof createExtendedClient>;

class DatabaseService {
  private static instance: DatabaseService;
  public prisma: ExtendedPrismaClient;

  private constructor() {
    this.prisma = createExtendedClient();
  }

  public static getInstance(): DatabaseService {
    if (!DatabaseService.instance) {
      DatabaseService.instance = new DatabaseService();
    }
    return DatabaseService.instance;
  }

  public async connect(): Promise<void> {
    try {
      await (this.prisma as any).$connect();
      logger.info('School database connected');
    } catch (error) {
      logger.error('School database connection failed', { error });
      throw error;
    }
  }

  public async disconnect(): Promise<void> {
    try {
      await (this.prisma as any).$disconnect();
      logger.info('School database disconnected');
    } catch (error) {
      logger.error('School database disconnection failed', { error });
      throw error;
    }
  }

  public async healthCheck(): Promise<boolean> {
    try {
      await (this.prisma as any).$queryRaw`SELECT 1`;
      return true;
    } catch (error) {
      logger.error('School database health check failed', { error });
      return false;
    }
  }
}

export default DatabaseService.getInstance();
