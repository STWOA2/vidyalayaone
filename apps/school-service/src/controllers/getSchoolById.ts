import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getSchoolById(req: Request, res: Response): Promise<void> {
  try {
    const { schoolId } = req.params;

    if (!schoolId) {
      res.status(400).json({
        success: false,
        error: { message: 'School ID parameter is required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!hasPermission(PERMISSIONS.SCHOOL.GET)) {
      res.status(403).json({
        success: false,
        error: { message: 'You do not have permission to view school details' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const school = await prisma.school.findUnique({
      where: { id: schoolId },
    });

    if (!school) {
      res.status(404).json({
        success: false,
        error: { message: 'School not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        school: {
          id: school.id,
          name: school.name,
          subdomain: school.subdomain,
          address: school.address,
          level: school.level,
          board: school.board,
          schoolCode: school.schoolCode,
          phoneNumbers: school.phoneNumbers,
          email: school.email,
          principalName: school.principalName,
          establishedYear: school.establishedYear,
          language: school.language,
          metaData: school.metaData,
          full_url: `https://${school.subdomain}.vidyalayaone.com`,
          isActive: school.isActive,
          created_at: school.createdAt,
          updated_at: school.updatedAt,
        }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Get school by ID error', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Failed to fetch school details' },
      timestamp: new Date().toISOString()
    });
  }
}
