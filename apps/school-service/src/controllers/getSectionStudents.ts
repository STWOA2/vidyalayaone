import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';
import axios from 'axios';
import config from '../config/config';

const { prisma } = DatabaseService;

export async function getSectionStudents(req: Request, res: Response): Promise<void> {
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

    if (!hasPermission(PERMISSIONS.STUDENT.VIEW)) {
      res.status(403).json({
        success: false,
        error: { message: 'Forbidden: You do not have permission to view students' },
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

    try {
      const contextToken = req.headers['x-context-token'] as string | undefined;
      const profileServiceUrl = config.services.profile.url;
      const studentsResponse = await axios.get(
        `${profileServiceUrl}/api/v1/profile/schools/students`,
        {
          params: {
            schoolId,
            classId,
            sectionId,
            academicYear: section.class.academicYear
          },
          headers: contextToken ? { 'x-context-token': contextToken } : {},
          timeout: config.services.profile.timeout
        }
      );

      if (studentsResponse.data.success) {
        res.status(200).json({
          success: true,
          data: {
            students: studentsResponse.data.data.students || [],
            section: { id: section.id, name: section.name },
            class: {
              id: section.class.id,
              name: section.class.name,
              academicYear: section.class.academicYear
            },
            totalStudents: studentsResponse.data.data.students?.length || 0
          },
          timestamp: new Date().toISOString()
        });
      } else {
        throw new Error('Profile service returned unsuccessful response');
      }
    } catch (profileServiceError: any) {
      logger.warn('Failed to fetch students from profile service', { error: profileServiceError.message });

      res.status(200).json({
        success: true,
        data: {
          students: [],
          section: { id: section.id, name: section.name },
          class: {
            id: section.class.id,
            name: section.class.name,
            academicYear: section.class.academicYear
          },
          totalStudents: 0
        },
        message: 'Section found, but student data is currently unavailable',
        timestamp: new Date().toISOString()
      });
    }
  } catch (error: any) {
    logger.error('Error fetching section students', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while fetching section students' },
      timestamp: new Date().toISOString()
    });
  }
}
