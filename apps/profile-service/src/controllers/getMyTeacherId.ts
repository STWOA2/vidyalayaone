import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getMyTeacherId(req: Request, res: Response): Promise<void> {
  try {
    const claims = req.claims;
    if (!claims) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const teacher = await prisma.teacher.findFirst({
      where: {
        userId: claims.sub,
        schoolId: claims.schoolId
      },
      select: {
        id: true,
        userId: true,
        schoolId: true,
        firstNameEn: true,
        lastNameEn: true,
        employeeId: true
      }
    });

    if (!teacher) {
      res.status(404).json({
        success: false,
        error: { message: 'Teacher profile not found for this user' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Teacher ID retrieved successfully',
      data: {
        teacherId: teacher.id,
        userId: teacher.userId,
        schoolId: teacher.schoolId,
        firstNameEn: teacher.firstNameEn,
        lastNameEn: teacher.lastNameEn,
        employeeId: teacher.employeeId
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Failed to fetch teacher ID', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while fetching teacher ID' },
      timestamp: new Date().toISOString()
    });
  }
}
