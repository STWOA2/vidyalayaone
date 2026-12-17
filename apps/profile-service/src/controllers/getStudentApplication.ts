import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export const getStudentApplication = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (!id) {
      res.status(400).json({
        success: false,
        error: { message: 'Student ID is required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const claims = req.claims;
    if (!claims || !claims.schoolId) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication with school context required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const schoolId = claims.schoolId;

    if (!hasPermission(PERMISSIONS.ADMISSION.VIEW)) {
      res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions to view student applications' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Find the student application
    const student = await prisma.student.findFirst({
      where: {
        id,
        schoolId
      },
      include: {
        guardians: {
          include: {
            guardian: true
          }
        },
        enrollments: true,
        documents: true
      }
    });

    if (!student) {
      res.status(404).json({
        success: false,
        error: { message: 'Student application not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        student
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Error fetching student application', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while fetching student application' },
      timestamp: new Date().toISOString()
    });
  }
}
