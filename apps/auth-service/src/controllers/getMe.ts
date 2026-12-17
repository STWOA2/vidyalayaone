import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getMe(req: Request, res: Response): Promise<void> {
  try {
    const claims = req.claims;
    if (!claims) {
      res.status(401).json({
        success: false,
        error: { message: 'Unauthenticated' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const userId = claims.sub;

    if (!claims.schoolId) {
      const hasGetMePermission = hasPermission(PERMISSIONS.PLATFORM.GET_ME, { permissions: claims.permissions });
      if (!hasGetMePermission) {
        res.status(403).json({
          success: false,
          error: { message: 'Forbidden' },
          timestamp: new Date().toISOString()
        });
        return;
      }
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phone: true,
        username: true,
        role: true,
        schoolId: true,
        isEmailVerified: true,
        createdAt: true,
        updatedAt: true,
        email: true,
      }
    });

    res.status(200).json({
      success: true,
      user,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Failed to get user information', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Failed to get user information' },
      timestamp: new Date().toISOString()
    });
  }
}
