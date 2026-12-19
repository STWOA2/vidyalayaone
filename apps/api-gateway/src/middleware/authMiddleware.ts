import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { mintContextToken, importPrivateKey } from '@noviq/context-token';
import { logger } from '@noviq/logger';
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

    const privateKey = await getPrivateKey();

    const contextToken = await mintContextToken(
      {
        sub: decoded.id,
        role: decoded.roleName,
        permissions: decoded.permissions || [],
        schoolId: decoded.schoolId || req.headers['x-school-id'] as string || '',
        requestId: req.headers['x-request-id'] as string || '',
        aud: CONTEXT_TOKEN_AUDIENCE,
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

/**
 * Audience of user context tokens: every backend service. Services forward the user's context token
 * on service-to-service calls (e.g. auth -> school for my-school, school -> auth during school
 * creation), so a token restricted to the first service would be rejected by the next one.
 * The token stays signed, user-scoped and short-lived (CONTEXT_TOKEN_TTL_SECONDS).
 */
const CONTEXT_TOKEN_AUDIENCE = [
  'auth-service',
  'school-service',
  'profile-service',
  'attendance-service',
  'payment-service',
];
