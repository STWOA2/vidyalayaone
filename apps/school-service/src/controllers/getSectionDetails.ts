import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { logger } from '@noviq/logger';
import { profileService } from '../services/profileService';

const { prisma } = DatabaseService;

export async function getSectionDetails(req: Request, res: Response): Promise<void> {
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

    if (!hasPermission(PERMISSIONS.CLASS.VIEW)) {
      res.status(403).json({
        success: false,
        error: { message: 'Forbidden: You do not have permission to view section details' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const school = await prisma.school.findUnique({
      where: { id: schoolId },
      select: { id: true, name: true }
    });

    if (!school) {
      res.status(404).json({
        success: false,
        error: { message: 'School not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const classDetails = await prisma.class.findFirst({
      where: { id: classId, schoolId },
      select: { id: true, name: true, academicYear: true }
    });

    if (!classDetails) {
      res.status(404).json({
        success: false,
        error: { message: 'Class not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const section = await prisma.section.findFirst({
      where: { id: sectionId, classId },
      select: {
        id: true,
        name: true,
        classTeacherId: true,
        metaData: true,
        createdAt: true,
        updatedAt: true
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

    let classTeacher = null;
    if (section.classTeacherId) {
      try {
        const contextToken = req.headers['x-context-token'] as string | undefined;
        const teacherResponse = await profileService.getTeacherDetails(section.classTeacherId, contextToken);
        if (teacherResponse.success && teacherResponse.data) {
          classTeacher = {
            id: teacherResponse.data.teacher.id,
            firstNameEn: teacherResponse.data.teacher.firstNameEn,
            lastNameEn: teacherResponse.data.teacher.lastNameEn,
            // Display name the section page shows
            name: [teacherResponse.data.teacher.firstNameEn, teacherResponse.data.teacher.lastNameEn].filter(Boolean).join(' '),
            employeeId: teacherResponse.data.teacher.employeeId
          };
        } else {
          logger.warn('Failed to fetch teacher details', { teacherId: section.classTeacherId, error: teacherResponse.error?.message });
        }
      } catch (error) {
        logger.error('Error fetching teacher details', { teacherId: section.classTeacherId, error });
      }
    }

    res.status(200).json({
      success: true,
      data: {
        section: {
          id: section.id,
          name: section.name,
          classTeacherId: section.classTeacherId,
          metaData: section.metaData,
          createdAt: section.createdAt,
          updatedAt: section.updatedAt
        },
        class: {
          id: classDetails.id,
          name: classDetails.name,
          academicYear: classDetails.academicYear
        },
        school: { id: school.id, name: school.name },
        stats: {
          totalStudents: 0,
          totalSubjects: 0,
          classTeacher
        }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Error fetching section details', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while fetching section details' },
      timestamp: new Date().toISOString()
    });
  }
}
