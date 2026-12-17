import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { updateAttendanceSchema } from '../validations/attendanceSchemas';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function updateAttendanceRecord(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(
      updateAttendanceSchema,
      { params: req.params, body: req.body },
      res
    );
    if (!validation.success) return;

    const { recordId } = validation.data.params;
    const { status, notes } = validation.data.body;
    const claims = req.claims!;

    const existingRecord = await prisma.studentAttendance.findFirst({
      where: {
        id: recordId,
      }
    });

    if (!existingRecord) {
      res.status(404).json({
        success: false,
        error: { message: 'Attendance record not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const updateData: any = {
      updatedAt: new Date()
    };

    if (status !== undefined) {
      updateData.status = status;
    }

    if (notes !== undefined) {
      updateData.notes = notes;
    }

    const updatedRecord = await prisma.studentAttendance.update({
      where: {
        id: recordId
      },
      data: updateData
    });

    logger.info('attendance record updated', { recordId, updatedBy: claims.sub });

    res.status(200).json({
      success: true,
      message: 'Attendance record updated successfully',
      data: {
        attendanceRecord: updatedRecord,
        meta: {
          updatedBy: claims.sub,
          updatedAt: updatedRecord.updatedAt
        }
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('error updating attendance record', { err: error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while updating attendance record' },
      timestamp: new Date().toISOString()
    });
  }
}
