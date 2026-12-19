import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { logger } from '@noviq/logger';
import axios from 'axios';
import config from '../config/config';

const { prisma } = DatabaseService;

export async function approveSchool(req: Request, res: Response): Promise<void> {
  try {
    const { schoolId } = req.params;
    const claims = req.claims!;

    if (!hasPermission(PERMISSIONS.SCHOOL.APPROVE)) {
      res.status(403).json({
        success: false,
        error: { message: 'You do not have permission to approve schools' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (!schoolId) {
      res.status(400).json({
        success: false,
        error: { message: 'School ID parameter is required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const existingSchool = await prisma.school.findUnique({
      where: { id: schoolId }
    });

    if (!existingSchool) {
      res.status(404).json({
        success: false,
        error: { message: 'School not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Create the school's TEACHER, STUDENT and PARENT roles before activating it: without them teachers,
    // students and parents cannot be given accounts. Safe to repeat, so approving again fills in missing roles.
    let roles: { created: string[]; existing: string[] };
    try {
      const contextToken = req.headers['x-context-token'] as string | undefined;
      const rolesResponse = await axios.post(
        `${config.services.auth.url}/api/v1/internal/seed-default-school-roles`,
        { schoolId },
        {
          timeout: config.services.auth.timeout,
          headers: {
            'Content-Type': 'application/json',
            'x-internal-request': 'true',
            ...(contextToken && { 'x-context-token': contextToken }),
          },
        },
      );
      roles = rolesResponse.data.data;
    } catch (rolesError) {
      const message = axios.isAxiosError(rolesError)
        ? rolesError.response?.data?.error?.message || rolesError.message
        : String(rolesError);
      logger.error('Could not create default roles; school not activated', { schoolId, error: message });
      res.status(502).json({
        success: false,
        error: { message: `School not activated: its default roles could not be created (${message}). Please try again.` },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const updatedSchool = await prisma.school.update({
      where: { id: schoolId },
      data: { isActive: true }
    });

    logger.info('School approved', { schoolId, approvedBy: claims.sub, rolesCreated: roles.created });

    res.status(200).json({
      success: true,
      message: 'School activated successfully.',
      data: {
        school: {
          id: updatedSchool.id,
          name: updatedSchool.name,
          subdomain: updatedSchool.subdomain,
          address: updatedSchool.address,
          level: updatedSchool.level,
          board: updatedSchool.board,
          schoolCode: updatedSchool.schoolCode,
          phoneNumbers: updatedSchool.phoneNumbers,
          email: updatedSchool.email,
          principalName: updatedSchool.principalName,
          establishedYear: updatedSchool.establishedYear,
          language: updatedSchool.language,
          metaData: updatedSchool.metaData,
          full_url: `https://${updatedSchool.subdomain}.vidyalayaone.com`,
          isActive: updatedSchool.isActive,
          updated_at: updatedSchool.updatedAt,
        },
        roles,
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('School activation error', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Failed to activate school' },
      timestamp: new Date().toISOString()
    });
  }
}
