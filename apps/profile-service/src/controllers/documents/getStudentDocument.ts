import { Request, Response } from 'express';
import DatabaseService from '../../services/database';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function getStudentDocument(req: Request, res: Response) {
  try {
    const { id: studentId, docId } = req.params;

    const claims = req.claims;
    if (!claims) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' }, timestamp: new Date().toISOString() });
      return;
    }

    if (!hasPermission(PERMISSIONS.STUDENT.VIEW)) {
      res.status(403).json({ success: false, error: { message: 'You do not have permission to view student documents' }, timestamp: new Date().toISOString() });
      return;
    }

    const student = await prisma.student.findUnique({ where: { id: studentId } });
    if (!student) {
      res.status(404).json({ success: false, error: { message: 'Student not found' }, timestamp: new Date().toISOString() });
      return;
    }

    if (student.status !== 'ACCEPTED') {
      res.status(403).json({ success: false, error: { message: 'Access denied. Student is not in ACCEPTED status' }, timestamp: new Date().toISOString() });
      return;
    }
    if (student.schoolId !== claims.schoolId) {
      res.status(403).json({ success: false, error: { message: 'Access denied. Student does not belong to your school' }, timestamp: new Date().toISOString() });
      return;
    }

    const document = await prisma.document.findFirst({
      where: { id: docId, studentId },
      select: {
        id: true,
        name: true,
        description: true,
        type: true,
        url: true,
        mimeType: true,
        fileSize: true,
        uploadedBy: true,
        isVerified: true,
        expiryDate: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!document) {
      res.status(404).json({ success: false, error: { message: 'Document not found' }, timestamp: new Date().toISOString() });
      return;
    }

    const documentResponse = {
      ...document,
      fileSize: document.fileSize ? document.fileSize.toString() : null,
    };

    res.status(200).json({ success: true, data: { document: documentResponse }, timestamp: new Date().toISOString() });
  } catch (error: any) {
    logger.error('Failed to fetch student document', { error });
    res.status(500).json({ success: false, error: { message: 'Internal server error while fetching document' }, timestamp: new Date().toISOString() });
  }
}
