import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { logger } from '@noviq/logger';

const { prisma } = DatabaseService;

// DELETE /subjects/global/:subjectId — remove a subject that no school's class uses (platform admins only)
export async function deleteGlobalSubject(req: Request, res: Response): Promise<void> {
  try {
    if (!hasPermission(PERMISSIONS.SUBJECT.MANAGE_GLOBAL)) {
      res.status(403).json({
        success: false,
        error: { message: 'Only platform administrators can delete global subjects' },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const { subjectId } = req.params;
    // _count runs across all schools: the subject list is shared, so any use blocks deletion.
    const subject = await prisma.subject.findUnique({
      where: { id: subjectId },
      select: { id: true, name: true, _count: { select: { classes: true } } },
    });
    if (!subject) {
      res.status(404).json({
        success: false,
        error: { message: 'Subject not found' },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (subject._count.classes > 0) {
      res.status(409).json({
        success: false,
        error: {
          message: `"${subject.name}" is assigned to ${subject._count.classes} class(es) and cannot be deleted`,
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    await prisma.subject.delete({ where: { id: subjectId } });

    logger.info('Global subject deleted', { subjectId, name: subject.name });
    res.status(200).json({
      success: true,
      data: { id: subjectId },
      message: 'Subject deleted successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    logger.error('Error deleting global subject', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while deleting subject' },
      timestamp: new Date().toISOString(),
    });
  }
}
