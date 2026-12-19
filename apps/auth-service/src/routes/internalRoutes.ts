import { Router } from 'express';
import { createUserForStudent, deleteUser } from '../controllers/createUserForStudent';
import { createUserForTeacher } from '../controllers/createUserForTeacher';
import { sendStudentCredentialsEmailController } from '../controllers/sendStudentCredentialsEmail';
import { sendTeacherCredentialsEmailController } from '../controllers/sendTeacherCredentialsEmail';
import { provisionUser } from '../controllers/provisionUser';
import { seedDefaultSchoolRoles } from '../controllers/seedDefaultSchoolRoles';
import rateLimit from 'express-rate-limit';

const router: Router = Router();

const internalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: {
    success: false,
    error: { message: 'Too many internal requests, please try again later.' },
    timestamp: new Date().toISOString()
  }
});

// Internal routes (authenticated by service-subject token via context token middleware)
router.post('/create-user-for-student', internalLimiter, createUserForStudent);
router.post('/create-user-for-teacher', internalLimiter, createUserForTeacher);
router.delete('/users/:userId', internalLimiter, deleteUser);
router.post('/send-student-credentials-email', internalLimiter, sendStudentCredentialsEmailController);
router.post('/send-teacher-credentials-email', internalLimiter, sendTeacherCredentialsEmailController);
router.post('/provision-user', internalLimiter, provisionUser);
router.post('/seed-default-school-roles', internalLimiter, seedDefaultSchoolRoles);

export default router;
