import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput, PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { logger } from '@noviq/logger';
import { updateGlobalSubjectSchema } from '../validations/validationSchemas';

const { prisma } = DatabaseService;

// PUT /subjects/global/:subjectId — edit one subject of the global list (platform admins only)
export async function updateGlobalSubject(req: Request, res: Response): Promise<void> {
  try {
    if (!hasPermission(PERMISSIONS.SUBJECT.MANAGE_GLOBAL)) {
      res.status(403).json({
        success: false,
        error: { message: 'Only platform administrators can edit global subjects' },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const validation = validateInput(updateGlobalSubjectSchema, req.body, res);
    if (!validation.success) return;
    const { name, code, description } = validation.data;
    const { subjectId } = req.params;

    const existing = await prisma.subject.findUnique({ where: { id: subjectId } });
    if (!existing) {
      res.status(404).json({
        success: false,
        error: { message: 'Subject not found' },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const subject = await prisma.subject.update({
      where: { id: subjectId },
      data: {
        ...(name !== undefined && { name }),
        ...(code !== undefined && { code }),
        ...(description !== undefined && { description: description || null }),
      },
      select: { id: true, name: true, code: true, description: true, updatedAt: true },
    });

    logger.info('Global subject updated', { subjectId, changes: Object.keys(validation.data) });
    res.status(200).json({
      success: true,
      data: { subject },
      message: 'Subject updated successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    if (error.code === 'P2002') {
      const field = (error.meta?.target as string[] | undefined)?.includes('code') ? 'code' : 'name';
      res.status(409).json({
        success: false,
        error: { message: `Another subject already uses this ${field}` },
        timestamp: new Date().toISOString(),
      });
      return;
    }
    logger.error('Error updating global subject', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while updating subject' },
      timestamp: new Date().toISOString(),
    });
  }
}
