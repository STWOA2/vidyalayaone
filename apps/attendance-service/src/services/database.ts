import { PrismaClient } from '../generated/client';
import { tenantExtension } from '@vidyalayaone/tenant-extension';
import { logger } from '@vidyalayaone/logger';

class DatabaseService {
  private static instance: DatabaseService;
  public prisma;

  private constructor() {
    const base = new PrismaClient({
      log: [
        { emit: 'event', level: 'warn' },
        { emit: 'event', level: 'error' },
      ],
    });

    base.$on('warn', (e: any) => logger.warn('prisma warning', { message: e.message }));
    base.$on('error', (e: any) => logger.error('prisma error', { message: e.message }));

    this.prisma = base.$extends(
      tenantExtension({
        scoped: ['StudentAttendance', 'TeacherAttendance', 'AttendanceSettings'],
        global: [],
        entityScoped: [],
      }),
    );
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
      logger.info('database connected');
    } catch (error) {
      logger.error('database connection failed', { err: error });
      throw error;
    }
  }

  public async disconnect(): Promise<void> {
    try {
      await (this.prisma as any).$disconnect();
      logger.info('database disconnected');
    } catch (error) {
      logger.error('database disconnection failed', { err: error });
      throw error;
    }
  }

  public async healthCheck(): Promise<boolean> {
    try {
      await (this.prisma as any).$queryRaw`SELECT 1`;
      return true;
    } catch (error) {
      logger.error('database health check failed', { err: error });
      return false;
    }
  }
}

export default DatabaseService.getInstance();
