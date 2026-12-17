import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { validateInput } from '@vidyalayaone/common-utils';
import { refreshTokenSchema } from '../validations/validationSchemas';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function refreshToken(req: Request, res: Response) {
  try {
    const validation = validateInput(refreshTokenSchema, req.body, res);
    if (!validation.success) return;

    const { refreshToken } = validation.data;

    const payload = verifyRefreshToken(refreshToken);
    if (typeof payload === 'string') {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid refresh token format' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const tokenRecord = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });

    if (!tokenRecord || tokenRecord.userId !== payload.id) {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid refresh token' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (tokenRecord.isRevoked) {
      res.status(401).json({
        success: false,
        error: { message: 'Refresh token has been revoked' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (tokenRecord.expiresAt < new Date()) {
      await prisma.refreshToken.delete({ where: { token: refreshToken } });
      res.status(401).json({
        success: false,
        error: { message: 'Refresh token expired' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Reload user, role, permissions from DB (not from old token claims)
    const user = await prisma.user.findUnique({
      where: { id: tokenRecord.userId },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      await prisma.refreshToken.update({
        where: { token: refreshToken },
        data: { isRevoked: true },
      });
      res.status(401).json({
        success: false,
        error: { message: 'User not found or inactive' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!user.role) {
      res.status(500).json({
        success: false,
        error: { message: 'User role not found. Please contact support.' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const newAccessToken = generateAccessToken({
      id: user.id,
      roleId: user.role.id,
      roleName: user.role.name,
      permissions: user.role.permissions || [],
      schoolId: user.schoolId ?? undefined,
    });

    const newRefreshTokenStr = generateRefreshToken({
      id: user.id,
      roleId: user.role.id,
      roleName: user.role.name,
      permissions: user.role.permissions || [],
      schoolId: user.schoolId ?? undefined,
    });

    await prisma.refreshToken.update({
      where: { token: refreshToken },
      data: {
        token: newRefreshTokenStr,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        lastUsedAt: new Date(),
      }
    });

    res.status(200).json({
      success: true,
      data: {
        accessToken: newAccessToken,
        refreshToken: newRefreshTokenStr,
        tokenRotated: true,
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Refresh token error', { error: error.message });

    if (error.message?.includes('Invalid') || error.message?.includes('expired')) {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid or expired refresh token' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: { message: 'Internal server error' },
      timestamp: new Date().toISOString()
    });
  }
}
