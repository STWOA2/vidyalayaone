import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@noviq/common-utils';
import { createStudentSchema } from '../validations/validationSchemas';
import { logger } from '@noviq/logger';
import { guardianDetails, isVisaSponsor } from '../utils/guardianDetails';
import { studentProfileMeta } from '../utils/studentProfileMeta';

const { prisma } = DatabaseService;

export const createStudentApplication = async (req: Request, res: Response) => {
  try {
    const applicationSchema = createStudentSchema.omit({
      classId: true,
      sectionId: true,
      academicYear: true,
      rollNumber: true,
      admissionNumber: true,
      admissionDate: true
    });

    const validation = validateInput(applicationSchema, req.body, res);
    if (!validation.success) return;

    const {
      firstNameEn,
      lastNameEn,
      firstNameAr,
      lastNameAr,
      emiratesId,
      bloodGroup,
      nationality,
      category,
      religion,
      dateOfBirth,
      gender,
      address,
      contactInfo,
      parentInfo,
      documents,
    } = validation.data;

    const schoolId = req.headers['x-school-id'] as string | undefined;
    if (!schoolId) {
      res.status(400).json({
        success: false,
        error: { message: 'School not found. Please ensure you are accessing the correct school portal.' },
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

    try {
      const result = await prisma.$transaction(async (tx) => {
        const student = await tx.student.create({
          data: {
            schoolId,
            firstNameEn,
            lastNameEn,
            firstNameAr,
            lastNameAr,
            emiratesId,
            bloodGroup,
            nationality,
            metaData: studentProfileMeta({ category, religion }),
            dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
            gender,
            address,
            contactInfo,
            profilePhoto: null,
            status: 'PENDING',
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
                uploadedBy: null,
                isVerified: false,
              },
            });
          });
          await Promise.all(documentPromises);
        }

        return { student };
      });

      const createdStudent = await prisma.student.findUnique({
        where: { id: result.student.id },
        include: {
          guardians: { include: { guardian: true } },
          documents: true,
        },
      });

      res.status(201).json({
        success: true,
        data: {
          student: createdStudent,
          message: 'Student application submitted successfully and is pending approval',
        },
        timestamp: new Date().toISOString(),
      });

    } catch (transactionError) {
      logger.error('Transaction failed', {
        error: transactionError instanceof Error
          ? { message: transactionError.message, code: (transactionError as any).code, meta: (transactionError as any).meta }
          : transactionError,
      });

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
        error: { message: 'Internal server error while creating student application' },
        timestamp: new Date().toISOString()
      });
    }

  } catch (error) {
    logger.error('Error creating student application', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while creating student application' },
      timestamp: new Date().toISOString()
    });
  }
};
