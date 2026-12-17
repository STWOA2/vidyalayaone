import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { createAndSendOtpToPhone, verifyOTPByUserId } from '../services/otpService';
import { generateAccessToken, generateRefreshToken } from '../utils/jwt';
import { validateInput } from '@vidyalayaone/common-utils';
import { OtpPurpose, DeviceType } from '../generated/client';
import config from '../config/config';
import { logger } from '@vidyalayaone/logger';
import { z } from 'zod';

const { prisma } = DatabaseService;

const requestOtpSchema = z.object({
  phone: z.string().min(7).max(20),
  schoolId: z.string().uuid(),
});

const verifyOtpSchema = z.object({
  phone: z.string().min(7).max(20),
  schoolId: z.string().uuid(),
  otp: z.string().length(6),
});

function getDeviceType(userAgent: string): DeviceType {
  const ua = userAgent.toLowerCase();
  if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) {
    return DeviceType.mobile;
  } else if (ua.includes('tablet') || ua.includes('ipad')) {
    return DeviceType.tablet;
  }
  return DeviceType.desktop;
}

export async function requestParentOtp(req: Request, res: Response) {
  try {
    const validation = validateInput(requestOtpSchema, req.body, res);
    if (!validation.success) return;

    const { phone, schoolId } = validation.data;

    const user = await prisma.user.findFirst({
      where: { phone, schoolId },
      include: { role: true },
    });

    if (!user || !user.role || user.role.name !== 'PARENT') {
      // Don't reveal whether the account exists
      res.status(200).json({
        success: true,
        message: 'If the phone number is registered, an OTP has been sent.',
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!user.isActive) {
      res.status(200).json({
        success: true,
        message: 'If the phone number is registered, an OTP has been sent.',
        timestamp: new Date().toISOString()
      });
      return;
    }

    await createAndSendOtpToPhone({
      phone,
      userId: user.id,
      purpose: OtpPurpose.parent_login,
      schoolId,
    });

    res.status(200).json({
      success: true,
      message: 'If the phone number is registered, an OTP has been sent.',
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Request parent OTP error', { error: error.message });
    res.status(500).json({
      success: false,
      error: { message: 'Failed to process OTP request' },
      timestamp: new Date().toISOString()
    });
  }
}

export async function verifyParentOtp(req: Request, res: Response) {
  try {
    const validation = validateInput(verifyOtpSchema, req.body, res);
    if (!validation.success) return;

    const { phone, schoolId, otp } = validation.data;

    const user = await prisma.user.findFirst({
      where: { phone, schoolId },
      include: { role: true },
    });

    if (!user || !user.role || user.role.name !== 'PARENT') {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid credentials' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const valid = await verifyOTPByUserId(user.id, otp, OtpPurpose.parent_login);
    if (!valid) {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid or expired OTP' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Mark phone as verified if not already
    if (!user.isPhoneVerified) {
      await prisma.user.update({
        where: { id: user.id },
        data: { isPhoneVerified: true, phoneVerifiedAt: new Date() },
      });
    }

    const accessToken = generateAccessToken({
      id: user.id,
      roleId: user.role.id,
      roleName: user.role.name,
      permissions: user.role.permissions || [],
      schoolId: user.schoolId ?? undefined,
    });

    const refreshTokenStr = generateRefreshToken({
      id: user.id,
      roleId: user.role.id,
      roleName: user.role.name,
      permissions: user.role.permissions || [],
      schoolId: user.schoolId ?? undefined,
    });

    const userAgent = req.headers['user-agent'] || '';
    const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0] ||
                      req.socket.remoteAddress || 'unknown';

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        schoolId: user.schoolId ?? null,
        token: refreshTokenStr,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        ipAddress: ipAddress.substring(0, 45),
        userAgent: userAgent.substring(0, 1000),
        deviceType: getDeviceType(userAgent),
        isRevoked: false,
        lastUsedAt: new Date(),
      },
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    res.status(200).json({
      success: true,
      data: {
        accessToken,
        refreshToken: refreshTokenStr,
        user: {
          id: user.id,
          roleId: user.role.id,
          roleName: user.role.name,
          username: user.username,
          schoolId: user.schoolId,
        },
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Verify parent OTP error', { error: error.message });
    res.status(500).json({
      success: false,
      error: { message: 'OTP verification failed' },
      timestamp: new Date().toISOString()
    });
  }
}
