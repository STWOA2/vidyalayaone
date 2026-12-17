import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';
import config from '../config/config';
import axios from 'axios';
import { createSchoolSchema } from '../validations/validationSchemas';

const { prisma } = DatabaseService;

export async function createSchool(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(createSchoolSchema, req.body, res);
    if (!validation.success) return;

    const { name, subdomain, address, level, board, schoolCode, phoneNumbers, email, principalName, establishedYear, language, metaData } = validation.data;
    const claims = req.claims!;

    if (!hasPermission(PERMISSIONS.SCHOOL.CREATE)) {
      res.status(403).json({
        success: false,
        error: { message: 'User does not have permission to create school' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const existingSchoolname = await prisma.school.findUnique({
      where: { name }
    });

    if (existingSchoolname) {
      res.status(409).json({
        success: false,
        error: { message: 'School with this name already exists' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const existingSubdomain = await prisma.school.findUnique({
      where: { subdomain }
    });

    if (existingSubdomain) {
      res.status(409).json({
        success: false,
        error: { message: 'Subdomain already taken' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (schoolCode) {
      const existingSchoolCode = await prisma.school.findUnique({
        where: { schoolCode }
      });

      if (existingSchoolCode) {
        res.status(409).json({
          success: false,
          error: { message: 'School code already exists' },
          timestamp: new Date().toISOString()
        });
        return;
      }
    }

    const school = await prisma.school.create({
      data: {
        name,
        subdomain,
        address: address as any,
        level,
        board,
        schoolCode,
        phoneNumbers,
        email,
        principalName,
        establishedYear,
        language,
        metaData: metaData as any,
      }
    });

    try {
      const contextToken = req.headers['x-context-token'] as string | undefined;
      const authServiceResponse = await axios.post(
        `${config.services.auth.url}/api/v1/auth/update-admin-with-schoolId`,
        { schoolId: school.id, userId: claims.sub },
        {
          timeout: config.services.auth.timeout,
          headers: contextToken ? { 'x-context-token': contextToken } : {},
        }
      );

      if (!authServiceResponse.data.success) {
        await prisma.school.delete({ where: { id: school.id } });
        res.status(500).json({
          success: false,
          error: { message: 'Failed to update user school association. School creation rolled back.' },
          timestamp: new Date().toISOString()
        });
        return;
      }
    } catch (authServiceError: any) {
      logger.error('Auth service error during school creation', { error: authServiceError.message, schoolId: school.id });

      try {
        await prisma.school.delete({ where: { id: school.id } });
      } catch (rollbackError) {
        logger.error('Rollback error after auth service failure', { error: rollbackError, schoolId: school.id });
      }

      res.status(500).json({
        success: false,
        error: {
          message: 'Failed to update user school association. School creation rolled back.',
          details: authServiceError.response?.data?.error?.message || authServiceError.message
        },
        timestamp: new Date().toISOString()
      });
      return;
    }

    logger.info('School created', { schoolId: school.id, subdomain: school.subdomain, createdBy: claims.sub });

    res.status(201).json({
      success: true,
      message: 'School created successfully.',
      data: {
        school: {
          id: school.id,
          name: school.name,
          subdomain: school.subdomain,
          address: school.address,
          level: school.level,
          board: school.board,
          schoolCode: school.schoolCode,
          phoneNumbers: school.phoneNumbers,
          email: school.email,
          principalName: school.principalName,
          establishedYear: school.establishedYear,
          full_url: `https://${school.subdomain}.vidyalayaone.com`,
        },
        createdBy: { id: claims.sub },
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Create school error', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Failed to create school' },
      timestamp: new Date().toISOString()
    });
  }
}
