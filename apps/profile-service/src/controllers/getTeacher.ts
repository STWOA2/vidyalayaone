import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import axios from 'axios';
import config from '../config/config';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getTeacher(req: Request, res: Response) {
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

    const claims = req.claims;
    if (!claims) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!hasPermission(PERMISSIONS.TEACHER.VIEW)) {
      res.status(403).json({
        success: false,
        error: { message: 'You do not have permission to view teacher details' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const teacher = await prisma.teacher.findFirst({
      where: {
        id,
        schoolId: claims.schoolId
      },
      include: {
        documents: true
      }
    });

    if (!teacher) {
      res.status(404).json({
        success: false,
        error: { message: 'Teacher not found or does not belong to this school' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    let userDetails = null;
    try {
      const userResponse = await axios.get(
        `${config.services.auth.url}/api/v1/internal/users/${teacher.userId}`,
        {
          timeout: config.services.auth.timeout,
          headers: {
            'x-context-token': req.headers['x-context-token'] as string
          }
        }
      );

      if (userResponse.data?.success) {
        userDetails = userResponse.data.data.user;
      }
    } catch (error) {
      logger.warn('Failed to fetch user details from auth service', { error });
    }

    let subjectDetails: any[] = [];
    if (teacher.subjectIds && teacher.subjectIds.length > 0) {
      try {
        const subjectsResponse = await axios.post(
          `${config.services.school.url}/api/v1/internal/subjects/bulk`,
          {
            subjectIds: teacher.subjectIds,
            schoolId: claims.schoolId
          },
          {
            timeout: config.services.school.timeout,
            headers: {
              'x-context-token': req.headers['x-context-token'] as string
            }
          }
        );

        if (subjectsResponse.data?.success) {
          subjectDetails = subjectsResponse.data.data.subjects;
        }
      } catch (error) {
        logger.warn('Failed to fetch subject details from school service', { error });
      }
    }

    const responseData = {
      teacher: {
        id: teacher.id,
        userId: teacher.userId,
        employeeId: teacher.employeeId,
        schoolId: teacher.schoolId,
        firstNameEn: teacher.firstNameEn,
        lastNameEn: teacher.lastNameEn,
        firstNameAr: teacher.firstNameAr,
        lastNameAr: teacher.lastNameAr,
        fullName: `${teacher.firstNameEn} ${teacher.lastNameEn}`,
        gender: teacher.gender,
        bloodGroup: teacher.bloodGroup,
        maritalStatus: teacher.maritalStatus,
        dateOfBirth: teacher.dateOfBirth,
        nationality: teacher.nationality,
        qualifications: teacher.qualifications,
        experienceYears: teacher.experienceYears,
        joiningDate: teacher.joiningDate,
        salary: teacher.salary,
        address: teacher.address,
        subjectIds: teacher.subjectIds,
        subjects: subjectDetails,
        documents: teacher.documents,
        metaData: teacher.metaData,
        createdAt: teacher.createdAt,
        updatedAt: teacher.updatedAt
      },
      userDetails: userDetails ? {
        username: userDetails.username,
        email: userDetails.email,
        phone: userDetails.phone,
        isActive: userDetails.isActive,
        lastLogin: userDetails.lastLogin
      } : null
    };

    res.status(200).json({
      success: true,
      data: responseData,
      message: 'Teacher details retrieved successfully',
      timestamp: new Date().toISOString()
    });

  } catch (error: any) {
    logger.error('Failed to fetch teacher', { error });

    if (error.code && error.code.startsWith('P')) {
      res.status(400).json({
        success: false,
        error: { message: 'Database error occurred', details: error.message },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: { message: 'Internal server error occurred while fetching teacher' },
      timestamp: new Date().toISOString()
    });
  }
}
