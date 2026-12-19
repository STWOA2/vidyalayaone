import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@noviq/common-utils';
import { deleteTeachersSchema } from '../validations/validationSchemas';
import { PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { authService } from '../services/authService';
import { logger } from '@noviq/logger';

const { prisma } = DatabaseService;

interface DeleteResult {
  deletedTeachers: string[];
  failedDeletions: Array<{
    teacherId: string;
    error: string;
  }>;
  deletedUsers: string[];
  failedUserDeletions: Array<{
    userId: string;
    error: string;
  }>;
}

export const deleteTeachers = async (req: Request, res: Response) => {
  try {
    // Validate input
    const validation = validateInput(deleteTeachersSchema, req.body, res);
    if (!validation.success) return;
    
    const { teacherIds } = validation.data;

    const claims = req.claims;
    if (!claims || !claims.schoolId) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication with school context required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const schoolId = claims.schoolId;

    if (!hasPermission(PERMISSIONS.TEACHER.DELETE)) {
      res.status(403).json({
        success: false,
        error: { message: 'User does not have permission to delete teachers' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Fetch teachers to verify they exist and belong to the school
    const teachersToDelete = await prisma.teacher.findMany({
      where: {
        id: { in: teacherIds },
        schoolId: schoolId
      },
      select: {
        id: true,
        userId: true,
        firstNameEn: true,
        lastNameEn: true,
        employeeId: true,
        subjectIds: true,
        // Get document count
        _count: {
          select: {
            documents: true
          }
        }
      }
    });

    // Check if all requested teachers exist in the school
    const foundTeacherIds = teachersToDelete.map((t: any) => t.id);
    const notFoundTeacherIds = teacherIds.filter((id: string) => !foundTeacherIds.includes(id));

    if (notFoundTeacherIds.length > 0) {
      res.status(404).json({
        success: false,
        error: { 
          message: `Teachers not found or don't belong to this school: ${notFoundTeacherIds.join(', ')}` 
        },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const deleteResult: DeleteResult = {
      deletedTeachers: [],
      failedDeletions: [],
      deletedUsers: [],
      failedUserDeletions: []
    };

    // Process each teacher deletion
    for (const teacher of teachersToDelete) {
      try {
        logger.info('Starting teacher deletion', { teacherId: teacher.id, employeeId: teacher.employeeId });

        await prisma.$transaction(async (tx: any) => {
          await tx.teacher.delete({
            where: { id: teacher.id }
          });
        });

        try {
          const userDeleteResult = await authService.deleteUser(teacher.userId, req.headers['x-context-token'] as string | undefined);
          if (userDeleteResult.success) {
            deleteResult.deletedUsers.push(teacher.userId);
          } else {
            deleteResult.failedUserDeletions.push({
              userId: teacher.userId,
              error: 'Failed to delete user from auth service'
            });
            logger.error('Failed to delete user from auth service', { userId: teacher.userId });
          }
        } catch (userDeleteError) {
          deleteResult.failedUserDeletions.push({
            userId: teacher.userId,
            error: 'Error occurred while deleting user from auth service'
          });
          logger.error('Error deleting user from auth service', { userId: teacher.userId, error: userDeleteError });
        }

        deleteResult.deletedTeachers.push(teacher.id);

      } catch (teacherDeleteError) {
        logger.error('Failed to delete teacher', { teacherId: teacher.id, error: teacherDeleteError });
        deleteResult.failedDeletions.push({
          teacherId: teacher.id,
          error: teacherDeleteError instanceof Error ? teacherDeleteError.message : 'Unknown error occurred'
        });
      }
    }

    // Prepare response
    const hasFailures = deleteResult.failedDeletions.length > 0 || deleteResult.failedUserDeletions.length > 0;
    const statusCode = hasFailures ? (deleteResult.deletedTeachers.length > 0 ? 207 : 500) : 200;

    res.status(statusCode).json({
      success: deleteResult.deletedTeachers.length > 0,
      data: {
        summary: {
          totalRequested: teacherIds.length,
          successfulDeletions: deleteResult.deletedTeachers.length,
          failedDeletions: deleteResult.failedDeletions.length,
          deletedUsers: deleteResult.deletedUsers.length,
          failedUserDeletions: deleteResult.failedUserDeletions.length
        },
        results: deleteResult,
        message: hasFailures 
          ? 'Some teachers were deleted successfully, but there were failures'
          : 'All teachers deleted successfully'
      },
      timestamp: new Date().toISOString(),
    });

  } catch (error) {
    logger.error('Error in deleteTeachers controller', { error });
    
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while deleting teachers' },
      timestamp: new Date().toISOString()
    });
  }
};
