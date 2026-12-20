import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@noviq/common-utils';
import { PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { logger } from '@noviq/logger';
import { createGlobalSubjectsSchema } from '../validations/validationSchemas';

const { prisma } = DatabaseService;

export async function createGlobalSubjects(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(createGlobalSubjectsSchema, req.body, res);
    if (!validation.success) return;

    const { subjects } = validation.data;

    if (!hasPermission(PERMISSIONS.SUBJECT.MANAGE_GLOBAL)) { // shared by all schools: platform admins only
      res.status(403).json({
        success: false,
        error: { message: 'Only platform administrators can create global subjects' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const operations = subjects.map(subject =>
      prisma.subject.upsert({
        where: { name: subject.name },
        update: {
          code: subject.code,
          description: subject.description,
          updatedAt: new Date()
        },
        create: {
          name: subject.name,
          code: subject.code,
          description: subject.description || null
        }
      })
    );

    const createdSubjects = await prisma.$transaction(operations);

    logger.info('Global subjects created', { count: createdSubjects.length });

    res.status(201).json({
      success: true,
      data: {
        message: `Successfully created/updated ${createdSubjects.length} global subjects`,
        subjects: createdSubjects
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Error creating global subjects', { error });

    if (error.code === 'P2002') {
      res.status(409).json({
        success: false,
        error: {
          message: 'One or more subject codes already exist',
          details: error.meta
        },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while creating global subjects' },
      timestamp: new Date().toISOString()
    });
  }
}
