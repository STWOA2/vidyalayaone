import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@noviq/common-utils';
import axios from 'axios';
import config from '../config/config';
import { logger } from '@noviq/logger';

const { prisma } = DatabaseService;

export async function getStudent(req: Request, res: Response) {
  try {
    const { id } = req.params;

    if (!id) {
      res.status(400).json({
        success: false,
        error: { message: 'Student ID is required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const claims = req.claims;
    if (!claims || !claims.schoolId) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication with school context required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const schoolId = claims.schoolId;

    if (!hasPermission(PERMISSIONS.STUDENT.VIEW)) {
      res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions to view student records' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Find the student
    const student = await prisma.student.findUnique({
      where: { id },
      include: {
        guardians: {
          include: {
            guardian: true,
          },
        },
        enrollments: {
          where: { isCurrent: true },
        },
        documents: true,
      },
    });

    if (!student) {
      res.status(404).json({
        success: false,
        error: { message: 'Student not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (student.status !== 'ACCEPTED') {
      res.status(403).json({
        success: false,
        error: { message: 'Access denied. Student is not in ACCEPTED status' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Verify that the student belongs to the same school as the context
    if (student.schoolId !== schoolId) {
      res.status(403).json({
        success: false,
        error: { message: 'Access denied. Student does not belong to your school' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Fetch class and section names for current enrollments
    const enrichedEnrollments = await Promise.all(
      student.enrollments.map(async (enrollment) => {
        try {
          const schoolServiceResponse = await axios.get(
            `${config.services.school.url}/api/v1/school/internal/class/${enrollment.classId}`,
            {
              timeout: config.services.school.timeout,
              // School-service internal routes need the caller context token
              headers: { "x-context-token": req.headers["x-context-token"] as string }
            }
          );

          if (schoolServiceResponse.data.success) {
            const classData = schoolServiceResponse.data.data.class;
            const section = classData.sections.find((s: any) => s.id === enrollment.sectionId);
            
            if (!section) {
              console.warn(`Section ${enrollment.sectionId} not found in class ${enrollment.classId}`);
              return {
                ...enrollment,
                className: classData.name,
                sectionName: 'Unknown Section'
              };
            }

            return {
              ...enrollment,
              className: classData.name,
              sectionName: section.name
            };
          } else {
            console.warn(`Failed to fetch class data for class ID: ${enrollment.classId}`);
            return {
              ...enrollment,
              className: 'Unknown Class',
              sectionName: 'Unknown Section'
            };
          }
        } catch (error) {
          console.error(`Error fetching class data for class ID: ${enrollment.classId}`, error);
          return {
            ...enrollment,
            className: 'Unknown Class',
            sectionName: 'Unknown Section'
          };
        }
      })
    );

    // Create enriched student object with class and section names
    const enrichedStudent = {
      ...student,
      enrollments: enrichedEnrollments
    };

    res.status(200).json({
      success: true,
      data: {
        student: enrichedStudent,
      },
      timestamp: new Date().toISOString(),
    });

  } catch (error) {
    logger.error('Error fetching student', { error });

    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while fetching student' },
      timestamp: new Date().toISOString()
    });
  }
}
