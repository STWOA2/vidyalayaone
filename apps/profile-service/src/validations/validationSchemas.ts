import { z } from 'zod';
import {
  uaeMobileSchema,
  optionalUaeMobileSchema,
  emiratesIdSchema,
  optionalEmiratesIdSchema,
  optionalUaePhoneSchema,
  optionalResidenceVisaSchema,
  optionalDateSchema,
} from './uae';

const addressSchema = z.object({
  street: z.string().optional(),
  city: z.string().optional(),
  emirate: z.string().optional(),
  country: z.string().optional(),
  poBox: z.string().optional(),
}).optional();

const contactInfoSchema = z.object({
  primaryPhone: uaeMobileSchema,
  email: z.string().email('Valid email is required'),
});

const guardianSchema = z.object({
  firstNameEn: z.string().min(1).max(100),
  lastNameEn: z.string().min(1).max(100),
  firstNameAr: z.string().max(100).optional(),
  lastNameAr: z.string().max(100).optional(),
  phone: optionalUaeMobileSchema,
  email: z.string().email().optional(),
  emiratesId: emiratesIdSchema,
  relation: z.string().min(1).max(50),
  address: addressSchema,
});

// Residence visa and employer details for each parent/guardian: all optional, validated when given.
const blankToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v);
const optionalText = (max: number) => z.preprocess(blankToUndefined, z.string().trim().max(max).optional());
const detailFields = {
  fatherVisaNumber: optionalResidenceVisaSchema,
  fatherVisaExpiry: optionalDateSchema,
  fatherEmployerName: optionalText(255),
  fatherJobTitle: optionalText(100),
  fatherWorkPhone: optionalUaePhoneSchema,
  motherVisaNumber: optionalResidenceVisaSchema,
  motherVisaExpiry: optionalDateSchema,
  motherEmployerName: optionalText(255),
  motherJobTitle: optionalText(100),
  motherWorkPhone: optionalUaePhoneSchema,
  guardianVisaNumber: optionalResidenceVisaSchema,
  guardianVisaExpiry: optionalDateSchema,
  guardianEmployerName: optionalText(255),
  guardianJobTitle: optionalText(100),
  guardianWorkPhone: optionalUaePhoneSchema,
  // Which parent/guardian sponsors the student's residence visa
  visaSponsor: z.preprocess(blankToUndefined, z.enum(['FATHER', 'MOTHER', 'GUARDIAN']).optional()),
};

const parentInfoFields = {
  ...detailFields,
  fatherName: z.string().min(1),
  fatherPhone: optionalUaeMobileSchema,
  fatherEmiratesId: emiratesIdSchema,
  motherName: z.string().min(1),
  motherPhone: optionalUaeMobileSchema,
  motherEmiratesId: emiratesIdSchema,
  guardianName: z.string().optional(),
  guardianPhone: optionalUaeMobileSchema,
  guardianEmiratesId: optionalEmiratesIdSchema,
  guardianRelation: z.string().optional(),
};

// A guardian is optional, but one who is named must have an Emirates ID; only a named guardian can be the sponsor.
const requireGuardianEmiratesId = (
  info: { guardianName?: string; guardianEmiratesId?: string; visaSponsor?: string },
  ctx: z.RefinementCtx,
) => {
  if (info.guardianName?.trim() && !info.guardianEmiratesId) {
    ctx.addIssue({ code: 'custom', path: ['guardianEmiratesId'], message: 'Guardian Emirates ID is required' });
  }
  if (info.visaSponsor === 'GUARDIAN' && !info.guardianName?.trim()) {
    ctx.addIssue({ code: 'custom', path: ['visaSponsor'], message: 'Add the guardian before choosing them as visa sponsor' });
  }
};

const parentInfoSchema = z.object(parentInfoFields).superRefine(requireGuardianEmiratesId);

