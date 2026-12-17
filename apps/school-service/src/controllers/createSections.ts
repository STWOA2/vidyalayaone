import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';
import { createSectionsSchema } from '../validations/validationSchemas';

const { prisma } = DatabaseService;

export async function createSections(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(createSectionsSchema, req.body, res);
    if (!validation.success) return;

    const { schoolId, academicYear, sections } = validation.data;

    if (!hasPermission(PERMISSIONS.SECTION.CREATE)) {
      res.status(403).json({
        success: false,
        error: { message: 'Insufficient permissions to create sections' },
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

    const allClasses = await prisma.class.findMany({
      where: { schoolId, academicYear },
      select: { id: true, name: true }
    });

    if (allClasses.length === 0) {
      res.status(400).json({
        success: false,
        error: { message: 'No classes found for this school and academic year. Please create classes first.' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const classMap = new Map(allClasses.map(cls => [cls.name, cls.id]));

    const result = await prisma.$transaction(async (tx: any) => {
      const createdSections: any[] = [];
      const sectionsMap = new Map();

      if (sections && sections.length > 0) {
        for (const sectionGroup of sections) {
          const classId = classMap.get(sectionGroup.className);
          if (!classId) {
            throw new Error(`Class '${sectionGroup.className}' not found`);
          }

          sectionsMap.set(sectionGroup.className, true);

          for (const sectionName of sectionGroup.sectionNames) {
            const section = await tx.section.upsert({
              where: { classId_name: { classId, name: sectionName } },
              update: { updatedAt: new Date() },
              create: { classId, name: sectionName }
            });
            createdSections.push(section);
          }
        }
      }

      for (const cls of allClasses) {
        if (!sectionsMap.has(cls.name)) {
          const defaultSection = await tx.section.upsert({
            where: { classId_name: { classId: cls.id, name: 'default' } },
            update: { updatedAt: new Date() },
            create: { classId: cls.id, name: 'default' }
          });
          createdSections.push(defaultSection);
        }
      }

      return createdSections;
    });

    logger.info('Sections created', { schoolId, count: result.length, academicYear });

    res.status(201).json({
      success: true,
      data: {
        message: `Successfully created/updated ${result.length} sections`,
        sections: result,
        schoolId,
        academicYear,
        totalClasses: allClasses.length
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Error creating sections', { error });

    if (error.code === 'P2002') {
      res.status(409).json({
        success: false,
        error: { message: 'One or more sections already exist', details: error.meta },
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (error.message.includes('not found')) {
      res.status(400).json({
        success: false,
        error: { message: error.message },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while creating sections' },
      timestamp: new Date().toISOString()
    });
  }
}
