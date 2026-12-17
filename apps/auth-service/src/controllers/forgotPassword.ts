import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { createAndSendOtpToEmail } from '../services/otpService';
import { validateInput } from '@vidyalayaone/common-utils';
import { forgotPasswordSchema } from '../validations/validationSchemas';
import { OtpPurpose } from '../generated/client';
import { fetchUserByUsernameAndContext } from '../utils/fetchUserBasedOnContext';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

function getSchoolContextFromHeaders(req: any) {
  const context = (req.headers['x-context'] as string) || 'platform';
  const schoolId = req.headers['x-school-id'] as string | undefined;
  return { context, schoolId: schoolId || null };
}

export async function forgotPassword(req: Request, res: Response) {
  try {
    const validation = validateInput(forgotPasswordSchema, req.body, res);
    if (!validation.success) return;

    const { username } = validation.data;
    const { context, schoolId } = getSchoolContextFromHeaders(req);

    const user = await fetchUserByUsernameAndContext(res, prisma, username, context, schoolId ?? undefined);
    if (!user) return;

    if (user.email) {
      await createAndSendOtpToEmail({
        userId: user.id,
        email: user.email,
        purpose: OtpPurpose.password_reset,
        schoolId: user.schoolId ?? undefined,
      });
    } else {
      res.status(400).json({
        success: false,
        error: { message: 'No email address associated with this account' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: `OTP sent to ${user.email}. Please check your inbox.`,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Forgot password error', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Failed to process forgot password' },
      timestamp: new Date().toISOString()
    });
  }
}
