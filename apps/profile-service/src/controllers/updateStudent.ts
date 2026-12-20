import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@noviq/common-utils';
import { updateStudentSchema } from '../validations/validationSchemas';
import { PERMISSIONS, hasPermission } from '@noviq/common-utils';
import axios from 'axios';
import config from '../config/config';
import { logger } from '@noviq/logger';
import { checkChangedValue, findGuardian, FieldIssue } from '../utils/uaeFieldChanges';
import { getCurrentAcademicYear } from '../utils/academicYear';
import { guardianDetails, isVisaSponsor } from '../utils/guardianDetails';
import { mergeStudentProfileMeta } from '../utils/studentProfileMeta';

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

    // Phones and Emirates IDs: a value equal to the stored one is kept, so records saved before the UAE checks
    // can still be edited; a new or changed value must be a valid UAE mobile / Emirates ID.
    const uaeIssues: FieldIssue[] = [];
    const checkedEmiratesId = checkChangedValue(emiratesId, existingStudent.emiratesId, 'emiratesId', ['emiratesId'], uaeIssues);
    if (contactInfo) {
      const storedContact = (existingStudent.contactInfo as Record<string, string | undefined> | null) || {};
      contactInfo.primaryPhone =
        checkChangedValue(contactInfo.primaryPhone, storedContact.primaryPhone ?? storedContact.phone, 'mobile', ['contactInfo', 'primaryPhone'], uaeIssues)
        ?? contactInfo.primaryPhone;
    }
    if (parentInfo) {
      const info = parentInfo as Record<string, string | undefined>;
      const people: [string, string | undefined][] = [['father', 'father'], ['mother', 'mother'], ['guardian', parentInfo.guardianRelation]];
      for (const [who, relation] of people) {
        const stored = findGuardian(existingStudent.guardians, relation);
        info[`${who}Phone`] = checkChangedValue(info[`${who}Phone`], stored?.phone, 'mobile', ['parentInfo', `${who}Phone`], uaeIssues);
        info[`${who}EmiratesId`] = checkChangedValue(info[`${who}EmiratesId`], stored?.emiratesId, 'emiratesId', ['parentInfo', `${who}EmiratesId`], uaeIssues);
      }
    }
    if (uaeIssues.length > 0) {
      res.status(400).json({
        success: false,
        error: { message: 'Zod input validation failed', issues: uaeIssues },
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
          emiratesId: checkedEmiratesId,
          admissionNumber: admissionNumber || undefined,
          bloodGroup: bloodGroup || undefined,
          nationality: nationality || undefined,
          metaData: mergeStudentProfileMeta(existingStudent.metaData, { category, religion }),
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
                emiratesId: parentInfo.fatherEmiratesId || undefined,
                ...guardianDetails(parentInfo, 'father'),
                schoolId: claims.schoolId,
              },
            });
          } else {
            const newGuardian = await tx.guardian.create({
              data: {
                firstNameEn: parentInfo.fatherName.split(' ')[0],
                lastNameEn: parentInfo.fatherName.split(' ').slice(1).join(' ') || '',
                phone: parentInfo.fatherPhone,
                emiratesId: parentInfo.fatherEmiratesId,
                ...guardianDetails(parentInfo, 'father'),
                schoolId: claims.schoolId,
              },
            });

            await tx.studentGuardian.create({
              data: {
                studentId: id,
                guardianId: newGuardian.id,
                relation: 'Father',
                isVisaSponsor: isVisaSponsor(parentInfo, 'father'),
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
                emiratesId: parentInfo.motherEmiratesId || undefined,
                ...guardianDetails(parentInfo, 'mother'),
                schoolId: claims.schoolId,
              },
            });
          } else {
            const newGuardian = await tx.guardian.create({
              data: {
                firstNameEn: parentInfo.motherName.split(' ')[0],
                lastNameEn: parentInfo.motherName.split(' ').slice(1).join(' ') || '',
                phone: parentInfo.motherPhone,
                emiratesId: parentInfo.motherEmiratesId,
                ...guardianDetails(parentInfo, 'mother'),
                schoolId: claims.schoolId,
              },
            });

            await tx.studentGuardian.create({
              data: {
                studentId: id,
                guardianId: newGuardian.id,
                relation: 'Mother',
                isVisaSponsor: isVisaSponsor(parentInfo, 'mother'),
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
                emiratesId: parentInfo.guardianEmiratesId || undefined,
                ...guardianDetails(parentInfo, 'guardian'),
                schoolId: claims.schoolId,
              },
            });
          } else {
            const newGuardian = await tx.guardian.create({
              data: {
                firstNameEn: parentInfo.guardianName.split(' ')[0],
                lastNameEn: parentInfo.guardianName.split(' ').slice(1).join(' ') || '',
                phone: parentInfo.guardianPhone,
                emiratesId: parentInfo.guardianEmiratesId,
                ...guardianDetails(parentInfo, 'guardian'),
                schoolId: claims.schoolId,
              },
            });

            await tx.studentGuardian.create({
              data: {
                studentId: id,
                guardianId: newGuardian.id,
                relation: parentInfo.guardianRelation,
                isVisaSponsor: isVisaSponsor(parentInfo, 'guardian'),
                schoolId: claims.schoolId,
              },
            });
          }
        }
      }

      if (parentInfo?.visaSponsor) {
        const links = await tx.studentGuardian.findMany({ where: { studentId: id } });
        const sponsorRelation = parentInfo.visaSponsor === 'GUARDIAN' ? parentInfo.guardianRelation?.toLowerCase() : parentInfo.visaSponsor.toLowerCase();
        for (const link of links) {
          const relation = link.relation?.toLowerCase();
          const isSponsor = parentInfo.visaSponsor === 'NONE'
            ? false
            : parentInfo.visaSponsor === 'GUARDIAN' && !sponsorRelation
            ? relation !== 'father' && relation !== 'mother'
            : relation === sponsorRelation;
          if (link.isVisaSponsor !== isSponsor) {
            await tx.studentGuardian.update({ where: { id: link.id }, data: { isVisaSponsor: isSponsor } });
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
              academicYear: academicYear || getCurrentAcademicYear(),
              isCurrent: true,
            }
          });
        }
      }

      // Re-read so the response shows the guardian and enrollment changes made above.
      return tx.student.findUniqueOrThrow({
        where: { id },
        include: {
          guardians: { include: { guardian: true } },
          enrollments: { where: { isCurrent: true } },
          documents: true,
        },
      });
    });

    const enrichedEnrollments = await Promise.all(
      updatedStudent.enrollments.map(async (enrollment) => {
        try {
          const schoolServiceResponse = await axios.get(
            `${config.services.school.url}/api/v1/school/internal/class/${enrollment.classId}`,
            {
              timeout: config.services.school.timeout,
              // School-service internal routes need the caller context token
              headers: { "x-context-token": req.headers["x-context-token"] as string }
            }
          );

          const sectionResponse = await axios.get(
            `${config.services.school.url}/api/v1/school/internal/section/${enrollment.sectionId}`,
            {
              timeout: config.services.school.timeout,
              // School-service internal routes need the caller context token
              headers: { "x-context-token": req.headers["x-context-token"] as string }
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
