import { Request, Response, NextFunction } from 'express';
import { runAsSchool, runAsSystemWithSchool } from '@noviq/tenant-extension';
import { contextTokenMiddleware } from '@noviq/common-middleware';

const verifyContextToken = contextTokenMiddleware('auth-service');

/**
 * Entry middleware for /auth routes.
 * - Protected routes (me, my-school, my-school-detailed, logout, seed-roles, update-admin-with-schoolId):
 *   the gateway authenticates the user and forwards a signed x-context-token. Verify it, which sets
 *   req.claims and the tenant context from the signed claims (rejects with 401 if invalid).
 * - Public routes (login, register, OTP, password reset): no token, so fall back to authTenantContext.
 */
export function authRequestContext(req: Request, res: Response, next: NextFunction): void {
  if (req.headers['x-context-token']) {
    void verifyContextToken(req, res, next);
    return;
  }
  authTenantContext(req, res, next);
}

/** Tenant id for platform-level scoped rows (same id the platform roles use; see prisma/seed.ts). */
export const PLATFORM_TENANT_ID = 'platform';

/**
 * Sets the tenant context for the public /auth routes (login, register, OTP, password reset, logout).
 *
 * These routes run before a context token exists, so contextTokenMiddleware cannot set the context,
 * yet they read and write tenant-scoped models (Otp, RefreshToken). The API gateway's resolveSchool
 * middleware derives x-context / x-school-id from the request host, so they are used here:
 *   - platform context -> system context scoped to PLATFORM_TENANT_ID (platform users themselves are
 *                         global with schoolId = null; their OTPs/refresh tokens are scoped to 'platform')
 *   - school context   -> scoped to the resolved school
 */
export function authTenantContext(req: Request, res: Response, next: NextFunction): void {
  const context = (req.headers['x-context'] as string) || 'platform';

  if (context === 'platform') {
    runAsSystemWithSchool('public auth route (platform context)', PLATFORM_TENANT_ID, () => next());
    return;
  }

  const schoolId = req.headers['x-school-id'] as string | undefined;
  if (context === 'school' && schoolId) {
    runAsSchool(schoolId, () => next());
    return;
  }

  res.status(400).json({
    success: false,
    error: { message: 'Missing or invalid school context' },
    timestamp: new Date().toISOString(),
  });
}
