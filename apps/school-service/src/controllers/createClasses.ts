import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';
import { createClassesSchema } from '../validations/validationSchemas';

const { prisma } = DatabaseService;

export async function createClasses(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(createClassesSchema, req.body, res);
    if (!validation.success) return;

    const { schoolId, classes, academicYear } = validation.data;

    if (!hasPermission(PERMISSIONS.CLASS.CREATE)) {
      res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions to create classes' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const school = await prisma.school.findUnique({
      where: { id: schoolId }
    });

    if (!school) {
      res.status(404).json({
        success: false,
        error: { message: 'School not found' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const createdClasses = await prisma.$transaction(async (tx: any) => {
      const classPromises = classes.map((className: string) =>
        tx.class.upsert({
          where: {
            schoolId_name_academicYear: { schoolId, name: className, academicYear }
          },
          update: { updatedAt: new Date() },
          create: { schoolId, name: className, academicYear }
        })
      );
      return Promise.all(classPromises);
    });

    logger.info('Classes created', { schoolId, count: createdClasses.length, academicYear });

    res.status(201).json({
      success: true,
      data: {
        message: `Successfully created/updated ${createdClasses.length} classes for school`,
        classes: createdClasses,
        schoolId,
        academicYear
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Error creating classes', { error });

    if (error.code === 'P2002') {
      res.status(409).json({
        success: false,
        error: {
          message: 'One or more classes already exist for this school and academic year',
          details: error.meta
        },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while creating classes' },
      timestamp: new Date().toISOString()
    });
  }
}
