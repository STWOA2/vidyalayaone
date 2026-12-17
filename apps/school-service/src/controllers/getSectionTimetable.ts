import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getSectionTimetable(req: Request, res: Response): Promise<void> {
  try {
    const { schoolId, classId, sectionId } = req.params;

    if (!schoolId || !classId || !sectionId) {
      res.status(400).json({
        success: false,
        error: { message: 'School ID, Class ID, and Section ID are required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!hasPermission(PERMISSIONS.CLASS.VIEW_TIMETABLE)) {
      res.status(403).json({
        success: false,
        error: { message: 'Forbidden: You do not have permission to view timetable' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const section = await prisma.section.findFirst({
      where: {
        id: sectionId,
        classId,
        class: { schoolId }
      },
      include: {
        class: {
          select: { id: true, name: true, academicYear: true, schoolId: true }
        }
      }
    });

    if (!section) {
      res.status(404).json({
        success: false,
        error: { message: 'Section not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        timetable: {},
        section: { id: section.id, name: section.name },
        class: {
          id: section.class.id,
          name: section.class.name,
          academicYear: section.class.academicYear
        },
        metadata: {
          weekStartsOn: 'sunday',
          lastUpdated: new Date().toISOString()
        }
      },
      message: 'Timetable not yet implemented',
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Error fetching section timetable', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while fetching section timetable' },
      timestamp: new Date().toISOString()
    });
  }
}
