import { Request, Response } from 'express';
import DatabaseService from "../../services/database";
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getTeacherDetails(req: Request, res: Response): Promise<void> {
  try {
    const { teacherId } = req.params;

    if (!teacherId) {
      res.status(400).json({
        success: false,
        error: { message: 'Teacher ID is required' },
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

    const teacher = await prisma.teacher.findUnique({
      where: { id: teacherId },
      select: {
        id: true,
        firstNameEn: true,
        lastNameEn: true,
        firstNameAr: true,
        lastNameAr: true,
        employeeId: true,
        schoolId: true,
        gender: true,
        joiningDate: true,
        subjectIds: true,
        metaData: true
      }
    });

    if (!teacher) {
      res.status(404).json({
        success: false,
        error: { message: 'Teacher not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        teacher: {
          id: teacher.id,
          firstNameEn: teacher.firstNameEn,
          lastNameEn: teacher.lastNameEn,
          firstNameAr: teacher.firstNameAr,
          lastNameAr: teacher.lastNameAr,
          fullName: `${teacher.firstNameEn} ${teacher.lastNameEn}`,
          employeeId: teacher.employeeId,
          schoolId: teacher.schoolId,
          gender: teacher.gender,
          joiningDate: teacher.joiningDate,
          subjectIds: teacher.subjectIds,
          metaData: teacher.metaData
        }
      },
      timestamp: new Date().toISOString()
    });

  } catch (error: any) {
    logger.error('Failed to fetch teacher details (internal)', { error });

    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while fetching teacher details' },
      timestamp: new Date().toISOString()
    });
  }
}
