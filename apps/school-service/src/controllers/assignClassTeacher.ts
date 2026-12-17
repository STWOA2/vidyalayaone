import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';
import { assignClassTeacherSchema } from '../validations/validationSchemas';

const { prisma } = DatabaseService;

export async function assignClassTeacher(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(assignClassTeacherSchema, req.body, res);
    if (!validation.success) return;

    const { sectionId, teacherId } = validation.data;
    const claims = req.claims!;

    if (!hasPermission(PERMISSIONS.SECTION.UPDATE)) {
      res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions to assign class teacher' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const section = await prisma.section.findUnique({
      where: { id: sectionId },
      include: {
        class: {
          include: {
            school: { select: { id: true, name: true } }
          }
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

    if (claims.schoolId && claims.schoolId !== section.class.school.id) {
      res.status(403).json({
        success: false,
        error: { message: 'Access denied: You can only assign teachers to sections in your school' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const updatedSection = await prisma.section.update({
      where: { id: sectionId },
      data: { classTeacherId: teacherId },
      include: {
        class: {
          select: {
            id: true,
            name: true,
            academicYear: true,
            school: { select: { id: true, name: true } }
          }
        }
      }
    });

    logger.info('Class teacher assigned', { sectionId, teacherId, assignedBy: claims.sub });

    res.status(200).json({
      success: true,
      data: {
        section: {
          id: updatedSection.id,
          name: updatedSection.name,
          classTeacherId: updatedSection.classTeacherId,
          class: {
            id: updatedSection.class.id,
            name: updatedSection.class.name,
            academicYear: updatedSection.class.academicYear
          },
          school: {
            id: updatedSection.class.school.id,
            name: updatedSection.class.school.name
          }
        }
      },
      message: 'Class teacher assigned successfully',
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Error assigning class teacher', { error });
    res.status(500).json({
      success: false,
      error: {
        message: 'An unexpected error occurred while assigning class teacher',
      },
      timestamp: new Date().toISOString()
    });
  }
}
