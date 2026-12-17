import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { rejectStudentApplicationSchema } from '../validations/validationSchemas';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export const rejectStudentApplication = async (req: Request, res: Response) => {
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
    if (!claims) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!hasPermission(PERMISSIONS.ADMISSION.REJECT)) {
      res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions to reject student applications' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const validation = rejectStudentApplicationSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: {
          message: 'Validation failed',
          details: validation.error.issues
        },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const { reason } = validation.data;

    const student = await prisma.student.findFirst({
      where: {
        id,
        schoolId: claims.schoolId,
        status: 'PENDING'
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
        error: { message: 'Pending student application not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const updatedStudent = await prisma.student.update({
      where: { id },
      data: {
        status: 'REJECTED',
        metaData: {
          ...(student.metaData as any || {}),
          rejectionReason: reason,
          rejectedAt: new Date().toISOString(),
          rejectedBy: claims.sub
        }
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

    res.status(200).json({
      success: true,
      data: {
        student: updatedStudent,
        message: 'Student application rejected successfully'
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Failed to reject student application', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while rejecting student application' },
      timestamp: new Date().toISOString()
    });
  }
}
