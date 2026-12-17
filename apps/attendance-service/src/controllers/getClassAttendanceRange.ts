import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { getClassAttendanceRangeSchema } from '../validations/attendanceSchemas';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getClassAttendanceRange(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(
      getClassAttendanceRangeSchema,
      { params: req.params, query: req.query },
      res
    );
    if (!validation.success) return;

    const { classId, sectionId } = validation.data.params;
    const { startDate, endDate } = validation.data.query;

    const startDateObj = new Date(startDate);
    const endDateObj = new Date(endDate);

    if (startDateObj > endDateObj) {
      res.status(400).json({
        success: false,
        error: { message: 'Start date cannot be after end date' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const daysDifference = Math.ceil((endDateObj.getTime() - startDateObj.getTime()) / (1000 * 60 * 60 * 24));
    if (daysDifference > 90) {
      res.status(400).json({
        success: false,
        error: { message: 'Date range cannot exceed 90 days' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const claims = req.claims!;

    const settings = await prisma.attendanceSettings.findUnique({
      where: { schoolId: claims.schoolId },
    });
    // Default: Saturday (6) and Sunday (0)
    const weekendDays = new Set(settings?.weekendDays ?? [0, 6]);

    const attendanceRecords = await prisma.studentAttendance.findMany({
      where: {
        classId: classId,
        sectionId: sectionId,
        attendanceDate: {
          gte: new Date(startDateObj.setHours(0, 0, 0, 0)),
          lte: new Date(endDateObj.setHours(23, 59, 59, 999))
        }
      },
      orderBy: [
        { attendanceDate: 'asc' },
        { studentId: 'asc' },
        { createdAt: 'desc' }
      ]
    });

    const generateWorkingDays = (start: Date, end: Date): string[] => {
      const workingDays: string[] = [];
      const currentDate = new Date(start);

      while (currentDate <= end) {
        if (!weekendDays.has(currentDate.getDay())) {
          workingDays.push(currentDate.toISOString().split('T')[0]);
        }
        currentDate.setDate(currentDate.getDate() + 1);
      }

      return workingDays;
    };

    const workingDays = generateWorkingDays(startDateObj, endDateObj);

    const uniqueStudents = Array.from(new Set(attendanceRecords.map(record => record.studentId)));

    const stats = {
      totalWorkingDays: workingDays.length,
      totalStudents: uniqueStudents.length,
      totalRecords: attendanceRecords.length,
      attendanceByStatus: {
        PRESENT: attendanceRecords.filter(r => r.status === 'PRESENT').length,
        ABSENT: attendanceRecords.filter(r => r.status === 'ABSENT').length,
        LEAVE: attendanceRecords.filter(r => r.status === 'LEAVE').length,
      }
    };

    const attendanceTakers = Array.from(new Set(attendanceRecords.map(record => record.attendanceTakerId)));

    res.status(200).json({
      success: true,
      message: 'Class attendance range retrieved successfully',
      data: {
        attendanceRecords: attendanceRecords.map(record => ({
          ...record,
          attendanceDate: record.attendanceDate.toISOString().split('T')[0],
        })),
        workingDays,
        stats,
        meta: {
          classId,
          sectionId,
          dateRange: {
            startDate,
            endDate,
            totalDays: daysDifference + 1,
            workingDays: workingDays.length
          },
          uniqueStudents,
          attendanceTakers,
          query: { startDate, endDate }
        }
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('error getting class attendance range', { err: error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while fetching attendance range' },
      timestamp: new Date().toISOString()
    });
  }
}