// On update an empty string clears a stored detail (sent as null); a field left out stays unchanged.
// (Not a union, so a bad value reports the field's own message rather than 'expected ""'.)
const clearable = <T extends z.ZodType>(field: T) =>
  z.unknown().transform((value, ctx): z.output<T> | null => {
    if (value === '') return null;
    const result = field.safeParse(value);
    if (!result.success) {
      for (const issue of result.error.issues) ctx.addIssue({ code: 'custom', message: issue.message });
      return z.NEVER;
    }
    return result.data;
  });
const clearableDetailFields = {
  fatherVisaNumber: clearable(detailFields.fatherVisaNumber),
  fatherVisaExpiry: clearable(detailFields.fatherVisaExpiry),
  fatherEmployerName: clearable(detailFields.fatherEmployerName),
  fatherJobTitle: clearable(detailFields.fatherJobTitle),
  fatherWorkPhone: clearable(detailFields.fatherWorkPhone),
  motherVisaNumber: clearable(detailFields.motherVisaNumber),
  motherVisaExpiry: clearable(detailFields.motherVisaExpiry),
  motherEmployerName: clearable(detailFields.motherEmployerName),
  motherJobTitle: clearable(detailFields.motherJobTitle),
  motherWorkPhone: clearable(detailFields.motherWorkPhone),
  guardianVisaNumber: clearable(detailFields.guardianVisaNumber),
  guardianVisaExpiry: clearable(detailFields.guardianVisaExpiry),
  guardianEmployerName: clearable(detailFields.guardianEmployerName),
  guardianJobTitle: clearable(detailFields.guardianJobTitle),
  guardianWorkPhone: clearable(detailFields.guardianWorkPhone),
  // NONE: no parent/guardian sponsors the student's visa (clears the current sponsor)
  visaSponsor: z.preprocess(blankToUndefined, z.enum(['FATHER', 'MOTHER', 'GUARDIAN', 'NONE']).optional()),
};

// On update, phones and Emirates IDs are checked in the controller against the stored values
// (utils/uaeFieldChanges.ts), so older records with non-UAE values can still be edited.
const parentInfoUpdateSchema = z.object({
  fatherName: z.string().optional(),
  fatherPhone: z.string().optional(),
  fatherEmiratesId: z.string().optional(),
  motherName: z.string().optional(),
  motherPhone: z.string().optional(),
  motherEmiratesId: z.string().optional(),
  guardianName: z.string().optional(),
  guardianPhone: z.string().optional(),
  guardianEmiratesId: z.string().optional(),
  guardianRelation: z.string().optional(),
  ...clearableDetailFields,
});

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

const documentSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  // Must be one of the DocumentType enum values, or saving the student fails
  type: z.enum(UAE_DOCUMENT_TYPES),
  mimeType: z.string().min(1),
  fileSize: z.number().optional(),
  base64Data: z.string().optional(),
}).optional();

export const createStudentSchema = z.object({
  firstNameEn: z.string().min(1).max(100),
  lastNameEn: z.string().min(1).max(100),
  firstNameAr: z.string().max(100).optional(),
  lastNameAr: z.string().max(100).optional(),
  admissionNumber: z.string().min(1).max(50),
  emiratesId: emiratesIdSchema,
  bloodGroup: z.string().max(10).optional(),
  nationality: z.string().max(50).optional(),
  // Stored in metaData (no column): residency category and religion
  category: z.preprocess(blankToUndefined, z.enum(['UAE_NATIONAL', 'GCC_NATIONAL', 'EXPATRIATE']).optional()),
  religion: z.preprocess(blankToUndefined, z.string().trim().max(50).optional()),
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

export const updateStudentSchema = createStudentSchema
  .extend({
    parentInfo: parentInfoUpdateSchema,
    emiratesId: z.string().max(20),
    contactInfo: z.object({ primaryPhone: z.string().min(1), email: z.string().email('Valid email is required') }),
  })
  .partial()
  .extend({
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
  phoneNumber: uaeMobileSchema,
  email: z.string().email(),
  documents: z.array(documentSchema).optional(),
});

export const updateTeacherSchema = createTeacherSchema.partial().extend({
  id: z.string().uuid().optional(),
  // Not stored by the teacher update (the phone lives on the user account); accepted as-is so older records save.
  phoneNumber: z.string().optional(),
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
