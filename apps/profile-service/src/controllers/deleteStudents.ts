import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput } from '@noviq/common-utils';
import { deleteStudentsSchema } from '../validations/validationSchemas';
import { PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { authService } from '../services/authService';
import { logger } from '@noviq/logger';

const { prisma } = DatabaseService;

interface DeleteResult {
  deletedStudents: string[];
  failedDeletions: Array<{
    studentId: string;
    error: string;
  }>;
  deletedUsers: string[];
  failedUserDeletions: Array<{
    userId: string;
    error: string;
  }>;
}

export const deleteStudents = async (req: Request, res: Response) => {
  try {
    // Validate input
    const validation = validateInput(deleteStudentsSchema, req.body, res);
    if (!validation.success) return;
    
    const { studentIds } = validation.data;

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

    if (!hasPermission(PERMISSIONS.STUDENT.DELETE)) {
      res.status(403).json({
        success: false,
        error: { message: 'User does not have permission to delete students' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Fetch students to verify they exist and belong to the school
    const studentsToDelete = await prisma.student.findMany({
      where: {
        id: { in: studentIds },
        schoolId: schoolId
      },
      select: {
        id: true,
        userId: true,
        firstNameEn: true,
        lastNameEn: true,
        admissionNumber: true,
        guardians: {
          select: {
            guardianId: true,
            guardian: {
              select: {
                id: true,
                studentGuardians: {
                  select: {
                    studentId: true
                  }
                }
              }
            }
          }
        }
      }
    });

    // Check if all requested students exist in the school
    const foundStudentIds = studentsToDelete.map((s: any) => s.id);
    const notFoundStudentIds = studentIds.filter((id: string) => !foundStudentIds.includes(id));

    if (notFoundStudentIds.length > 0) {
      res.status(404).json({
        success: false,
        error: { 
          message: `Students not found or don't belong to this school: ${notFoundStudentIds.join(', ')}` 
        },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const deleteResult: DeleteResult = {
      deletedStudents: [],
      failedDeletions: [],
      deletedUsers: [],
      failedUserDeletions: []
    };

    // Process each student deletion
    for (const student of studentsToDelete) {
      try {
        logger.info('Starting student deletion', { studentId: student.id, admissionNumber: student.admissionNumber });

        // Get guardians that will become orphaned (guardians with no other students)
        const guardiansToDelete: string[] = [];
        for (const guardianRelation of student.guardians) {
          const otherStudentsCount = guardianRelation.guardian.studentGuardians.filter(
            (sg: any) => sg.studentId !== student.id
          ).length;
          
          if (otherStudentsCount === 0) {
            guardiansToDelete.push(guardianRelation.guardianId);
          }
        }

        // Delete student and related data in a transaction
        await prisma.$transaction(async (tx: any) => {
          // 1. Delete documents (will cascade automatically due to onDelete: Cascade)
          // deletion step logged via structured logger
          
          // 2. Delete student enrollments
          // deletion step logged via structured logger
          await tx.studentEnrollment.deleteMany({
            where: { studentId: student.id }
          });

          // 3. Delete student-guardian relationships
          // deletion step logged via structured logger
          await tx.studentGuardian.deleteMany({
            where: { studentId: student.id }
          });

          // 4. Delete orphaned guardians
          if (guardiansToDelete.length > 0) {
            // deletion step logged via structured logger
            await tx.guardian.deleteMany({
              where: { id: { in: guardiansToDelete } }
            });
          }

          // 5. Delete the student (documents will cascade automatically)
          // deletion step logged via structured logger
          await tx.student.delete({
            where: { id: student.id }
          });
        });

        // 6. Delete user from auth service (outside transaction)
        if (student.userId) {
          // deletion step logged via structured logger
          try {
            const userDeleteResult = await authService.deleteUser(student.userId, req.headers['x-context-token'] as string | undefined);
            if (userDeleteResult.success) {
              deleteResult.deletedUsers.push(student.userId);
              // deletion step logged via structured logger
            } else {
              deleteResult.failedUserDeletions.push({
                userId: student.userId,
                error: 'Failed to delete user from auth service'
              });
              logger.error('Failed to delete user from auth service', { userId: student.userId });
            }
          } catch (userDeleteError) {
            deleteResult.failedUserDeletions.push({
              userId: student.userId,
              error: 'Error occurred while deleting user from auth service'
            });
            logger.error('Error deleting user from auth service', { userId: student.userId, error: userDeleteError });
          }
        } else {
          // deletion step logged via structured logger
        }

        deleteResult.deletedStudents.push(student.id);
        // deletion step logged via structured logger

      } catch (studentDeleteError) {
        logger.error('Failed to delete student', { studentId: student.id, error: studentDeleteError });
        deleteResult.failedDeletions.push({
          studentId: student.id,
          error: studentDeleteError instanceof Error ? studentDeleteError.message : 'Unknown error occurred'
        });
      }
    }

    // Prepare response
    const hasFailures = deleteResult.failedDeletions.length > 0 || deleteResult.failedUserDeletions.length > 0;
    const statusCode = hasFailures ? (deleteResult.deletedStudents.length > 0 ? 207 : 500) : 200;

    res.status(statusCode).json({
      success: deleteResult.deletedStudents.length > 0,
      data: {
        summary: {
          totalRequested: studentIds.length,
          successfulDeletions: deleteResult.deletedStudents.length,
          failedDeletions: deleteResult.failedDeletions.length,
          deletedUsers: deleteResult.deletedUsers.length,
          failedUserDeletions: deleteResult.failedUserDeletions.length
        },
        results: deleteResult,
        message: hasFailures 
          ? 'Some students were deleted successfully, but there were failures'
          : 'All students deleted successfully'
      },
      timestamp: new Date().toISOString(),
    });

  } catch (error) {
    logger.error('Error in deleteStudents controller', { error });
    
    res.status(500).json({
      success: false,
      error: { message: 'Internal server error while deleting students' },
      timestamp: new Date().toISOString()
    });
  }
};
