import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { updateStudentSchema } from '../validations/validationSchemas';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import axios from 'axios';
import config from '../config/config';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export const updateStudent = async (req: Request, res: Response) => {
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

    const validation = validateInput(updateStudentSchema, req.body, res);
    if (!validation.success) return;

    const {
      firstNameEn,
      lastNameEn,
      firstNameAr,
      lastNameAr,
      admissionNumber,
      bloodGroup,
      nationality,
      admissionDate,
      dateOfBirth,
      gender,
      address,
      contactInfo,
      parentInfo,
      classId,
      sectionId,
      academicYear,
      rollNumber,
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

    if (!hasPermission(PERMISSIONS.STUDENT.UPDATE)) {
      res.status(403).json({
        success: false,
        error: { message: 'User does not have permission to update students' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const existingStudent = await prisma.student.findUnique({
      where: { id },
      include: {
        guardians: {
          include: {
            guardian: true,
          },
        },
        enrollments: {
          where: { isCurrent: true },
        }
      },
    });

    if (!existingStudent) {
      res.status(404).json({
        success: false,
        error: { message: 'Student not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (existingStudent.schoolId !== claims.schoolId) {
      res.status(403).json({
        success: false,
        error: { message: 'Access denied. Student does not belong to your school' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const updatedStudent = await prisma.$transaction(async (tx) => {
      const student = await tx.student.update({
        where: { id },
        data: {
          firstNameEn: firstNameEn || undefined,
          lastNameEn: lastNameEn || undefined,
          firstNameAr: firstNameAr || undefined,
          lastNameAr: lastNameAr || undefined,
          admissionNumber: admissionNumber || undefined,
          bloodGroup: bloodGroup || undefined,
          nationality: nationality || undefined,
          admissionDate: admissionDate ? new Date(admissionDate) : undefined,
          dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
          gender: gender || undefined,
          ...(address && { address }),
          ...(contactInfo && { contactInfo }),
        },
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

      if (parentInfo) {
        if (parentInfo.fatherName) {
          const existingFather = student.guardians.find(
            sg => sg.relation?.toLowerCase() === 'father'
          );

          if (existingFather) {
            await tx.guardian.update({
              where: { id: existingFather.guardianId },
              data: {
                firstNameEn: parentInfo.fatherName.split(' ')[0] || undefined,
                lastNameEn: parentInfo.fatherName.split(' ').slice(1).join(' ') || undefined,
                phone: parentInfo.fatherPhone || undefined,
                schoolId: claims.schoolId,
              },
            });
          } else {
            const newGuardian = await tx.guardian.create({
              data: {
                firstNameEn: parentInfo.fatherName.split(' ')[0],
                lastNameEn: parentInfo.fatherName.split(' ').slice(1).join(' ') || '',
                phone: parentInfo.fatherPhone,
                schoolId: claims.schoolId,
              },
            });

            await tx.studentGuardian.create({
              data: {
                studentId: id,
                guardianId: newGuardian.id,
                relation: 'Father',
                schoolId: claims.schoolId,
              },
            });
          }
        }

        if (parentInfo.motherName) {
          const existingMother = student.guardians.find(
            sg => sg.relation?.toLowerCase() === 'mother'
          );

          if (existingMother) {
            await tx.guardian.update({
              where: { id: existingMother.guardianId },
              data: {
                firstNameEn: parentInfo.motherName.split(' ')[0] || undefined,
                lastNameEn: parentInfo.motherName.split(' ').slice(1).join(' ') || undefined,
                phone: parentInfo.motherPhone || undefined,
                schoolId: claims.schoolId,
              },
            });
          } else {
            const newGuardian = await tx.guardian.create({
              data: {
                firstNameEn: parentInfo.motherName.split(' ')[0],
                lastNameEn: parentInfo.motherName.split(' ').slice(1).join(' ') || '',
                phone: parentInfo.motherPhone,
                schoolId: claims.schoolId,
              },
            });

            await tx.studentGuardian.create({
              data: {
                studentId: id,
                guardianId: newGuardian.id,
                relation: 'Mother',
                schoolId: claims.schoolId,
              },
            });
          }
        }

        if (parentInfo.guardianName && parentInfo.guardianRelation) {
          const existingGuardian = student.guardians.find(
            sg => sg.relation?.toLowerCase() === parentInfo.guardianRelation?.toLowerCase()
          );

          if (existingGuardian) {
            await tx.guardian.update({
              where: { id: existingGuardian.guardianId },
              data: {
                firstNameEn: parentInfo.guardianName.split(' ')[0] || undefined,
                lastNameEn: parentInfo.guardianName.split(' ').slice(1).join(' ') || undefined,
                phone: parentInfo.guardianPhone || undefined,
                schoolId: claims.schoolId,
              },
            });
          } else {
            const newGuardian = await tx.guardian.create({
              data: {
                firstNameEn: parentInfo.guardianName.split(' ')[0],
                lastNameEn: parentInfo.guardianName.split(' ').slice(1).join(' ') || '',
                phone: parentInfo.guardianPhone,
                schoolId: claims.schoolId,
              },
            });

            await tx.studentGuardian.create({
              data: {
                studentId: id,
                guardianId: newGuardian.id,
                relation: parentInfo.guardianRelation,
                schoolId: claims.schoolId,
              },
            });
          }
        }
      }

      if (classId && sectionId) {
        const currentEnrollment = student.enrollments[0];

        if (currentEnrollment) {
          if (currentEnrollment.classId !== classId ||
              currentEnrollment.sectionId !== sectionId ||
              currentEnrollment.rollNumber !== rollNumber) {

            await tx.studentEnrollment.update({
              where: { id: currentEnrollment.id },
              data: {
                classId,
                sectionId,
                rollNumber: rollNumber || undefined,
                academicYear: academicYear || currentEnrollment.academicYear,
              }
            });
          }
        } else {
          await tx.studentEnrollment.create({
            data: {
              studentId: id,
              schoolId: claims.schoolId,
              classId,
              sectionId,
              rollNumber,
              academicYear: academicYear || '2025-26',
              isCurrent: true,
            }
          });
        }
      }

      return student;
    });

    const enrichedEnrollments = await Promise.all(
      updatedStudent.enrollments.map(async (enrollment) => {
        try {
          const schoolServiceResponse = await axios.get(
            `${config.services.school.url}/api/v1/school/internal/class/${enrollment.classId}`,
            {
              timeout: config.services.school.timeout
            }
          );

          const sectionResponse = await axios.get(
            `${config.services.school.url}/api/v1/school/internal/section/${enrollment.sectionId}`,
            {
              timeout: config.services.school.timeout
            }
          );

          return {
            ...enrollment,
            className: schoolServiceResponse.data.data.name || 'Unknown Class',
            sectionName: sectionResponse.data.data.name || 'Unknown Section'
          };
        } catch (error) {
          logger.warn('Failed to fetch class/section details', { error });
          return {
            ...enrollment,
            className: 'Unknown Class',
            sectionName: 'Unknown Section'
          };
        }
      })
    );

    res.status(200).json({
      success: true,
      data: {
        student: {
          ...updatedStudent,
          enrollments: enrichedEnrollments
        }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Failed to update student', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Failed to update student' },
      timestamp: new Date().toISOString()
    });
  }
};
