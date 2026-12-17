import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { z } from 'zod';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

const checkAttendanceExistsSchema = z.object({
  params: z.object({
    classId: z.string().uuid('Class ID must be a valid UUID'),
    sectionId: z.string().uuid('Section ID must be a valid UUID'),
  }),
  query: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  }),
});

export async function checkAttendanceExists(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(
      checkAttendanceExistsSchema,
      { params: req.params, query: req.query },
      res
    );
    if (!validation.success) return;

    const { classId, sectionId } = validation.data.params;
    const { date } = validation.data.query;

    const existingAttendance = await prisma.studentAttendance.findFirst({
      where: {
        classId: classId,
        sectionId: sectionId,
        attendanceDate: new Date(date)
      }
    });

    const attendanceCount = await prisma.studentAttendance.count({
      where: {
        classId: classId,
        sectionId: sectionId,
        attendanceDate: new Date(date)
      }
    });

    res.status(200).json({
      success: true,
      message: 'Attendance check completed successfully',
      data: {
        attendanceExists: !!existingAttendance,
        attendanceCount,
        date,
        classId,
        sectionId
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('error checking attendance existence', { err: error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while checking attendance' },
      timestamp: new Date().toISOString()
    });
  }
}
