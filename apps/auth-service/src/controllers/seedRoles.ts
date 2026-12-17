import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { seedRolesSchema } from '../validations/validationSchemas';
import config from '../config/config';
import axios from 'axios';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

const PARENT_ROLE = {
  name: 'PARENT',
  description: 'Parent role with limited access to view own children and fees',
  permissions: [
    'fee.view_own',
    'fee.collect',
    'attendance.view_own',
    'student.view_own',
  ],
};

function getAllValidPermissions(): string[] {
  const allPermissions: string[] = [];

  function flattenPermissions(obj: any): void {
    for (const key in obj) {
      if (typeof obj[key] === 'string') {
        allPermissions.push(obj[key]);
      } else if (typeof obj[key] === 'object') {
        flattenPermissions(obj[key]);
      }
    }
  }

  flattenPermissions(PERMISSIONS);
  return allPermissions;
}

export async function seedRoles(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(seedRolesSchema, req.body, res);
    if (!validation.success) return;

    const { schoolId, roles } = validation.data;
    const claims = req.claims;

    if (!claims) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const hasSeedPermission = hasPermission(PERMISSIONS.SCHOOL.SEED_ROLES, { permissions: claims.permissions });
    if (!hasSeedPermission) {
      res.status(403).json({
        success: false,
        error: { message: 'You do not have permission to seed roles' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Verify school exists
    try {
      const ctxToken = req.headers['x-context-token'] as string;
      const schoolResponse = await axios.get(
        `${config.services.school.url}/api/v1/school/get-by-id/${schoolId}`,
        {
          timeout: config.services.school.timeout,
          headers: {
            'Content-Type': 'application/json',
            ...(ctxToken ? { 'x-context-token': ctxToken } : {}),
          },
        }
      );

      if (!schoolResponse.data?.success) {
        res.status(404).json({
          success: false,
          error: { message: 'School not found' },
          timestamp: new Date().toISOString()
        });
        return;
      }
    } catch (error: any) {
      if (error.response?.status === 404) {
        res.status(404).json({
          success: false,
          error: { message: 'School not found' },
          timestamp: new Date().toISOString()
        });
        return;
      }

      logger.error('Error verifying school existence', { error: error.message });
      res.status(500).json({
        success: false,
        error: { message: 'Failed to verify school existence' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Always include PARENT role
    const allRoles = [...roles];
    if (!allRoles.some(r => r.name === PARENT_ROLE.name)) {
      allRoles.push(PARENT_ROLE);
    }

    const validPermissions = getAllValidPermissions();
    // Also allow the PARENT-specific permissions
    const extendedValidPermissions = [...validPermissions, 'fee.view_own', 'fee.pay', 'attendance.view_own', 'student.view_own'];

    for (const role of allRoles) {
      for (const permission of role.permissions) {
        if (!extendedValidPermissions.includes(permission)) {
          res.status(400).json({
            success: false,
            error: { message: `Invalid permission: ${permission}` },
            timestamp: new Date().toISOString()
          });
          return;
        }
      }
    }

    const createdRoles = [];

    for (const roleData of allRoles) {
      const existingRole = await prisma.role.findFirst({
        where: { name: roleData.name, schoolId },
      });

      if (existingRole) {
        // Update existing role's permissions
        const updated = await prisma.role.update({
          where: { id: existingRole.id },
          data: { permissions: roleData.permissions, description: roleData.description || null },
        });
        createdRoles.push(updated);
        continue;
      }

      const newRole = await prisma.role.create({
        data: {
          name: roleData.name,
          description: roleData.description || null,
          permissions: roleData.permissions,
          schoolId,
        }
      });

      createdRoles.push(newRole);
    }

    res.status(201).json({
      success: true,
      data: {
        message: `Successfully created/updated ${createdRoles.length} role(s) for school`,
        schoolId,
        roles: createdRoles.map(role => ({
          id: role.id,
          name: role.name,
          description: role.description,
          permissions: role.permissions,
          createdAt: role.createdAt
        }))
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Seed roles error', { error: error.message });
    res.status(500).json({
      success: false,
      error: { message: 'Failed to seed roles' },
      timestamp: new Date().toISOString()
    });
  }
}
