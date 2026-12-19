import { Response } from 'express';

/** Scope of platform-level roles (PLATFORM_ADMIN, DEFAULT); see prisma/seed.ts. */
export const PLATFORM_ROLE_SCOPE = 'platform';

/**
 * Prisma `where` for platform users with this username: users with no school (new sign-ups,
 * platform admins) and school owners, who keep their platform role (DEFAULT) after creating a
 * school even though their schoolId now points at that school. A school's own users (teachers,
 * students, parents) have roles scoped to their school, so they never match.
 */
export function platformUserWhere(username: string) {
  return {
    username,
    OR: [{ schoolId: null }, { role: { schoolId: PLATFORM_ROLE_SCOPE } }],
  };
}

export async function fetchUserByUsernameAndContext(
  res: Response,
  prisma: any,
  username: string,
  context: string,
  schoolId?: string,
  { requireVerified = true }: { requireVerified?: boolean } = {}, // false for flows that verify the account (OTP resend)
) {
  let user;

  if (context === 'platform') {
    const matches = await prisma.user.findMany({ where: platformUserWhere(username), take: 2 });
    if (matches.length > 1) {
      // Usernames are unique per school, so two owners of different schools could share one.
      res.status(409).json({
        success: false,
        error: { message: 'More than one platform account uses this username. Please contact support.' },
        timestamp: new Date().toISOString()
      });
      return;
    }
    user = matches[0];
    if (!user) {
      res.status(404).json({
        success: false,
        error: { message: 'User not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }
  } else if (context === 'school') {
    user = await prisma.user.findFirst({
      where: { username, schoolId },
    });
    if (!user) {
      res.status(404).json({
        success: false,
        error: { message: 'User not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }
  } else {
    res.status(400).json({
      success: false,
      error: { message: 'Invalid context' },
      timestamp: new Date().toISOString()
    });
    return;
  }

  if (!user.isActive) {
    res.status(403).json({
      success: false,
      error: { message: 'User is not active' },
      timestamp: new Date().toISOString()
    });
    return;
  }

  if (requireVerified && !user.isEmailVerified && !user.isPhoneVerified) {
    res.status(403).json({
      success: false,
      error: { message: 'Account not verified' },
      timestamp: new Date().toISOString()
    });
    return;
  }

  return user;
}
