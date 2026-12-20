import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@noviq/common-utils';
import { createStudentSchema } from '../validations/validationSchemas';
import { PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { authService } from '../services/authService';
import { sendStudentCredentialsEmail } from '../services/studentCredentialsEmail';
import { logger } from '@noviq/logger';
import { guardianDetails, isVisaSponsor } from '../utils/guardianDetails';
import { studentProfileMeta } from '../utils/studentProfileMeta';

const { prisma } = DatabaseService;

const generateUsername = (firstNameEn: string, lastNameEn: string, admissionNumber: string): string => {
  const baseUsername = `${firstNameEn}${lastNameEn}${admissionNumber}`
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

export const createStudent = async (req: Request, res: Response) => {
  try {
    const validation = validateInput(createStudentSchema, req.body, res);
    if (!validation.success) return;

    const {
      firstNameEn,
      lastNameEn,
      firstNameAr,
      lastNameAr,
      emiratesId,
      admissionNumber,
      bloodGroup,
      nationality,
      category,
      religion,
      admissionDate,
      dateOfBirth,
      gender,
      address,
      contactInfo,
      parentInfo,
      documents,
      classId,
      sectionId,
      academicYear,
      rollNumber,
    } = validation.data;

    const username = generateUsername(firstNameEn, lastNameEn, admissionNumber);
    const password = generateTemporaryPassword();
    const { email, primaryPhone } = contactInfo;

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

    if (!hasPermission(PERMISSIONS.STUDENT.CREATE)) {
      res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions to create students' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const existingAdmissionNumber = await prisma.student.findFirst({
      where: { admissionNumber, schoolId },
    });

    if (existingAdmissionNumber) {
      res.status(400).json({
        success: false,
        error: { message: 'Admission number already exists for this school' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    let processedGuardians: any[] = [];
    if (parentInfo) {
      if (parentInfo.fatherName) {
        processedGuardians.push({
          firstNameEn: parentInfo.fatherName.split(' ')[0] || parentInfo.fatherName,
          lastNameEn: parentInfo.fatherName.split(' ').slice(1).join(' ') || '',
          phone: parentInfo.fatherPhone,
          emiratesId: parentInfo.fatherEmiratesId,
          details: guardianDetails(parentInfo, 'father'),
          isVisaSponsor: isVisaSponsor(parentInfo, 'father'),
          email: null,
          relation: 'FATHER',
          address,
        });
      }
      if (parentInfo.motherName) {
        processedGuardians.push({
          firstNameEn: parentInfo.motherName.split(' ')[0] || parentInfo.motherName,
          lastNameEn: parentInfo.motherName.split(' ').slice(1).join(' ') || '',
          phone: parentInfo.motherPhone,
          emiratesId: parentInfo.motherEmiratesId,
          details: guardianDetails(parentInfo, 'mother'),
          isVisaSponsor: isVisaSponsor(parentInfo, 'mother'),
          email: null,
          relation: 'MOTHER',
          address,
        });
      }
      if (parentInfo.guardianName) {
        processedGuardians.push({
          firstNameEn: parentInfo.guardianName.split(' ')[0] || parentInfo.guardianName,
          lastNameEn: parentInfo.guardianName.split(' ').slice(1).join(' ') || '',
          phone: parentInfo.guardianPhone,
          emiratesId: parentInfo.guardianEmiratesId,
          details: guardianDetails(parentInfo, 'guardian'),
          isVisaSponsor: isVisaSponsor(parentInfo, 'guardian'),
          email: null,
          relation: parentInfo.guardianRelation || 'GUARDIAN',
          address,
        });
      }
    }

    if (processedGuardians.length === 0) {
      res.status(400).json({
        success: false,
        error: { message: 'At least one guardian is required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    let createdUserId: string | null = null;

    try {
      const userCreationResult = await authService.createUserForStudent({
        username,
        email,
        phone: primaryPhone,
        password,
        firstNameEn,
        lastNameEn,
        schoolId,
        roleName: 'STUDENT',
      // auth-service requires the caller's context token
      contextToken: req.headers['x-context-token'] as string | undefined,
      });

      if (!userCreationResult.success || !userCreationResult.data?.user?.id) {
        res.status(400).json({
          success: false,
          error: { message: userCreationResult.error?.message || 'Failed to create user account' },
          timestamp: new Date().toISOString()
        });
        return;
      }

      createdUserId = userCreationResult.data.user.id;

      const result = await prisma.$transaction(async (tx) => {
        const student = await tx.student.create({
          data: {
            userId: createdUserId!,
            admissionNumber,
            schoolId,
            firstNameEn,
            lastNameEn,
            firstNameAr,
            lastNameAr,
            emiratesId,
            bloodGroup,
            nationality,
            metaData: studentProfileMeta({ category, religion }),
            admissionDate: new Date(admissionDate),
            dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
            gender,
            address,
            contactInfo,
            profilePhoto: null,
            status: 'ACCEPTED',
          },
        });

        const guardianPromises = processedGuardians.map(async (guardianData) => {
          const guardian = await tx.guardian.create({
            data: {
              schoolId,
              firstNameEn: guardianData.firstNameEn,
              lastNameEn: guardianData.lastNameEn,
              phone: guardianData.phone,
              emiratesId: guardianData.emiratesId,
              ...guardianData.details,
              email: guardianData.email,
              address: guardianData.address,
            },
          });

          await tx.studentGuardian.create({
            data: {
              schoolId,
              studentId: student.id,
              guardianId: guardian.id,
              relation: guardianData.relation,
              isVisaSponsor: !!guardianData.isVisaSponsor,
            },
          });

          return guardian;
        });

        await Promise.all(guardianPromises);

        const enrollment = await tx.studentEnrollment.create({
          data: {
            studentId: student.id,
            schoolId,
            classId,
            sectionId,
            academicYear,
            rollNumber,
            isCurrent: true,
          },
        });

        if (documents && documents.length > 0) {
          const documentPromises = documents.map(async (doc) => {
            if (!doc) return null;
            return await tx.document.create({
              data: {
                schoolId,
                name: doc.name,
                description: doc.description,
                type: doc.type as any,
                url: doc.base64Data ? `data:${doc.mimeType};base64,${doc.base64Data}` : '',
                mimeType: doc.mimeType,
                fileSize: doc.fileSize ? BigInt(doc.fileSize) : null,
                studentId: student.id,
                uploadedBy: claims.sub,
                isVerified: false,
              },
            });
          });
          await Promise.all(documentPromises);
        }

        return { student, enrollment };
      });

      const createdStudent = await prisma.student.findUnique({
        where: { id: result.student.id },
        include: {
          guardians: { include: { guardian: true } },
          enrollments: { where: { isCurrent: true } },
          documents: true,
        },
      });

      try {
        if (email) {
          await sendStudentCredentialsEmail(email, username, password, req.headers['x-context-token'] as string | undefined);
        }
      } catch (emailError) {
        logger.warn('Failed to send student credentials email', { error: emailError });
      }

      res.status(201).json({
        success: true,
        data: { student: createdStudent },
        timestamp: new Date().toISOString(),
      });

    } catch (transactionError) {
      logger.error('Transaction failed, attempting rollback', { error: transactionError });

      if (createdUserId) {
        try {
          await authService.deleteUser(createdUserId, req.headers['x-context-token'] as string | undefined);
        } catch (rollbackError) {
          logger.error('Failed to rollback user creation', { userId: createdUserId, error: rollbackError });
        }
      }

      if (transactionError instanceof Error && 'code' in transactionError && (transactionError as any).code === 'P2002') {
        res.status(400).json({
          success: false,
          error: { message: 'Student with this admission number already exists for this school' },
          timestamp: new Date().toISOString()
        });
        return;
      }

      res.status(500).json({
        success: false,
        error: { message: 'Internal server error while creating student' },
        timestamp: new Date().toISOString()
      });
    }

  } catch (error) {
    logger.error('Error creating student', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while creating student' },
      timestamp: new Date().toISOString()
    });
  }
};
