import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import axios from 'axios';
import config from '../config/config';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

interface SubjectDetail {
  id: string;
  name: string;
  code: string;
}

interface SubjectDetailMap {
  [key: string]: SubjectDetail;
}

export async function getAllTeachers(req: Request, res: Response) {
  try {
    const {
      nationality = 'all',
      gender = 'all',
      maritalStatus = 'all',
      hasSubjects = 'all'
    } = req.query;

    const claims = req.claims;
    if (!claims) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (typeof nationality !== 'string' || typeof gender !== 'string' ||
        typeof maritalStatus !== 'string' || typeof hasSubjects !== 'string') {
      res.status(400).json({
        success: false,
        error: { message: 'Invalid query parameters' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!hasPermission(PERMISSIONS.TEACHER.VIEW)) {
      res.status(403).json({
        success: false,
        error: { message: 'You do not have permission to view teachers' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const whereClause: any = {
      schoolId: claims.schoolId
    };

    if (nationality !== 'all') {
      whereClause.nationality = nationality;
    }

    if (gender !== 'all') {
      whereClause.gender = gender.toUpperCase();
    }

    if (maritalStatus !== 'all') {
      whereClause.maritalStatus = maritalStatus.toUpperCase();
    }

    if (hasSubjects === 'yes') {
      whereClause.subjectIds = {
        not: {
          isEmpty: true
        }
      };
    } else if (hasSubjects === 'no') {
      whereClause.OR = [
        { subjectIds: { isEmpty: true } },
        { subjectIds: { equals: [] } }
      ];
    }

    const teachers = await prisma.teacher.findMany({
      where: whereClause,
      orderBy: [
        { firstNameEn: 'asc' },
        { lastNameEn: 'asc' }
      ],
      include: {
        documents: {
          select: {
            id: true,
            name: true,
            type: true,
            isVerified: true
          }
        }
      }
    });

    const allSubjectIds = Array.from(
      new Set(
        teachers.flatMap(teacher => teacher.subjectIds || [])
      )
    );

    let subjectDetailsMap: SubjectDetailMap = {};
    if (allSubjectIds.length > 0) {
      try {
        const subjectsResponse = await axios.post(
          `${config.services.school.url}/api/v1/internal/subjects/bulk`,
          {
            subjectIds: allSubjectIds,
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
          const subjects = subjectsResponse.data.data.subjects;
          subjectDetailsMap = subjects.reduce((map: SubjectDetailMap, subject: SubjectDetail) => {
            map[subject.id] = subject;
            return map;
          }, {});
        }
      } catch (error) {
        logger.warn('Failed to fetch subject details from school service', { error });
      }
    }

    const teachersWithDetails = teachers.map(teacher => {
      const subjects = (teacher.subjectIds || []).map(subjectId => {
        const subjectDetail = subjectDetailsMap[subjectId];
        return subjectDetail ? {
          id: subjectDetail.id,
          name: subjectDetail.name,
          code: subjectDetail.code
        } : {
          id: subjectId,
          name: 'Unknown Subject',
          code: 'N/A'
        };
      });

      return {
        id: teacher.id,
        userId: teacher.userId,
        employeeId: teacher.employeeId,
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
        subjects,
        documentCount: teacher.documents.length,
        verifiedDocumentCount: teacher.documents.filter(doc => doc.isVerified).length,
        createdAt: teacher.createdAt,
        updatedAt: teacher.updatedAt
      };
    });

    const summary = {
      totalTeachers: teachersWithDetails.length,
      genderDistribution: {
        male: teachersWithDetails.filter(t => t.gender === 'MALE').length,
        female: teachersWithDetails.filter(t => t.gender === 'FEMALE').length,
        other: teachersWithDetails.filter(t => t.gender === 'OTHER').length,
        unspecified: teachersWithDetails.filter(t => !t.gender).length
      },
      maritalStatusDistribution: {
        single: teachersWithDetails.filter(t => t.maritalStatus === 'SINGLE').length,
        married: teachersWithDetails.filter(t => t.maritalStatus === 'MARRIED').length,
        divorced: teachersWithDetails.filter(t => t.maritalStatus === 'DIVORCED').length,
        widowed: teachersWithDetails.filter(t => t.maritalStatus === 'WIDOWED').length,
        unspecified: teachersWithDetails.filter(t => !t.maritalStatus).length
      },
      subjectAssignment: {
        withSubjects: teachersWithDetails.filter(t => t.subjects.length > 0).length,
        withoutSubjects: teachersWithDetails.filter(t => t.subjects.length === 0).length
      },
      experienceDistribution: {
        fresher: teachersWithDetails.filter(t => (t.experienceYears || 0) === 0).length,
        experienced: teachersWithDetails.filter(t => (t.experienceYears || 0) > 0 && (t.experienceYears || 0) <= 5).length,
        senior: teachersWithDetails.filter(t => (t.experienceYears || 0) > 5 && (t.experienceYears || 0) <= 10).length,
        expert: teachersWithDetails.filter(t => (t.experienceYears || 0) > 10).length
      }
    };

    res.status(200).json({
      success: true,
      data: {
        teachers: teachersWithDetails,
        summary,
        filters: {
          nationality,
          gender,
          maritalStatus,
          hasSubjects
        }
      },
      message: 'Teachers retrieved successfully',
      timestamp: new Date().toISOString()
    });

  } catch (error: any) {
    logger.error('Failed to fetch teachers', { error });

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
      error: { message: 'Internal server error occurred while fetching teachers' },
      timestamp: new Date().toISOString()
    });
  }
}
