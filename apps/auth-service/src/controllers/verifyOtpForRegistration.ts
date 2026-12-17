import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { verifyOTPByUserId } from '../services/otpService';
import { validateInput } from '@vidyalayaone/common-utils';
import { verifyOtpForRegistrationSchema } from '../validations/validationSchemas';
import { OtpPurpose } from '../generated/client';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function verifyOtpForRegistration(req: Request, res: Response) {
  try {
    const validation = validateInput(verifyOtpForRegistrationSchema, req.body, res);
    if (!validation.success) return;
    const { username, otp } = validation.data;
    const context = (req.headers['x-context'] as string) || 'platform';

    if (context !== 'platform') {
      res.status(400).json({
        success: false,
        error: { message: 'Provided context must be platform' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const user = await prisma.user.findFirst({
      where: { username, schoolId: null },
    });
    if (!user) {
      res.status(404).json({
        success: false,
        error: { message: 'User not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (user.isEmailVerified) {
      res.status(400).json({
        success: false,
        error: { message: 'User is already verified' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const valid = await verifyOTPByUserId(user.id, otp, OtpPurpose.registration);
    if (!valid) {
      res.status(400).json({
        success: false,
        error: { message: 'Invalid or expired OTP' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        isEmailVerified: true,
        emailVerifiedAt: new Date()
      }
    });

    res.status(200).json({
      success: true,
      message: 'User verified successfully.',
      data: {},
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Verify OTP error', { error: error.message });
    res.status(500).json({
      success: false,
      error: { message: 'OTP verification failed' },
      timestamp: new Date().toISOString()
    });
  }
}
