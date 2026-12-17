import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { mintContextToken, importPrivateKey } from '@vidyalayaone/context-token';
import { logger } from '@vidyalayaone/logger';
import config from '../config/config';

const IDENTITY_HEADER_PREFIXES = ['x-user-', 'x-school-id', 'x-context', 'x-subdomain', 'x-internal-request'];

function stripIdentityHeaders(req: Request): void {
  for (const key of Object.keys(req.headers)) {
    const lower = key.toLowerCase();
    if (IDENTITY_HEADER_PREFIXES.some(prefix => lower.startsWith(prefix))) {
      delete req.headers[key];
    }
  }
}

let cachedPrivateKey: CryptoKey | null = null;

async function getPrivateKey(): Promise<CryptoKey> {
  if (cachedPrivateKey) return cachedPrivateKey;
  if (!config.contextToken.privateKeyPem) {
    throw new Error('CONTEXT_TOKEN_PRIVATE_KEY not configured');
  }
  cachedPrivateKey = await importPrivateKey(config.contextToken.privateKeyPem);
  return cachedPrivateKey;
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: { message: 'No token provided' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, config.jwt.accessSecret) as any;

    stripIdentityHeaders(req);

    const targetService = resolveTargetService(req.originalUrl);
    const privateKey = await getPrivateKey();

    const contextToken = await mintContextToken(
      {
        sub: decoded.id,
        role: decoded.roleName,
        permissions: decoded.permissions || [],
        schoolId: decoded.schoolId || req.headers['x-school-id'] as string || '',
        requestId: req.headers['x-request-id'] as string || '',
        aud: targetService,
      },
      privateKey,
      { ttlSeconds: config.contextToken.ttlSeconds },
    );

    req.headers['x-context-token'] = contextToken;

    next();
  } catch (error) {
    logger.warn('Authentication failed', {
      error: error instanceof Error ? error.message : String(error),
      url: req.url,
    });
    res.status(401).json({
      success: false,
      error: { message: 'Invalid or expired token' },
      timestamp: new Date().toISOString()
    });
    return;
  }
}

function resolveTargetService(url: string): string {
  if (url.startsWith('/api/v1/auth')) return 'auth-service';
  if (url.startsWith('/api/v1/school')) return 'school-service';
  if (url.startsWith('/api/v1/profile')) return 'profile-service';
  if (url.startsWith('/api/v1/attendance')) return 'attendance-service';
  if (url.startsWith('/api/v1/payments')) return 'payment-service';
  return 'unknown';
}
