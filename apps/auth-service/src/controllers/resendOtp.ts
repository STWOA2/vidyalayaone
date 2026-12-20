import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { createAndSendOtpToEmail } from '../services/otpService';
import { validateInput } from '@noviq/common-utils';
import { resendOtpSchema } from '../validations/validationSchemas';
import { OtpPurpose } from '../generated/client/'
import { fetchUserByUsernameAndContext } from '../utils/fetchUserBasedOnContext';

const { prisma } = DatabaseService;

export async function resendOtp(req: Request, res: Response) {
  try {
    const validation = validateInput(resendOtpSchema, req.body, res);
    if (!validation.success) return;

    const { username, purpose } = validation.data;

    // Usernames are unique per school only: resolve the user in the request's context, as login does.
    const context = (req.headers['x-context'] as string) || 'platform';
    const schoolId = req.headers['x-school-id'] as string | undefined;
    const user = await fetchUserByUsernameAndContext(res, prisma, username, context, schoolId, { requireVerified: false });
    if (!user) return; // response already sent (404 / invalid context)

    if (purpose === 'registration' && user.isEmailVerified) {
      res.status(400).json({
        success: false,
        error: { message: 'User already verified' },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Resend OTP
    await createAndSendOtpToEmail({
      userId: user.id,
      email: user.email!,
      purpose: purpose as OtpPurpose,
    });

    res.status(200).json({
      success: true,
      message: 'OTP resent successfully',
      data: {},
      timestamp: new Date().toISOString(),
    });
    return;
  } catch (error: any) {
    console.error('Resend OTP error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error' },
      timestamp: new Date().toISOString(),
    });
    return;
  }
}
