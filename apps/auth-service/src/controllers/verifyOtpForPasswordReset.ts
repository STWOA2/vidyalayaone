import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { verifyOTPByUserId } from '../services/otpService';
import { validateInput } from '@vidyalayaone/common-utils';
import { verifyOtpForPasswordResetSchema } from '../validations/validationSchemas';
import { OtpPurpose } from '../generated/client';
import { generateResetToken } from '../utils/jwt';
import { fetchUserByUsernameAndContext } from '../utils/fetchUserBasedOnContext';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

function getSchoolContextFromHeaders(req: any) {
  const context = (req.headers['x-context'] as string) || 'platform';
  const schoolId = req.headers['x-school-id'] as string | undefined;
  return { context, schoolId: schoolId || null };
}

export async function verifyOtpForPasswordReset(req: Request, res: Response) {
  try {
    const validation = validateInput(verifyOtpForPasswordResetSchema, req.body, res);
    if (!validation.success) return;

    const { username, otp } = validation.data;
    const { context, schoolId } = getSchoolContextFromHeaders(req);

    const user = await fetchUserByUsernameAndContext(res, prisma, username, context, schoolId ?? undefined);
    if (!user) return;

    const valid = await verifyOTPByUserId(user.id, otp, OtpPurpose.password_reset);
    if (!valid) {
      res.status(400).json({
        success: false,
        error: { message: 'Invalid or expired OTP' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const resetToken = generateResetToken(user.id);

    res.status(200).json({
      success: true,
      message: 'OTP verified. Use the token to reset password.',
      data: { resetToken },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Error verifying OTP for password reset', { error: error.message });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error' },
      timestamp: new Date().toISOString()
    });
  }
}
