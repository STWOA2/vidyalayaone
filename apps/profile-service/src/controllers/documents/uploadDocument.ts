import { Request, Response } from 'express';
import DatabaseService from '../../services/database';
import StorageService from '../../services/storage';
import { validateInput } from '@vidyalayaone/common-utils';
import { PERMISSIONS, hasPermission } from '@vidyalayaone/common-utils';
import { uploadDocumentSchema } from '../../validations/validationSchemas';
import { logger } from '@vidyalayaone/logger';

const { prisma } = DatabaseService;

export async function uploadStudentDocument(req: Request, res: Response) {
	try {
		if (!req.file) {
			res.status(400).json({
				success: false,
				error: { message: 'No file uploaded. Please provide a file in the "document" field' },
				timestamp: new Date().toISOString()
			});
			return;
		}

		const bodyValidation = validateInput(uploadDocumentSchema, req.body, res);
		if (!bodyValidation.success) return;

		const { id: studentId } = req.params;
		const { name, type, description, expiryDate } = bodyValidation.data;

		if (!studentId) {
			res.status(400).json({
				success: false,
				error: { message: 'Student ID is required' },
				timestamp: new Date().toISOString()
			});
			return;
		}

		const claims = req.claims;
		if (!claims) {
			res.status(401).json({
				success: false,
				error: { message: 'Authentication required' },
				timestamp: new Date().toISOString()
			});
			return;
		}

		if (!hasPermission(PERMISSIONS.STUDENT.UPDATE)) {
			res.status(403).json({
				success: false,
				error: { message: 'You do not have permission to manage student documents' },
				timestamp: new Date().toISOString()
			});
			return;
		}

		const student = await prisma.student.findUnique({ where: { id: studentId } });
		if (!student) {
			res.status(404).json({
				success: false,
				error: { message: 'Student not found' },
				timestamp: new Date().toISOString()
			});
			return;
		}

		if (student.status !== 'ACCEPTED') {
			res.status(403).json({
				success: false,
				error: { message: 'Cannot upload document. Student is not in ACCEPTED status' },
				timestamp: new Date().toISOString()
			});
			return;
		}

		if (student.schoolId !== claims.schoolId) {
			res.status(403).json({
				success: false,
				error: { message: 'Access denied. Student does not belong to your school' },
				timestamp: new Date().toISOString()
			});
			return;
		}

		let uploadResult;
		try {
			uploadResult = await StorageService.uploadFile(req.file, `students/${studentId}/documents`);
		} catch (storageError) {
			logger.error('Storage upload failed', { error: storageError });
			res.status(500).json({
				success: false,
				error: { message: 'Failed to upload file to cloud storage' },
				timestamp: new Date().toISOString()
			});
			return;
		}

		try {
			const created = await prisma.document.create({
				data: {
					name,
					type,
					url: uploadResult.url,
					description: description || null,
					mimeType: uploadResult.mimeType,
					fileSize: BigInt(uploadResult.size),
					expiryDate: expiryDate ? new Date(expiryDate) : null,
					uploadedBy: claims.sub,
					studentId: studentId,
					schoolId: claims.schoolId,
				},
			});

			const documentResponse = {
				...created,
				fileSize: created.fileSize ? created.fileSize.toString() : null,
			};

			res.status(201).json({
				success: true,
				data: { document: documentResponse },
				message: 'Document uploaded and created successfully',
				timestamp: new Date().toISOString(),
			});
		} catch (dbError) {
			try {
				await StorageService.deleteFile(`students/${studentId}/documents/${uploadResult.fileName}`);
			} catch (deleteError) {
				logger.error('Failed to cleanup uploaded file after database error', { error: deleteError });
			}

			logger.error('Database error creating document', { error: dbError });
			res.status(500).json({
				success: false,
				error: { message: 'Failed to create document record in database' },
				timestamp: new Date().toISOString()
			});
			return;
		}

	} catch (error: any) {
		logger.error('Failed to upload student document', { error });
		res.status(500).json({
			success: false,
			error: { message: 'Internal server error while uploading document' },
			timestamp: new Date().toISOString()
		});
	}
}
