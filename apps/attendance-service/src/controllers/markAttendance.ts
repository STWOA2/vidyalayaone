import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { markAttendanceSchema } from '../validations/attendanceSchemas';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function markAttendance(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(markAttendanceSchema, { body: req.body }, res);
    if (!validation.success) return;

    const { classId, sectionId, attendanceDate, attendanceTakerId, attendanceRecords } = validation.data.body;
    const claims = req.claims!;

    if (!hasPermission(PERMISSIONS.ATTENDANCE.MARK)) {
      res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions to mark attendance' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const parsedDate = new Date(attendanceDate);

    const existingAttendance = await prisma.studentAttendance.findFirst({
      where: {
        sectionId: sectionId,
        attendanceDate: parsedDate,
      }
    });

    if (existingAttendance) {
      res.status(409).json({
        success: false,
        error: { message: 'Attendance already marked for this date' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const createdRecords = await prisma.studentAttendance.createMany({
      data: attendanceRecords.map((record: any) => ({
        studentId: record.studentId,
        classId: classId,
        sectionId: sectionId,
        schoolId: claims.schoolId,
        attendanceDate: parsedDate,
        status: record.status,
        notes: record.notes,
        attendanceTakerId: attendanceTakerId,
        createdAt: new Date(),
        updatedAt: new Date()
      }))
    });

    logger.info('attendance marked', { classId, sectionId, date: attendanceDate, count: createdRecords.count });

    res.status(201).json({
      success: true,
      message: 'Attendance marked successfully',
      data: {
        recordsCreated: createdRecords.count,
        classId,
        sectionId,
        attendanceDate: attendanceDate,
        attendanceTaker: claims.sub
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('error marking attendance', { err: error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while marking attendance' },
      timestamp: new Date().toISOString()
    });
  }
}
