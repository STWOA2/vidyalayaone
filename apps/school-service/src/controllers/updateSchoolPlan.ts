import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function updateSchoolPlan(req: Request, res: Response): Promise<void> {
  try {
    const { schoolId } = req.params;
    const { plan } = req.body as { plan: string };

    if (!hasPermission(PERMISSIONS.SCHOOL.MANAGE_PLAN)) {
      res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions to update school plan' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!schoolId) {
      res.status(400).json({
        success: false,
        error: { message: 'School ID is required', code: 'MISSING_SCHOOL_ID' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!plan) {
      res.status(400).json({
        success: false,
        error: { message: 'Plan is required', code: 'MISSING_PLAN' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const existingSchool = await prisma.school.findUnique({
      where: { id: schoolId },
      select: { id: true, metaData: true }
    });

    if (!existingSchool) {
      res.status(404).json({
        success: false,
        error: { message: 'School not found', code: 'SCHOOL_NOT_FOUND' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const currentMetaData = (existingSchool.metaData as Record<string, any>) || {};
    const updatedMetaData = {
      ...currentMetaData,
      plan,
      planUpdatedAt: new Date().toISOString()
    };

    const updatedSchool = await prisma.school.update({
      where: { id: schoolId },
      data: { metaData: updatedMetaData },
      select: { id: true, name: true, metaData: true, updatedAt: true }
    });

    logger.info('School plan updated', { schoolId, plan });

    res.status(200).json({
      success: true,
      data: {
        school: {
          id: updatedSchool.id,
          name: updatedSchool.name,
          plan,
          updatedAt: updatedSchool.updatedAt.toISOString()
        }
      },
      message: 'School plan updated successfully',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Error updating school plan', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error', code: 'INTERNAL_ERROR' },
      timestamp: new Date().toISOString()
    });
  }
}
