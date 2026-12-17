import { generateOTP, hashOTP } from '../utils/otp';
import EmailService from './emailService';
import SmsService from './smsService';
import config from '../config/config';
import DatabaseService from '../services/database';
import { OtpPurpose } from '../generated/client';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

interface CreateAndSendOtpToPhoneArgs {
  phone: string;
  userId: string;
  purpose: OtpPurpose;
  schoolId?: string;
}

interface CreateAndSendOtpToEmailArgs {
  email: string;
  userId: string;
  purpose: OtpPurpose;
  schoolId?: string;
}

export async function createAndSendOtpToPhone({
  phone,
  userId,
  purpose,
  schoolId,
}: CreateAndSendOtpToPhoneArgs): Promise<void> {
  const otp = generateOTP();
  const otpHash = hashOTP(otp);
  const expiresAt = new Date(Date.now() + config.security.otpExpiresIn * 60 * 1000);

  await prisma.otp.create({
    data: {
      userId,
      schoolId: schoolId ?? null,
      otpHash,
      purpose: purpose as OtpPurpose,
      expiresAt,
      maxAttempts: config.security.otpMaxAttempts,
    },
  });

  await SmsService.sendOtpSMS(phone, otp);
}

export async function createAndSendOtpToEmail({
  email,
  userId,
  purpose,
  schoolId,
}: CreateAndSendOtpToEmailArgs): Promise<void> {
  const otp = generateOTP();
  const otpHash = hashOTP(otp);
  const expiresAt = new Date(Date.now() + config.security.otpExpiresIn * 60 * 1000);

  await prisma.otp.create({
    data: {
      userId,
      schoolId: schoolId ?? null,
      otpHash,
      purpose,
      expiresAt,
      maxAttempts: config.security.otpMaxAttempts,
    },
  });

  await EmailService.sendOTPEmail(email, otp);
  logger.info('OTP sent to email', { email });
}

export async function verifyOTPByUserId(userId: string, otp: string, purpose: OtpPurpose): Promise<boolean> {
  try {
    const otpHash = hashOTP(otp);

    const record = await prisma.otp.findFirst({
      where: {
        userId,
        purpose,
        isUsed: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!record) return false;

    if (record.attempts >= record.maxAttempts) {
      await prisma.otp.update({
        where: { id: record.id },
        data: { isUsed: true },
      });
      return false;
    }

    if (record.otpHash !== otpHash) {
      await prisma.otp.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      return false;
    }

    await prisma.otp.update({
      where: { id: record.id },
      data: { isUsed: true },
    });

    return true;
  } catch (error) {
    logger.error('OTP verification failed', { error });
    return false;
  }
}
