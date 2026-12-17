import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { resetPasswordSchema } from '../validations/validationSchemas';
import { verifyResetToken } from '../utils/jwt';
import config from '../config/config';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function resetPassword(req: Request, res: Response) {
  try {
    const validation = validateInput(resetPasswordSchema, req.body, res);
    if (!validation.success) return;

    const { resetToken, newPassword } = validation.data;

    let payload: { userId: string; type: string };
    try {
      payload = verifyResetToken(resetToken);
    } catch (err) {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid or expired reset token' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user) {
      res.status(404).json({
        success: false,
        error: { message: 'User not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, config.security.bcryptSaltRounds);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordChangedAt: new Date()
      }
    });

    res.status(200).json({
      success: true,
      message: 'Password reset successfully.',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Reset password error', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Password reset failed' },
      timestamp: new Date().toISOString()
    });
  }
}
