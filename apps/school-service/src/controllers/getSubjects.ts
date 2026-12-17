import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getSubjects(req: Request, res: Response): Promise<void> {
  try {
    const claims = req.claims!;
    const schoolId = claims.schoolId;

    if (!schoolId) {
      res.status(400).json({
        success: false,
        error: { message: 'School ID is required from context' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!hasPermission(PERMISSIONS.SUBJECT.VIEW)) {
      res.status(403).json({
        success: false,
        error: { message: 'You do not have permission to view subjects' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const school = await prisma.school.findUnique({
      where: { id: schoolId },
      select: { id: true, name: true }
    });

    if (!school) {
      res.status(404).json({
        success: false,
        error: { message: 'School not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const schoolSubjects = await prisma.subject.findMany({
      where: {
        classes: { some: { schoolId } }
      },
      select: {
        id: true,
        name: true,
        code: true,
        description: true,
        createdAt: true,
        updatedAt: true
      },
      orderBy: [{ name: 'asc' }]
    });

    res.status(200).json({
      success: true,
      data: {
        school: { id: school.id, name: school.name },
        subjects: schoolSubjects,
        totalSubjects: schoolSubjects.length
      },
      message: 'Subjects retrieved successfully',
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Error fetching subjects', { error });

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
      error: { message: 'Internal server error occurred while fetching subjects' },
      timestamp: new Date().toISOString()
    });
  }
}
