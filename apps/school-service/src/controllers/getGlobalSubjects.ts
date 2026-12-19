import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { logger } from '@noviq/logger';
import { PERMISSIONS, hasPermission } from '@noviq/common-utils';

const { prisma } = DatabaseService;

export async function getGlobalSubjects(req: Request, res: Response): Promise<void> {
  try {
    // Platform admins also get how many classes (across all schools) use each subject,
    // so the admin page can tell which subjects are safe to delete.
    const includeUsage = hasPermission(PERMISSIONS.SUBJECT.MANAGE_GLOBAL);
    const rows = await prisma.subject.findMany({
      select: {
        id: true,
        name: true,
        code: true,
        description: true,
        ...(includeUsage && { _count: { select: { classes: true } } }),
      },
      orderBy: [{ name: 'asc' }]
    });
    const globalSubjects = rows.map(({ _count, ...subject }: any) =>
      includeUsage ? { ...subject, classCount: _count?.classes ?? 0 } : subject,
    );

    res.status(200).json({
      success: true,
      data: {
        subjects: globalSubjects,
        totalSubjects: globalSubjects.length
      },
      message: 'Global subjects retrieved successfully',
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Error fetching global subjects', { error });

    if (error.code && error.code.startsWith('P')) {
      res.status(400).json({
        success: false,
        error: { message: 'Database error occurred', details: error.message },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: { message: 'Internal server error occurred while fetching global subjects' },
      timestamp: new Date().toISOString()
    });
  }
}
