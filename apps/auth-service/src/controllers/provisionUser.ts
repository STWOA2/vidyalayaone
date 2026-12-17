import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { createAndSendOtpToPhone } from '../services/otpService';
import { OtpPurpose } from '../generated/client';
import { logger } from '@vidyalayaone/logger';
import { validateInput } from '@vidyalayaone/common-utils';
import { z } from 'zod';

const { prisma } = DatabaseService;

const provisionUserSchema = z.object({
  schoolId: z.string().uuid(),
  studentId: z.string().uuid(),
  phone: z.string().min(7).max(20),
  guardianName: z.string().min(1),
  email: z.string().email().optional(),
});

export async function provisionUser(req: Request, res: Response) {
  try {
    const validation = validateInput(provisionUserSchema, req.body, res);
    if (!validation.success) return;

    const { schoolId, studentId, phone, guardianName, email } = validation.data;

    // Idempotent: check if user already exists for this school+phone
    const existingUser = await prisma.user.findFirst({
      where: { phone, schoolId },
    });

    if (existingUser) {
      res.status(200).json({
        success: true,
        data: { userId: existingUser.id, existing: true },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Find the PARENT role for this school
    const parentRole = await prisma.role.findFirst({
      where: { name: 'PARENT', schoolId },
    });

    if (!parentRole) {
      logger.error('PARENT role not found for school', { schoolId });
      res.status(500).json({
        success: false,
        error: { message: 'PARENT role not configured for this school' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Create user with PARENT role, no password (OTP-only login)
    const username = `parent_${phone}_${schoolId.substring(0, 8)}`;
    const newUser = await prisma.user.create({
      data: {
        username,
        phone,
        email: email ?? null,
        passwordHash: null,
        schoolId,
        isActive: true,
        isPhoneVerified: false,
        isEmailVerified: false,
        role: { connect: { id: parentRole.id } },
      },
    });

    // Send OTP invite to the guardian's phone
    try {
      await createAndSendOtpToPhone({
        phone,
        userId: newUser.id,
        purpose: OtpPurpose.parent_login,
        schoolId,
      });
    } catch (smsError) {
      logger.warn('Failed to send OTP invite to guardian', {
        phone: phone.slice(-4),
        error: smsError instanceof Error ? smsError.message : String(smsError),
      });
      // Don't fail provisioning if SMS fails — the parent can request OTP later
    }

    res.status(201).json({
      success: true,
      data: { userId: newUser.id, existing: false },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Provision user error', { error: error.message });
    res.status(500).json({
      success: false,
      error: { message: 'Failed to provision user' },
      timestamp: new Date().toISOString()
    });
  }
}
