import jwt from 'jsonwebtoken';
import config from '../config/config';

export interface JwtPayload {
  id: string;
  roleId: string;
  roleName: string;
  permissions: string[];
  schoolId?: string;
}

export function generateAccessToken(payload: JwtPayload): string {
  return jwt.sign(
    payload,
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessExpiresIn } as jwt.SignOptions
  );
}

export function generateRefreshToken(payload: JwtPayload): string {
  return jwt.sign(
    payload,
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshExpiresIn } as jwt.SignOptions
  );
}

export function verifyRefreshToken(token: string): jwt.JwtPayload | string {
  return jwt.verify(token, config.jwt.refreshSecret);
}

export function generateResetToken(userId: string): string {
  return jwt.sign(
    { userId, type: 'reset-password' },
    config.jwt.resetSecret,
    { expiresIn: config.jwt.resetExpiresIn } as jwt.SignOptions
  );
}

export function verifyResetToken(token: string): { userId: string; type: string } {
  const payload = jwt.verify(token, config.jwt.resetSecret) as { userId: string; type: string };
  if (payload.type !== 'reset-password') {
    throw new Error('Invalid reset token type');
  }
  return payload;
}
