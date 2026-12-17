import { Request, Response } from 'express';
import config from '../config/config';
import axios from 'axios';
import DatabaseService from '../services/database';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

interface SchoolResponse {
  success: boolean;
  data?: {
    school: {
      id: string;
      name: string;
      email: string | null;
      phoneNumbers: string[];
      address: {
        city: string;
        state: string;
      } | null;
      isActive: boolean;
      metaData: any;
    };
  };
  error?: any;
}

export async function getMySchool(req: Request, res: Response): Promise<void> {
  try {
    const claims = req.claims;
    if (!claims) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: { schoolId: true }
    });

    if (!user?.schoolId) {
      res.status(404).json({
        success: false,
        error: { message: 'No school associated with this user' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    try {
      const ctxToken = req.headers['x-context-token'] as string;
      const schoolResponse = await axios.get<SchoolResponse>(
        `${config.services.school.url}/api/v1/school/get-by-id/${user.schoolId}`,
        {
          timeout: config.services.school.timeout,
          headers: {
            'Content-Type': 'application/json',
            ...(ctxToken ? { 'x-context-token': ctxToken } : {}),
          }
        }
      );

      if (!schoolResponse.data.success || !schoolResponse.data.data?.school) {
        res.status(404).json({
          success: false,
          error: { message: 'School not found' },
          timestamp: new Date().toISOString()
        });
        return;
      }

      const school = schoolResponse.data.data.school;
      const metaData = school.metaData || {};
      const plan = metaData.plan || null;

      res.status(200).json({
        success: true,
        data: {
          school: {
            id: school.id,
            name: school.name,
            email: school.email,
            phone: school.phoneNumbers || [],
            city: school.address?.city || '',
            state: school.address?.state || '',
            isActive: school.isActive,
            plan,
          }
        },
        timestamp: new Date().toISOString()
      });
    } catch (schoolServiceError: any) {
      logger.error('Error calling school service', { error: schoolServiceError.message });

      if (schoolServiceError.response?.status === 404) {
        res.status(404).json({
          success: false,
          error: { message: 'School not found' },
          timestamp: new Date().toISOString()
        });
        return;
      }

      res.status(500).json({
        success: false,
        error: { message: 'Failed to retrieve school information' },
        timestamp: new Date().toISOString()
      });
    }
  } catch (error) {
    logger.error('Error in getMySchool', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error' },
      timestamp: new Date().toISOString()
    });
  }
}
