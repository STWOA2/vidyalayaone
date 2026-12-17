import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import DatabaseService from '../services/database';
import { generateAccessToken, generateRefreshToken } from '../utils/jwt';
import { validateInput } from '@vidyalayaone/common-utils';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { loginSchema } from '../validations/validationSchemas';
import { DeviceType } from '../generated/client';
import config from '../config/config';
import { fetchUserByUsernameAndContext } from '../utils/fetchUserBasedOnContext';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

function getDeviceType(userAgent: string): DeviceType {
  const ua = userAgent.toLowerCase();
  if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) {
    return DeviceType.mobile;
  } else if (ua.includes('tablet') || ua.includes('ipad')) {
    return DeviceType.tablet;
  }
  return DeviceType.desktop;
}

function getClientIP(req: Request): string {
  return (req.headers['x-forwarded-for'] as string)?.split(',')[0] ||
         req.socket.remoteAddress ||
         'unknown';
}

function parseRefreshTokenExpiration(expiresIn: string): number {
  const match = expiresIn.match(/^(\d+)([dhm])$/);
  if (!match) return 7;
  const value = parseInt(match[1], 10);
  const unit = match[2];
  switch (unit) {
    case 'd': return value;
    case 'h': return value / 24;
    case 'm': return value / (24 * 60);
    default: return 7;
  }
}

function getSchoolContextFromHeaders(req: Request) {
  const context = (req.headers['x-context'] as string) || 'platform';
  const schoolId = req.headers['x-school-id'] as string | undefined;
  return { context, schoolId: schoolId || null };
}

export async function login(req: Request, res: Response) {
  try {
    const validation = validateInput(loginSchema, req.body, res);
    if (!validation.success) return;

    const { username, password } = validation.data;
    const { context, schoolId } = getSchoolContextFromHeaders(req);

    const user = await fetchUserByUsernameAndContext(res, prisma, username, context, schoolId ?? undefined);
    if (!user) return;

    const role = await prisma.role.findUnique({ where: { id: user.roleId } });
    if (!role) {
      res.status(500).json({
        success: false,
        error: { message: 'User role not found. Please contact support.' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (context === 'platform') {
      const hasLoginPermission = hasPermission(PERMISSIONS.PLATFORM.LOGIN, { permissions: role.permissions });
      if (!hasLoginPermission) {
        res.status(403).json({
          success: false,
          error: { message: 'User does not have permission to login on platform' },
          timestamp: new Date().toISOString()
        });
        return;
      }
    }

    if (!user.passwordHash) {
      res.status(401).json({
        success: false,
        error: { message: 'Password login not available for this account' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid username or password' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const accessToken = generateAccessToken({
      id: user.id,
      roleId: user.roleId!,
      roleName: role.name,
      permissions: role.permissions || [],
      schoolId: user.schoolId ?? undefined,
    });
    const refreshTokenStr = generateRefreshToken({
      id: user.id,
      roleId: user.roleId!,
      roleName: role.name,
      permissions: role.permissions || [],
      schoolId: user.schoolId ?? undefined,
    });

    const ipAddress = getClientIP(req);
    const userAgent = req.headers['user-agent'] || '';
    const deviceType = getDeviceType(userAgent);

    const refreshTokenExpiresAt = new Date();
    const daysToAdd = parseRefreshTokenExpiration(config.jwt.refreshExpiresIn);
    refreshTokenExpiresAt.setDate(refreshTokenExpiresAt.getDate() + daysToAdd);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        schoolId: user.schoolId ?? null,
        token: refreshTokenStr,
        expiresAt: refreshTokenExpiresAt,
        ipAddress: ipAddress.substring(0, 45),
        userAgent: userAgent.substring(0, 1000),
        deviceType,
        isRevoked: false,
        lastUsedAt: new Date()
      }
    });

    await prisma.refreshToken.deleteMany({
      where: {
        userId: user.id,
        OR: [
          { expiresAt: { lt: new Date() } },
          { isRevoked: true }
        ]
      }
    });

    res.status(200).json({
      success: true,
      data: {
        accessToken,
        refreshToken: refreshTokenStr,
        user: {
          id: user.id,
          roleId: user.roleId,
          roleName: role.name,
          username: user.username,
          schoolId: user.schoolId,
        }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Login error', { error: error.message });
    res.status(500).json({
      success: false,
      error: { message: 'Login failed' },
      timestamp: new Date().toISOString()
    });
  }
}
