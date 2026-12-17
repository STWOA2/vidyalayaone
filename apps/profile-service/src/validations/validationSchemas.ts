import { z } from 'zod';

const addressSchema = z.object({
  street: z.string().optional(),
  city: z.string().optional(),
  emirate: z.string().optional(),
  country: z.string().optional(),
  poBox: z.string().optional(),
}).optional();

const contactInfoSchema = z.object({
  primaryPhone: z.string().regex(/^\+?\d{7,15}$/, 'Phone number must be 7-15 digits, optional + prefix'),
  email: z.string().email('Valid email is required'),
});

const guardianSchema = z.object({
  firstNameEn: z.string().min(1).max(100),
  lastNameEn: z.string().min(1).max(100),
  firstNameAr: z.string().max(100).optional(),
  lastNameAr: z.string().max(100).optional(),
  phone: z.string().regex(/^\+?\d{7,15}$/).optional(),
  email: z.string().email().optional(),
  emiratesId: z.string().max(20).optional(),
  relation: z.string().min(1).max(50),
  address: addressSchema,
});

const parentInfoSchema = z.object({
  fatherName: z.string().min(1),
  fatherPhone: z.string().optional(),
  motherName: z.string().min(1),
  motherPhone: z.string().optional(),
  guardianName: z.string().optional(),
  guardianPhone: z.string().optional(),
  guardianRelation: z.string().optional(),
});

const documentSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  type: z.string().min(1),
  mimeType: z.string().min(1),
  fileSize: z.number().optional(),
  base64Data: z.string().optional(),
}).optional();

const UAE_DOCUMENT_TYPES = [
  'EMIRATES_ID',
  'PASSPORT',
  'VISA',
  'BIRTH_CERTIFICATE',
  'FAMILY_BOOK',
  'MARK_SHEET',
  'TRANSFER_CERTIFICATE',
  'PREVIOUS_SCHOOL_REPORT',
  'EQUIVALENCY_CERTIFICATE',
  'MEDICAL_CERTIFICATE',
  'VACCINATION_RECORD',
  'HEALTH_CHECKUP_REPORT',
  'FEE_RECEIPT',
  'PHOTO',
  'SIGNATURE',
  'RESIDENCE_PROOF',
  'OTHER',
] as const;

export const createStudentSchema = z.object({
  firstNameEn: z.string().min(1).max(100),
  lastNameEn: z.string().min(1).max(100),
  firstNameAr: z.string().max(100).optional(),
  lastNameAr: z.string().max(100).optional(),
  admissionNumber: z.string().min(1).max(50),
  bloodGroup: z.string().max(10).optional(),
  nationality: z.string().max(50).optional(),
  admissionDate: z.string().datetime(),
  dateOfBirth: z.string().datetime().optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  address: addressSchema,
  contactInfo: contactInfoSchema,
  profilePhoto: z.string().url().max(500).optional(),
  parentInfo: parentInfoSchema.optional(),
  guardians: z.array(guardianSchema).optional(),
  documents: z.array(documentSchema).optional(),
  classId: z.string().uuid(),
  sectionId: z.string().uuid(),
  academicYear: z.string().min(1).max(20),
  rollNumber: z.string().max(50).optional(),
});

export const updateStudentSchema = createStudentSchema.partial().extend({
  id: z.string().uuid().optional(),
});

export const acceptStudentApplicationSchema = z.object({
  admissionNumber: z.string().min(1).max(50),
  admissionDate: z.string().datetime(),
  classId: z.string().uuid(),
  sectionId: z.string().uuid(),
  rollNumber: z.string().max(50).optional(),
});

export const rejectStudentApplicationSchema = z.object({
  reason: z.string().min(1).max(500).optional(),
});

export const createTeacherSchema = z.object({
  firstNameEn: z.string().min(1).max(100),
  lastNameEn: z.string().min(1).max(100),
  firstNameAr: z.string().max(100).optional(),
  lastNameAr: z.string().max(100).optional(),
  employeeId: z.string().min(1).max(50),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  bloodGroup: z.string().max(10).optional(),
  nationality: z.string().max(50).optional(),
  maritalStatus: z.enum(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED']).optional(),
  dateOfBirth: z.string().datetime().optional(),
  qualifications: z.string().max(255).optional(),
  experienceYears: z.number().int().min(0).optional(),
  joiningDate: z.string().datetime().optional(),
  salary: z.number().positive().optional(),
  address: addressSchema,
  subjectIds: z.array(z.string().uuid()).optional(),
  phoneNumber: z.string().regex(/^\+?\d{7,15}$/),
  email: z.string().email(),
  documents: z.array(documentSchema).optional(),
});

export const updateTeacherSchema = createTeacherSchema.partial().extend({
  id: z.string().uuid().optional(),
});

export const createDocumentSchema = z.object({
  name: z.string().min(1).max(255),
  type: z.enum(UAE_DOCUMENT_TYPES),
  url: z.string().url().max(500),
  description: z.string().max(1000).optional(),
  mimeType: z.string().min(1).max(100).optional(),
  fileSize: z.number().int().min(0).optional(),
  expiryDate: z.string().datetime().optional(),
});

export const uploadDocumentSchema = z.object({
  name: z.string().min(1).max(255),
  type: z.enum(UAE_DOCUMENT_TYPES),
  description: z.string().max(1000).optional(),
  expiryDate: z.string().datetime().optional(),
});

export const listDocumentsQuerySchema = z.object({
  page: z.string().regex(/^\d+$/).optional(),
  pageSize: z.string().regex(/^\d+$/).optional(),
});

export const documentParamsSchema = z.object({
  id: z.string().uuid(),
  docId: z.string().uuid().optional(),
});

export const deleteStudentsSchema = z.object({
  studentIds: z.array(z.string().uuid()).min(1).max(100),
});

export const deleteTeachersSchema = z.object({
  teacherIds: z.array(z.string().uuid()).min(1).max(100),
});
