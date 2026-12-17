import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getStudentApplications(req: Request, res: Response) {
  try {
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
        error: { message: 'You do not have permission to view student applications' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Fetch all students for the school grouped by status
    const [acceptedStudents, rejectedStudents, pendingStudents] = await Promise.all([
      // Accepted students
      prisma.student.findMany({
        where: {
          schoolId,
          status: 'ACCEPTED'
        },
        select: {
          id: true,
          userId: true,
          admissionNumber: true,
          firstNameEn: true,
          lastNameEn: true,
          profilePhoto: true,
          admissionDate: true,
          dateOfBirth: true,
          gender: true,
          nationality: true,
          contactInfo: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          guardians: {
            include: {
              guardian: {
                select: {
                  firstNameEn: true,
                  lastNameEn: true,
                  phone: true,
                  email: true
                }
              }
            }
          },
          enrollments: {
            where: { isCurrent: true },
            select: {
              classId: true,
              sectionId: true,
              rollNumber: true,
              academicYear: true
            }
          }
        },
        orderBy: [
          { createdAt: 'desc' },
          { firstNameEn: 'asc' },
          { lastNameEn: 'asc' }
        ]
      }),

      // Rejected students
      prisma.student.findMany({
        where: {
          schoolId,
          status: 'REJECTED'
        },
        select: {
          id: true,
          userId: true,
          firstNameEn: true,
          lastNameEn: true,
          profilePhoto: true,
          dateOfBirth: true,
          gender: true,
          nationality: true,
          contactInfo: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          guardians: {
            include: {
              guardian: {
                select: {
                  firstNameEn: true,
                  lastNameEn: true,
                  phone: true,
                  email: true
                }
              }
            }
          }
        },
        orderBy: [
          { updatedAt: 'desc' },
          { firstNameEn: 'asc' },
          { lastNameEn: 'asc' }
        ]
      }),

      // Pending students
      prisma.student.findMany({
        where: {
          schoolId,
          status: 'PENDING'
        },
        select: {
          id: true,
          userId: true,
          firstNameEn: true,
          lastNameEn: true,
          profilePhoto: true,
          dateOfBirth: true,
          gender: true,
          nationality: true,
          contactInfo: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          guardians: {
            include: {
              guardian: {
                select: {
                  firstNameEn: true,
                  lastNameEn: true,
                  phone: true,
                  email: true
                }
              }
            }
          }
        },
        orderBy: [
          { createdAt: 'desc' },
          { firstNameEn: 'asc' },
          { lastNameEn: 'asc' }
        ]
      })
    ]);

    // Format the response data
    const formatStudentData = (students: any[]) => {
      return students.map(student => ({
        id: student.id,
        userId: student.userId,
        admissionNumber: student.admissionNumber,
        firstNameEn: student.firstNameEn,
        lastNameEn: student.lastNameEn,
        profilePhoto: student.profilePhoto,
        admissionDate: student.admissionDate,
        dateOfBirth: student.dateOfBirth,
        gender: student.gender,
        nationality: student.nationality,
        contactInfo: student.contactInfo,
        status: student.status,
        createdAt: student.createdAt,
        updatedAt: student.updatedAt,
        guardians: student.guardians?.map((sg: any) => ({
          relation: sg.relation,
          guardian: sg.guardian
        })) || [],
        currentEnrollment: student.enrollments?.[0] || null
      }));
    };

    const formattedAcceptedStudents = formatStudentData(acceptedStudents);
    const formattedRejectedStudents = formatStudentData(rejectedStudents);
    const formattedPendingStudents = formatStudentData(pendingStudents);

    res.status(200).json({
      success: true,
      data: {
        acceptedStudents: formattedAcceptedStudents,
        rejectedStudents: formattedRejectedStudents,
        pendingStudents: formattedPendingStudents,
        summary: {
          totalAccepted: formattedAcceptedStudents.length,
          totalRejected: formattedRejectedStudents.length,
          totalPending: formattedPendingStudents.length,
          totalApplications: formattedAcceptedStudents.length + formattedRejectedStudents.length + formattedPendingStudents.length
        },
        schoolId
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Error fetching student applications', { error });
    
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while fetching student applications' },
      timestamp: new Date().toISOString()
    });
  }
}
