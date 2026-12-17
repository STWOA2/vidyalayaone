import DatabaseService from './database';
import type { AttendanceStatus as AttendanceStatusType } from '../validations/attendanceSchemas';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export interface AttendanceRecordInput {
  studentId: string;
  status: AttendanceStatusType;
  notes?: string;
}

export interface AttendanceStatsResponse {
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  medicalLeaveCount: number;
  attendancePercentage: number;
  dateRange: {
    startDate: string;
    endDate: string;
  };
}

export class AttendanceService {
  async markAttendance(
    classId: string,
    sectionId: string,
    attendanceDate: string,
    attendanceRecords: AttendanceRecordInput[],
    attendanceTakerId: string,
    schoolId: string
  ) {
    try {
      const parsedDate = new Date(attendanceDate);

      const results = await (prisma as any).$transaction(
        attendanceRecords.map((record: AttendanceRecordInput) =>
          prisma.studentAttendance.upsert({
            where: {
              studentId_attendanceDate: {
                studentId: record.studentId,
                attendanceDate: parsedDate,
              },
            },
            update: {
              status: record.status as any,
              notes: record.notes,
              attendanceTakerId,
              updatedAt: new Date(),
            },
            create: {
              studentId: record.studentId,
              schoolId,
              classId,
              sectionId,
              attendanceDate: parsedDate,
              status: record.status as any,
              attendanceTakerId,
              notes: record.notes,
            },
          })
        )
      );

      return results;
    } catch (error) {
      logger.error('error marking attendance', { err: error });
      throw new Error('Failed to mark attendance');
    }
  }

  async getClassAttendance(
    classId: string,
    sectionId: string,
    date?: string,
    startDate?: string,
    endDate?: string
  ) {
    try {
      const whereClause: any = {
        classId,
        sectionId,
      };

      if (date) {
        whereClause.attendanceDate = new Date(date);
      } else if (startDate && endDate) {
        whereClause.attendanceDate = {
          gte: new Date(startDate),
          lte: new Date(endDate),
        };
      }

      const records = await prisma.studentAttendance.findMany({
        where: whereClause,
        orderBy: [
          { attendanceDate: 'desc' },
          { studentId: 'asc' },
        ],
      });

      return records;
    } catch (error) {
      logger.error('error fetching class attendance', { err: error });
      throw new Error('Failed to fetch class attendance');
    }
  }

  async getStudentAttendance(
    studentId: string,
    startDate?: string,
    endDate?: string,
    limit: number = 50,
    offset: number = 0
  ) {
    try {
      const whereClause: any = { studentId };

      if (startDate && endDate) {
        whereClause.attendanceDate = {
          gte: new Date(startDate),
          lte: new Date(endDate),
        };
      }

      const [records, total] = await Promise.all([
        prisma.studentAttendance.findMany({
          where: whereClause,
          orderBy: { attendanceDate: 'desc' },
          take: limit,
          skip: offset,
        }),
        prisma.studentAttendance.count({ where: whereClause }),
      ]);

      return { records, total };
    } catch (error) {
      logger.error('error fetching student attendance', { err: error });
      throw new Error('Failed to fetch student attendance');
    }
  }

  async getAttendanceStats(
    classId: string,
    sectionId: string,
    startDate: string,
    endDate: string
  ): Promise<AttendanceStatsResponse> {
    try {
      const whereClause = {
        classId,
        sectionId,
        attendanceDate: {
          gte: new Date(startDate),
          lte: new Date(endDate),
        },
      };

      const records = await prisma.studentAttendance.findMany({
        where: whereClause,
        select: {
          status: true,
          studentId: true,
        },
      });

      const uniqueStudents = new Set(records.map(r => r.studentId));
      const totalStudents = uniqueStudents.size;

      const statusCounts = records.reduce((acc, record) => {
        acc[record.status] = (acc[record.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      const presentCount = statusCounts.PRESENT || 0;
      const absentCount = statusCounts.ABSENT || 0;
      const lateCount = statusCounts.LATE || 0;
      const excusedCount = statusCounts.EXCUSED || 0;
      const medicalLeaveCount = statusCounts.MEDICAL_LEAVE || 0;

      const totalRecords = records.length;
      const attendancePercentage = totalRecords > 0
        ? Math.round(((presentCount + lateCount) / totalRecords) * 100)
        : 0;

      return {
        totalStudents,
        presentCount,
        absentCount,
        lateCount,
        excusedCount,
        medicalLeaveCount,
        attendancePercentage,
        dateRange: {
          startDate,
          endDate,
        },
      };
    } catch (error) {
      logger.error('error fetching attendance stats', { err: error });
      throw new Error('Failed to fetch attendance statistics');
    }
  }

  async updateAttendanceRecord(
    recordId: string,
    status?: AttendanceStatusType,
    notes?: string
  ) {
    try {
      const updatedRecord = await prisma.studentAttendance.update({
        where: { id: recordId },
        data: {
          ...(status && { status: status as any }),
          ...(notes !== undefined && { notes }),
          updatedAt: new Date(),
        },
      });

      return updatedRecord;
    } catch (error) {
      logger.error('error updating attendance record', { err: error });
      throw new Error('Failed to update attendance record');
    }
  }

  async getAttendanceForExport(
    classId: string | undefined,
    sectionId: string | undefined,
    startDate: string,
    endDate: string
  ) {
    try {
      const where: any = {
        attendanceDate: {
          gte: new Date(startDate),
          lte: new Date(endDate),
        },
      };
      if (classId) where.classId = classId;
      if (sectionId) where.sectionId = sectionId;

      const records = await prisma.studentAttendance.findMany({
        where,
        orderBy: [
          { attendanceDate: 'asc' },
          { studentId: 'asc' },
        ],
      });

      return records;
    } catch (error) {
      logger.error('error fetching attendance for export', { err: error });
      throw new Error('Failed to fetch attendance data for export');
    }
  }

  async deleteAttendanceRecord(recordId: string): Promise<void> {
    try {
      await prisma.studentAttendance.delete({
        where: { id: recordId },
      });
    } catch (error) {
      logger.error('error deleting attendance record', { err: error });
      throw new Error('Failed to delete attendance record');
    }
  }
}

export const attendanceService = new AttendanceService();
