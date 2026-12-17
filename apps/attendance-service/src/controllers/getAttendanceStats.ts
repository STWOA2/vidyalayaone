import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { getAttendanceStatsSchema } from '../validations/attendanceSchemas';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getAttendanceStats(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(
      getAttendanceStatsSchema,
      { params: req.params, query: req.query },
      res
    );
    if (!validation.success) return;

    const { classId, sectionId } = validation.data.params;
    const { startDate, endDate } = validation.data.query;

    const parsedStartDate = new Date(startDate);
    const parsedEndDate = new Date(endDate);

    const overallStats = await prisma.studentAttendance.groupBy({
      by: ['status'],
      where: {
        classId: classId,
        sectionId: sectionId,
        attendanceDate: {
          gte: parsedStartDate,
          lte: parsedEndDate
        }
      },
      _count: {
        id: true
      }
    });

    const dailyStats = await prisma.studentAttendance.groupBy({
      by: ['attendanceDate', 'status'],
      where: {
        classId: classId,
        sectionId: sectionId,
        attendanceDate: {
          gte: parsedStartDate,
          lte: parsedEndDate
        }
      },
      _count: {
        id: true
      },
      orderBy: {
        attendanceDate: 'asc'
      }
    });

    const overallStatsSummary = overallStats.reduce((acc: Record<string, number>, stat: any) => {
      acc[stat.status] = stat._count.id;
      return acc;
    }, {} as Record<string, number>);

    const dailyStatsMap = dailyStats.reduce((acc: Record<string, Record<string, number>>, stat: any) => {
      const dateKey = stat.attendanceDate.toISOString().split('T')[0];
      if (!acc[dateKey]) {
        acc[dateKey] = {};
      }
      acc[dateKey][stat.status] = stat._count.id;
      return acc;
    }, {} as Record<string, Record<string, number>>);

    const totalRecords = Object.values(overallStatsSummary).reduce((sum: number, count: unknown) => sum + (count as number), 0);

    res.status(200).json({
      success: true,
      message: 'Attendance statistics retrieved successfully',
      data: {
        overallStats: {
          summary: overallStatsSummary,
          totalRecords,
          attendancePercentage: totalRecords > 0 ?
            Math.round((overallStatsSummary.PRESENT || 0) / totalRecords * 100) : 0
        },
        dailyStats: dailyStatsMap,
        meta: {
          classId,
          sectionId,
          dateRange: {
            startDate: startDate,
            endDate: endDate
          }
        }
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('error getting attendance stats', { err: error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while fetching attendance statistics' },
      timestamp: new Date().toISOString()
    });
  }
}
