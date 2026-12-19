import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@noviq/common-utils';
import { createTeacherSchema } from '../validations/validationSchemas';
import { PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { authService } from '../services/authService';
import { sendTeacherCredentialsEmail } from '../services/teacherCredentialsEmail';
import { logger } from '@noviq/logger';

const { prisma } = DatabaseService;

const generateUsername = (firstNameEn: string, lastNameEn: string, employeeId: string): string => {
  const baseUsername = `${firstNameEn}${lastNameEn}${employeeId}`
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .substring(0, 15);
  const randomSuffix = Math.floor(Math.random() * 999).toString().padStart(3, '0');
  return `${baseUsername}${randomSuffix}`;
};

const generateTemporaryPassword = (): string => {
  const length = 8;
  const charset = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let password = '';
  for (let i = 0; i < length; i++) {
    password += charset.charAt(Math.floor(Math.random() * charset.length));
  }
  return password;
};

export const createTeacher = async (req: Request, res: Response) => {
  try {
    const validation = validateInput(createTeacherSchema, req.body, res);
    if (!validation.success) return;

    const {
      firstNameEn,
      lastNameEn,
      firstNameAr,
      lastNameAr,
      employeeId,
      gender,
      bloodGroup,
      nationality,
      maritalStatus,
      dateOfBirth,
      qualifications,
      experienceYears,
      joiningDate,
      salary,
      address,
      subjectIds,
      phoneNumber,
      email,
      documents,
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

    const schoolId = claims.schoolId;
    if (!schoolId) {
      res.status(400).json({
        success: false,
        error: { message: 'School context is required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!hasPermission(PERMISSIONS.TEACHER.CREATE)) {
      res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions to create teachers' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const existingTeacher = await prisma.teacher.findFirst({
      where: { employeeId, schoolId }
    });

    if (existingTeacher) {
      res.status(409).json({
        success: false,
        error: { message: 'Teacher with this employee ID already exists in this school' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const username = generateUsername(firstNameEn, lastNameEn, employeeId);
    const temporaryPassword = generateTemporaryPassword();

    const authResponse = await authService.createUserForTeacher({
      username,
      email,
      phone: phoneNumber,
      password: temporaryPassword,
      firstNameEn,
      lastNameEn,
      schoolId,
      roleName: 'TEACHER',
      // auth-service requires the caller's context token
      contextToken: req.headers['x-context-token'] as string | undefined,
    });

    if (!authResponse.success || !authResponse.data) {
      res.status(500).json({
        success: false,
        error: { message: 'Failed to create user account', details: authResponse.error },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const userId = authResponse.data.user.id;

    const teacher = await prisma.teacher.create({
      data: {
        userId,
        employeeId,
        schoolId,
        firstNameEn,
        lastNameEn,
        firstNameAr,
        lastNameAr,
        gender,
        bloodGroup,
        nationality,
        maritalStatus,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
        qualifications,
        experienceYears,
        joiningDate: joiningDate ? new Date(joiningDate) : undefined,
        salary,
        address,
        subjectIds: subjectIds || [],
        metaData: { phoneNumber, email },
      }
    });

    try {
      if (email) {
        await sendTeacherCredentialsEmail(email, username, temporaryPassword, req.headers['x-context-token'] as string | undefined);
      }
    } catch (emailError) {
      logger.warn('Failed to send teacher credentials email', { error: emailError });
    }

    res.status(201).json({
      success: true,
      data: { teacher },
      timestamp: new Date().toISOString()
    });

  } catch (error: any) {
    logger.error('Error creating teacher', { error });

    if (error.code === 'P2002') {
      res.status(409).json({
        success: false,
        error: { message: 'Teacher with this employee ID already exists in this school' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while creating teacher' },
      timestamp: new Date().toISOString()
    });
  }
};
