import { Request, Response } from 'express';
import config from '../config/config';
import axios from 'axios';
import DatabaseService from '../services/database';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getMySchoolDetailed(req: Request, res: Response): Promise<void> {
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
      const schoolResponse = await axios.get(
        `${config.services.school.url}/api/v1/school/get-detailed/${user.schoolId}`,
        {
          timeout: config.services.school.timeout,
          headers: {
            'Content-Type': 'application/json',
            ...(ctxToken ? { 'x-context-token': ctxToken } : {}),
          }
        }
      );

      if (!schoolResponse.data.success || !schoolResponse.data.data) {
        res.status(404).json({
          success: false,
          error: { message: 'School detailed data not found' },
          timestamp: new Date().toISOString()
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: schoolResponse.data.data,
        timestamp: new Date().toISOString()
      });
    } catch (schoolServiceError: any) {
      logger.error('Error calling school service for detailed data', { error: schoolServiceError.message });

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
        error: { message: 'Failed to retrieve detailed school information' },
        timestamp: new Date().toISOString()
      });
    }
  } catch (error) {
    logger.error('Error in getMySchoolDetailed', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error' },
      timestamp: new Date().toISOString()
    });
  }
}
