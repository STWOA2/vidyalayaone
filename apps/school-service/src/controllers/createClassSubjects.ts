import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@vidyalayaone/common-utils';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';
import { createClassSubjectsSchema } from '../validations/validationSchemas';

const { prisma } = DatabaseService;

export async function createClassSubjects(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(createClassSubjectsSchema, req.body, res);
    if (!validation.success) return;

    const { schoolId, academicYear, classSubjects } = validation.data;

    if (!hasPermission(PERMISSIONS.CLASS.UPDATE)) {
      res.status(403).json({
        success: false,
        error: { message: 'You do not have permission to manage class subjects' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const school = await prisma.school.findUnique({ where: { id: schoolId } });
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

    const allSubjectNames = classSubjects.flatMap(cs => cs.subjectNames);
    const uniqueSubjectNames = [...new Set(allSubjectNames)];

    const existingSubjects = await prisma.subject.findMany({
      where: { name: { in: uniqueSubjectNames } },
      select: { id: true, code: true, name: true }
    });

    const existingSubjectNames = new Set(existingSubjects.map(s => s.name));
    const missingSubjectNames = uniqueSubjectNames.filter(name => !existingSubjectNames.has(name));

    if (missingSubjectNames.length > 0) {
      res.status(400).json({
        success: false,
        error: {
          message: `The following subject names do not exist: ${missingSubjectNames.join(', ')}. Please create these subjects first using the global subjects endpoint.`
        },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const subjectMap = new Map(existingSubjects.map(subj => [subj.name, subj.id]));

    const operations = classSubjects.map(classSubject => {
      const classId = classMap.get(classSubject.className);
      if (!classId) {
        throw new Error(`Class '${classSubject.className}' not found`);
      }

      const subjectIds = classSubject.subjectNames.map(name => {
        const subjectId = subjectMap.get(name);
        if (!subjectId) {
          throw new Error(`Subject with name '${name}' not found`);
        }
        return subjectId;
      });

      return prisma.class.update({
        where: { id: classId },
        data: {
          subjects: { set: subjectIds.map(id => ({ id })) }
        },
        include: {
          subjects: {
            select: { id: true, name: true, code: true, description: true }
          }
        }
      });
    });

    const updatedClasses = await prisma.$transaction(operations);

    const result = updatedClasses.map((updatedClass, idx) => ({
      className: classSubjects[idx].className,
      classId: updatedClass.id,
      subjects: updatedClass.subjects,
      totalSubjects: updatedClass.subjects.length
    }));

    logger.info('Class subjects updated', { schoolId, academicYear, classCount: result.length });

    res.status(200).json({
      success: true,
      data: {
        message: `Successfully updated subjects for ${result.length} classes`,
        classSubjects: result,
        schoolId,
        academicYear,
        totalClassesUpdated: result.length
      },
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    logger.error('Error managing class subjects', { error });

    if (error.message && error.message.includes('not found')) {
      res.status(400).json({
        success: false,
        error: { message: error.message },
        timestamp: new Date().toISOString()
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while managing class subjects' },
      timestamp: new Date().toISOString()
    });
  }
}
