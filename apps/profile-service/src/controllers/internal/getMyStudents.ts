import { Request, Response } from 'express';
import DatabaseService from '../../services/database';
import { logger } from '@noviq/logger';

const { prisma } = DatabaseService;

/**
 * The students linked to the calling user (claims.sub), with their current class and section.
 * A student's own account and the parent account provisioned for them are both stored in Student.userId.
 * Used by school-service to show students and parents their own timetable.
 */
export async function getMyStudents(req: Request, res: Response): Promise<void> {
  try {
    const claims = req.claims;
    if (!claims?.sub) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' }, timestamp: new Date().toISOString() });
      return;
    }

    const students = await prisma.student.findMany({
      where: { userId: claims.sub, schoolId: claims.schoolId },
      select: {
        id: true,
        firstNameEn: true,
        lastNameEn: true,
        enrollments: {
          where: { isCurrent: true },
          select: { classId: true, sectionId: true, academicYear: true, rollNumber: true },
          orderBy: { academicYear: 'desc' },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: {
        students: students.map((s) => ({
          id: s.id,
          name: [s.firstNameEn, s.lastNameEn].filter(Boolean).join(' '),
          enrollments: s.enrollments,
        })),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('Failed to fetch students of the calling user (internal)', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, error: { message: 'Internal server error while fetching students' }, timestamp: new Date().toISOString() });
  }
}
