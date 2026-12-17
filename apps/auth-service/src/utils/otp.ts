import { randomBytes, createHash } from 'crypto';

export function generateOTP(length = 6): string {
  const max = Math.pow(10, length);
  const bytes = randomBytes(4);
  const num = bytes.readUInt32BE(0) % max;
  return num.toString().padStart(length, '0');
}

export function hashOTP(otp: string): string {
  return createHash('sha256').update(otp).digest('hex');
}
