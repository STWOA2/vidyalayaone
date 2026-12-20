import { Router, Request, Response } from 'express';
import { getTeacherDetails } from '../controllers/internal/getTeacherDetails';
import { getMyStudents } from '../controllers/internal/getMyStudents';
import DatabaseService from '../services/database';
import { logger } from '@noviq/logger';

const router: Router = Router();

router.get('/teachers/:teacherId', getTeacherDetails);
router.get('/me/students', getMyStudents);

router.post('/events', async (req: Request, res: Response) => {
  try {
    const { id, eventType, payload } = req.body;

    if (!id || !eventType) {
      res.status(400).json({
        success: false,
        error: { message: 'id and eventType are required' },
        timestamp: new Date().toISOString()
      });
      return;
    }

    const { prisma } = DatabaseService;

    const existing = await prisma.inboxEvent.findUnique({ where: { id } });
    if (existing) {
      res.status(200).json({ success: true, message: 'Event already processed' });
      return;
    }

    switch (eventType) {
      case 'user.provisioned': {
        const { studentId, userId } = payload;
        if (studentId && userId) {
          await prisma.$transaction([
            prisma.student.update({
              where: { id: studentId },
              data: { userId, status: 'ACCEPTED' },
            }),
            prisma.inboxEvent.create({
              data: { id, eventType, processedAt: new Date() },
            }),
          ]);
        }
        break;
      }
      case 'user.provision_failed': {
        const { studentId } = payload;
        if (studentId) {
          await prisma.$transaction([
            prisma.student.update({
              where: { id: studentId },
              data: { status: 'PENDING' },
            }),
            prisma.inboxEvent.create({
              data: { id, eventType, processedAt: new Date() },
            }),
          ]);
          logger.warn('User provisioning failed, student reverted to PENDING', { studentId });
        }
        break;
      }
      default:
        logger.warn('Unknown event type received', { eventType });
        await prisma.inboxEvent.create({
          data: { id, eventType, processedAt: new Date() },
        });
    }

    res.status(200).json({ success: true, message: 'Event processed' });
  } catch (error) {
    logger.error('Failed to process incoming event', { error });
    res.status(500).json({
      success: false,
      error: { message: 'Failed to process event' },
      timestamp: new Date().toISOString()
    });
  }
});

export default router;
