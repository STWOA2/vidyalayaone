import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { updateTeacherSchema } from '../validations/validationSchemas';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export const updateTeacher = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (!id) {
      res.status(400).json({
        success: false,
        error: { message: 'Teacher ID is required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const validation = validateInput(updateTeacherSchema, req.body, res);
    if (!validation.success) return;

    const {
      firstNameEn,
      lastNameEn,
      firstNameAr,
      lastNameAr,
      employeeId,
      gender,
      bloodGroup,
      maritalStatus,
      dateOfBirth,
      nationality,
      qualifications,
      experienceYears,
      joiningDate,
      salary,
      address,
      subjectIds,
    } = validation.data;

    const claims = req.claims;
    if (!claims) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!hasPermission(PERMISSIONS.TEACHER.UPDATE)) {
      res.status(403).json({
        success: false,
        error: { message: 'User does not have permission to update teachers' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const existingTeacher = await prisma.teacher.findUnique({
      where: { id },
      include: {
        documents: true,
      },
    });

    if (!existingTeacher) {
      res.status(404).json({
        success: false,
        error: { message: 'Teacher not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (existingTeacher.schoolId !== claims.schoolId) {
      res.status(403).json({
        success: false,
        error: { message: 'Access denied. Teacher does not belong to your school' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (employeeId && employeeId !== existingTeacher.employeeId) {
      const teacherWithSameEmployeeId = await prisma.teacher.findFirst({
        where: {
          employeeId,
          schoolId: claims.schoolId,
          id: { not: id },
        }
      });

      if (teacherWithSameEmployeeId) {
        res.status(400).json({
          success: false,
          error: { message: 'A teacher with this employee ID already exists in the school' },
          timestamp: new Date().toISOString()
        });
        return;
      }
    }

    const updatedTeacher = await prisma.$transaction(async (tx) => {
      const teacher = await tx.teacher.update({
        where: { id },
        data: {
          firstNameEn: firstNameEn || undefined,
          lastNameEn: lastNameEn || undefined,
          firstNameAr: firstNameAr || undefined,
          lastNameAr: lastNameAr || undefined,
          employeeId: employeeId || undefined,
          gender: gender || undefined,
          bloodGroup: bloodGroup || undefined,
          maritalStatus: maritalStatus || undefined,
          dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
          nationality: nationality || undefined,
          qualifications: qualifications || undefined,
          experienceYears: experienceYears || undefined,
          joiningDate: joiningDate ? new Date(joiningDate) : undefined,
          salary: salary || undefined,
          ...(address && { address }),
          ...(subjectIds !== undefined && { subjectIds }),
        },
        include: {
          documents: {
            select: {
              id: true,
              name: true,
              description: true,
              type: true,
              url: true,
              mimeType: true,
              fileSize: true,
              createdAt: true,
            },
          },
        },
      });

      return teacher;
    });

    if (!updatedTeacher) {
      res.status(500).json({
        success: false,
        error: { message: 'Failed to update teacher' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const teacherResponse = {
      id: updatedTeacher.id,
      userId: updatedTeacher.userId,
      employeeId: updatedTeacher.employeeId,
      schoolId: updatedTeacher.schoolId,
      firstNameEn: updatedTeacher.firstNameEn,
      lastNameEn: updatedTeacher.lastNameEn,
      firstNameAr: updatedTeacher.firstNameAr,
      lastNameAr: updatedTeacher.lastNameAr,
      fullName: `${updatedTeacher.firstNameEn} ${updatedTeacher.lastNameEn}`,
      gender: updatedTeacher.gender,
      bloodGroup: updatedTeacher.bloodGroup,
      maritalStatus: updatedTeacher.maritalStatus,
      dateOfBirth: updatedTeacher.dateOfBirth?.toISOString(),
      nationality: updatedTeacher.nationality,
      qualifications: updatedTeacher.qualifications,
      experienceYears: updatedTeacher.experienceYears,
      joiningDate: updatedTeacher.joiningDate?.toISOString(),
      salary: updatedTeacher.salary,
      address: updatedTeacher.address,
      subjectIds: updatedTeacher.subjectIds,
      subjects: [],
      documents: updatedTeacher.documents,
      createdAt: updatedTeacher.createdAt.toISOString(),
      updatedAt: updatedTeacher.updatedAt.toISOString(),
    };

    res.status(200).json({
      success: true,
      data: {
        teacher: teacherResponse,
      },
      message: 'Teacher updated successfully',
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Failed to update teacher', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error' },
      timestamp: new Date().toISOString()
    });
  }
};
