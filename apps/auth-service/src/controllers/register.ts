import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import DatabaseService from '../services/database';
import { createAndSendOtpToEmail } from '../services/otpService';
import { validateInput } from '@noviq/common-utils';
import { registerSchema } from '../validations/validationSchemas';
import config from '../config/config';
import { logger } from '@noviq/logger';
import { platformUserWhere } from '../utils/fetchUserBasedOnContext';

const { prisma } = DatabaseService;

export async function register(req: Request, res: Response) {
  try {
    const validation = validateInput(registerSchema, req.body, res);
    if (!validation.success) return;

    const { username, phone, email, password } = validation.data;
    const context = (req.headers['x-context'] as string) || 'platform';

    if (context !== 'platform') {
      res.status(400).json({
        success: false,
        error: { message: 'Provided context must be platform' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const defaultRoleName = 'DEFAULT';
    let defaultRole = await prisma.role.findFirst({ where: { name: defaultRoleName } });
    if (!defaultRole) {
      res.status(500).json({
        success: false,
        error: { message: 'System misconfiguration: DEFAULT role is missing. Please contact support.' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const existingUser = await prisma.user.findFirst({
      where: platformUserWhere(username), // includes school owners, so a sign-up cannot reuse their username
    });

    if (existingUser) {
      if (!existingUser.isEmailVerified) {
        const passwordHash = await bcrypt.hash(password, config.security.bcryptSaltRounds);
        const updatedUser = await prisma.user.update({
          where: { id: existingUser.id },
          data: {
            email,
            phone,
            passwordHash,
            isActive: true,
            updatedAt: new Date(),
            schoolId: null,
            role: { connect: { id: defaultRole.id } },
          },
        });

        await createAndSendOtpToEmail({
          userId: updatedUser.id,
          email,
          purpose: 'registration'
        });

        res.status(200).json({
          success: true,
          message: 'Registration successful. Please verify your email address.',
          data: {
            user_id: updatedUser.id,
            email
          },
          timestamp: new Date().toISOString()
        });
        return;
      } else {
        res.status(409).json({
          success: false,
          error: { message: 'User already exists' },
          timestamp: new Date().toISOString()
        });
        return;
      }
    } else {
      const passwordHash = await bcrypt.hash(password, config.security.bcryptSaltRounds);
      const newUser = await prisma.user.create({
        data: {
          email,
          username,
          phone,
          passwordHash,
          role: { connect: { id: defaultRole.id } },
          schoolId: null,
          isActive: true,
        },
      });

      await createAndSendOtpToEmail({
        userId: newUser.id,
        email,
        purpose: 'registration'
      });

      res.status(201).json({
        success: true,
        message: 'Registration successful. Please verify your email address.',
        data: {
          user_id: newUser.id,
          email
        },
        timestamp: new Date().toISOString()
      });
    }
  } catch (error: any) {
    logger.error('Registration failed', { error: error.message });
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error',
      },
      timestamp: new Date().toISOString()
    });
  }
}
