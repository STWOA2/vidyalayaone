import { Request, Response } from 'express';
import { z } from 'zod';
import { validateInput, PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { logger } from '@noviq/logger';
import { ensureDefaultSchoolRoles } from '../utils/defaultSchoolRoles';

const seedDefaultSchoolRolesSchema = z.object({
  schoolId: z.string().uuid('Invalid school ID format'),
});

/** Internal: called by school-service when a school is approved, with the approver's context token. */
export async function seedDefaultSchoolRoles(req: Request, res: Response): Promise<void> {
  try {
    if (req.headers['x-internal-request'] !== 'true') {
      res.status(403).json({
        success: false,
        error: { message: 'This endpoint is only available for internal service requests' },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (!hasPermission(PERMISSIONS.SCHOOL.APPROVE, { permissions: req.claims?.permissions ?? [] })) {
      res.status(403).json({
        success: false,
        error: { message: 'You do not have permission to set up roles for schools' },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const validation = validateInput(seedDefaultSchoolRolesSchema, req.body, res);
    if (!validation.success) return;
    const { schoolId } = validation.data;

    const result = await ensureDefaultSchoolRoles(schoolId);
    logger.info('Default school roles ensured', { schoolId, ...result, by: req.claims?.sub });

    res.status(200).json({ success: true, data: { schoolId, ...result }, timestamp: new Date().toISOString() });
  } catch (error) {
    logger.error('Failed to create default school roles', { error: error instanceof Error ? error.message : String(error) });
    res.status(500).json({
      success: false,
      error: { message: 'Failed to create default school roles' },
      timestamp: new Date().toISOString(),
    });
  }
}
