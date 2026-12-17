import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { acceptStudentApplicationSchema } from '../validations/validationSchemas';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export const acceptStudentApplication = async (req: Request, res: Response) => {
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
    if (!claims) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const schoolId = claims.schoolId;
    if (!schoolId) {
      res.status(400).json({
        success: false,
        error: { message: 'School context is required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!hasPermission(PERMISSIONS.ADMISSION.APPROVE)) {
      res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions to accept student applications' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const validation = acceptStudentApplicationSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: { message: 'Validation failed', details: validation.error.issues },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const { admissionNumber, admissionDate, classId, sectionId, rollNumber } = validation.data;

    const student = await prisma.student.findFirst({
      where: { id, schoolId, status: 'PENDING' },
      include: { guardians: { include: { guardian: true } } }
    });

    if (!student) {
      res.status(404).json({
        success: false,
        error: { message: 'Pending student application not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const existingAdmission = await prisma.student.findFirst({
      where: { admissionNumber, schoolId, id: { not: id } }
    });

    if (existingAdmission) {
      res.status(400).json({
        success: false,
        error: { message: 'Admission number already exists' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const updatedStudent = await tx.student.update({
        where: { id },
        data: {
          status: 'ACCEPTING',
          admissionNumber,
          admissionDate: new Date(admissionDate),
        },
        include: {
          guardians: { include: { guardian: true } },
          enrollments: true,
          documents: true,
        }
      });

      const enrollment = await tx.studentEnrollment.create({
        data: {
          studentId: id,
          schoolId,
          classId,
          sectionId,
          academicYear: new Date().getFullYear().toString(),
          rollNumber,
          isCurrent: true,
          fromDate: new Date(admissionDate),
        }
      });

      const contactInfo = student.contactInfo as any || {};

      await tx.outboxEvent.create({
        data: {
          aggregateId: id,
          eventType: 'student.accepted',
          payload: {
            studentId: id,
            schoolId,
            admissionNumber,
            firstNameEn: student.firstNameEn,
            lastNameEn: student.lastNameEn,
            email: contactInfo.email,
            phone: contactInfo.primaryPhone,
          },
        }
      });

      return { student: updatedStudent, enrollment };
    });

    res.status(200).json({
      success: true,
      data: {
        student: result.student,
        enrollment: result.enrollment,
        message: 'Student application accepted — user provisioning queued',
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Error accepting student application', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while accepting student application' },
      timestamp: new Date().toISOString()
    });
  }
};
