import { z } from 'zod';
import { getSelectableAcademicYears } from '../utils/academicYear';

// Address schema for structured address validation
const addressSchema = z.object({
  address1: z.string().min(1, 'Address line 1 is required').max(255, 'Address line 1 too long'),
  address2: z.string().max(255, 'Address line 2 too long').optional(),
  locality: z.string().min(1, 'Locality is required').max(100, 'Locality too long'),
  city: z.string().min(1, 'City is required').max(100, 'City too long'),
  state: z.string().min(1, 'Emirate is required').max(100, 'Emirate too long'), // holds the emirate
  country: z.string().min(1, 'Country is required').max(100, 'Country too long'),
  pinCode: z.string().regex(/^\d{0,10}$/, 'P.O. Box must be up to 10 digits').optional(), // holds the P.O. Box (UAE has no postal codes)
  landmark: z.string().max(255, 'Landmark too long').optional(),
});

// Phone number validation for array
const phoneNumberSchema = z.string().regex(/^\+?[1-9]\d{1,14}$/, 'Invalid phone number format');

// School level enum validation - Fixed the enum definition
const schoolLevelSchema = z.enum(['primary', 'secondary', 'higher_secondary', 'mixed']);

// School service schemas
export const createSchoolSchema = z.object({
  name: z.string()
    .min(2, 'School name must be at least 2 characters')
    .max(255, 'School name must not exceed 255 characters')
    .trim(),
  
  subdomain: z.string()
    .min(3, 'Subdomain must be at least 3 characters')
    .max(50, 'Subdomain must not exceed 50 characters')
    .regex(/^[a-z0-9-]+$/, 'Subdomain can only contain lowercase letters, numbers, and hyphens')
    .regex(/^[a-z0-9]/, 'Subdomain must start with a letter or number')
    .regex(/[a-z0-9]$/, 'Subdomain must end with a letter or number')
    .refine(val => !val.includes('--'), 'Subdomain cannot contain consecutive hyphens'),
  
  address: addressSchema,
  
  level: schoolLevelSchema,
  
  board: z.string()
    .max(255, 'Board name too long')
    .trim()
    .optional(),
  
  schoolCode: z.string()
    .min(2, 'School code must be at least 2 characters')
    .max(50, 'School code must not exceed 50 characters')
    .regex(/^[A-Z0-9-_]+$/, 'School code can only contain uppercase letters, numbers, hyphens, and underscores')
    .optional(),
  
  phoneNumbers: z.array(phoneNumberSchema)
    .min(1, 'At least one phone number is required')
    .max(5, 'Maximum 5 phone numbers allowed')
    .refine(arr => new Set(arr).size === arr.length, 'Phone numbers must be unique'),
  
  email: z.string()
    .email('Invalid email format')
    .max(255, 'Email too long')
    .trim()
    .optional(),
  
  principalName: z.string()
    .min(2, 'Principal name must be at least 2 characters')
    .max(255, 'Principal name too long')
    .regex(/^[a-zA-Z\s.]+$/, 'Principal name can only contain letters, spaces, and dots')
    .trim()
    .optional(),
  
  establishedYear: z.number()
    .int('Established year must be an integer')
    .min(1800, 'Established year cannot be before 1800')
    .max(new Date().getFullYear(), 'Established year cannot be in the future')
    .optional(),
  
  language: z.string()
    .min(2, 'Language must be at least 2 characters')
    .max(50, 'Language name too long')
    .regex(/^[a-zA-Z\s]+$/, 'Language can only contain letters and spaces')
    .trim()
    .optional(),
  
  metaData: z.record(z.string(), z.any()) // Fixed: Added key type
    .optional()
    .refine(
      (data) => !data || JSON.stringify(data).length <= 10000,
      'Metadata too large (max 10KB)'
    ),
});

export const updateSchoolSchema = z.object({
  name: z.string()
    .min(2, 'School name must be at least 2 characters')
    .max(255, 'School name must not exceed 255 characters')
    .trim()
    .optional(),
  
  subdomain: z.string()
    .min(3, 'Subdomain must be at least 3 characters')
    .max(50, 'Subdomain must not exceed 50 characters')
    .regex(/^[a-z0-9-]+$/, 'Subdomain can only contain lowercase letters, numbers, and hyphens')
    .regex(/^[a-z0-9]/, 'Subdomain must start with a letter or number')
    .regex(/[a-z0-9]$/, 'Subdomain must end with a letter or number')
    .refine(val => !val.includes('--'), 'Subdomain cannot contain consecutive hyphens')
    .optional(),
  
  address: addressSchema.optional(),
  
  level: schoolLevelSchema.optional(),
  
  board: z.string()
    .max(255, 'Board name too long')
    .trim()
    .optional()
    .nullable(),
  
  schoolCode: z.string()
    .min(2, 'School code must be at least 2 characters')
    .max(50, 'School code must not exceed 50 characters')
    .regex(/^[A-Z0-9-_]+$/, 'School code can only contain uppercase letters, numbers, hyphens, and underscores')
    .optional()
    .nullable(),
  
  phoneNumbers: z.array(phoneNumberSchema)
    .min(1, 'At least one phone number is required')
    .max(5, 'Maximum 5 phone numbers allowed')
    .refine(arr => new Set(arr).size === arr.length, 'Phone numbers must be unique')
    .optional(),
  
  email: z.string()
    .email('Invalid email format')
    .max(255, 'Email too long')
    .trim()
    .optional()
    .nullable(),
  
  principalName: z.string()
    .min(2, 'Principal name must be at least 2 characters')
    .max(255, 'Principal name too long')
    .regex(/^[a-zA-Z\s.]+$/, 'Principal name can only contain letters, spaces, and dots')
    .trim()
    .optional()
    .nullable(),
  
  establishedYear: z.number()
    .int('Established year must be an integer')
    .min(1800, 'Established year cannot be before 1800')
    .max(new Date().getFullYear(), 'Established year cannot be in the future')
    .optional()
    .nullable(),
  
  language: z.string()
    .min(2, 'Language must be at least 2 characters')
    .max(50, 'Language name too long')
    .regex(/^[a-zA-Z\s]+$/, 'Language can only contain letters and spaces')
    .trim()
    .optional()
    .nullable(),
  
  metaData: z.record(z.string(), z.any()) // Fixed: Added key type
    .optional()
    .nullable()
    .refine(
      (data) => !data || JSON.stringify(data).length <= 10000,
      'Metadata too large (max 10KB)'
    ),
}).refine(
  (data) => Object.keys(data).length > 0,
  'At least one field must be provided for update'
);

// Classes, sections and class subjects can only be set up for the current or the next academic year.
const selectableAcademicYearSchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/, 'Academic year must be in format YYYY-YY (e.g., 2026-27)')
  .refine((y) => getSelectableAcademicYears().includes(y), {
    error: () => `Academic year must be the current or next one: ${getSelectableAcademicYears().join(' or ')}`,
  });

// Classes schema
export const createClassesSchema = z.object({
  schoolId: z.string().uuid('Invalid school ID format'),
  classes: z.array(z.string().min(1, 'Class name cannot be empty').max(50, 'Class name too long')).min(1, 'At least one class is required'),
  academicYear: selectableAcademicYearSchema
});

// Sections schema
export const createSectionsSchema = z.object({
  schoolId: z.string().uuid('Invalid school ID format'),
  academicYear: selectableAcademicYearSchema,
  sections: z.array(z.object({
    className: z.string().min(1, 'Class name cannot be empty'),
    sectionNames: z.array(z.string().min(1, 'Section name cannot be empty').max(20, 'Section name too long')).min(1, 'At least one section is required')
  })).optional()
});

// Global subjects schema
export const createGlobalSubjectsSchema = z.object({
  subjects: z.array(z.object({
    name: z.string().min(1, 'Subject name cannot be empty').max(100, 'Subject name too long'),
    code: z.string().min(1, 'Subject code cannot be empty').max(10, 'Subject code too long').regex(/^[A-Z0-9_-]+$/, 'Subject code can only contain uppercase letters, numbers, hyphens, and underscores'),
    description: z.string().max(500, 'Description too long').optional()
  })).min(1, 'At least one subject is required')
});

// Update one global subject (at least one field)
export const updateGlobalSubjectSchema = z.object({
  name: z.string().trim().min(1, 'Subject name cannot be empty').max(100, 'Subject name too long').optional(),
  code: z.string().trim().min(1, 'Subject code cannot be empty').max(10, 'Subject code too long').regex(/^[A-Z0-9_-]+$/, 'Subject code can only contain uppercase letters, numbers, hyphens, and underscores').optional(),
  description: z.string().trim().max(500, 'Description too long').nullable().optional(),
}).refine(d => d.name !== undefined || d.code !== undefined || d.description !== undefined, {
  message: 'Provide at least one field to update',
});

// Class subjects schema
export const createClassSubjectsSchema = z.object({
  schoolId: z.string().uuid('Invalid school ID format'),
  academicYear: selectableAcademicYearSchema,
  classSubjects: z.array(z.object({
    className: z.string().min(1, 'Class name cannot be empty'),
    subjectNames: z.array(z.string().min(1, 'Subject name cannot be empty')).min(1, 'At least one subject name is required')
  })).min(1, 'At least one class with subjects is required')
});

// Assign class teacher schema
export const assignClassTeacherSchema = z.object({
  sectionId: z.string().uuid('Invalid section ID format'),
  teacherId: z.string().uuid('Invalid teacher ID format')
});

// Type exports for TypeScript
export type CreateSchoolInput = z.infer<typeof createSchoolSchema>;
export type UpdateSchoolInput = z.infer<typeof updateSchoolSchema>;
export type CreateClassesInput = z.infer<typeof createClassesSchema>;
export type CreateSectionsInput = z.infer<typeof createSectionsSchema>;
export type CreateGlobalSubjectsInput = z.infer<typeof createGlobalSubjectsSchema>;
export type CreateClassSubjectsInput = z.infer<typeof createClassSubjectsSchema>;
export type AssignClassTeacherInput = z.infer<typeof assignClassTeacherSchema>;

// Fee structures (amounts in AED). Saving replaces the structure's items with the ones sent.
export const FEE_CATEGORIES = ['TUITION', 'REGISTRATION', 'TRANSPORT', 'BOOKS', 'UNIFORM', 'ACTIVITIES', 'EXAM', 'OTHER'] as const;
export const FEE_SCHEDULES = ['ANNUAL', 'TERM', 'MONTHLY'] as const;

const feeStructureItemSchema = z.object({
  category: z.enum(FEE_CATEGORIES),
  name: z.string().trim().min(1, 'Fee name is required').max(150, 'Fee name too long'),
  amount: z.coerce
    .number({ error: 'Amount must be a number' })
    .positive('Amount must be more than 0')
    .max(10_000_000, 'Amount is too large')
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'Amount can have at most 2 decimals'),
  isOptional: z.boolean().default(false),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD').nullish(),
  description: z.string().trim().max(500, 'Description too long').nullish(),
});

const feeStructureFields = {
  schoolId: z.string().uuid('Invalid school ID format').optional(), // platform admin only; school users use their own school
  name: z.string().trim().min(1, 'Structure name is required').max(150, 'Structure name too long'),
  classIds: z.array(z.string().uuid('Invalid class ID')).min(1, 'Choose at least one class'),
  paymentSchedule: z.enum(FEE_SCHEDULES).default('TERM'),
  notes: z.string().trim().max(2000, 'Notes too long').nullish(),
  isActive: z.boolean().optional(),
  items: z.array(feeStructureItemSchema).min(1, 'Add at least one fee').max(50, 'At most 50 fees per structure'),
};

export const createFeeStructureSchema = z.object({ ...feeStructureFields, academicYear: selectableAcademicYearSchema });

// On update the year may stay as it was even once it is no longer selectable; a changed year is checked in the controller.
export const updateFeeStructureSchema = z.object({
  ...feeStructureFields,
  academicYear: z.string().regex(/^\d{4}-\d{2}$/, 'Academic year must be in format YYYY-YY (e.g., 2026-27)'),
});

// Timetables: one weekly timetable per section. Saving replaces its periods and entries with the ones sent.
export const TIMETABLE_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM (24-hour)');

const timetablePeriodSchema = z
  .object({
    id: z.string().trim().min(1).max(50),
    label: z.string().trim().min(1, 'Period name is required').max(50, 'Period name too long'),
    startTime: timeOfDay,
    endTime: timeOfDay,
    isBreak: z.boolean().default(false),
  })
  .refine((p) => p.startTime < p.endTime, { message: 'A period must end after it starts', path: ['endTime'] });

const timetableEntrySchema = z.object({
  day: z.enum(TIMETABLE_DAYS),
  periodId: z.string().trim().min(1).max(50),
  subjectId: z.string().uuid('Invalid subject ID').nullish(),
  teacherId: z.string().uuid('Invalid teacher ID').nullish(),
  room: z.string().trim().max(50, 'Room too long').nullish(),
  note: z.string().trim().max(200, 'Note too long').nullish(),
});

export const saveTimetableSchema = z
  .object({
    workingDays: z.array(z.enum(TIMETABLE_DAYS)).min(1, 'Choose at least one working day'),
    periods: z.array(timetablePeriodSchema).min(1, 'Add at least one period').max(20, 'At most 20 periods a day'),
    entries: z.array(timetableEntrySchema).max(500),
  })
  .superRefine((data, ctx) => {
    const ids = new Set<string>();
    const sorted = [...data.periods].sort((a, b) => a.startTime.localeCompare(b.startTime));
    data.periods.forEach((p, i) => {
      if (ids.has(p.id)) ctx.addIssue({ code: 'custom', path: ['periods', i, 'id'], message: 'Duplicate period' });
      ids.add(p.id);
    });
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].startTime < sorted[i - 1].endTime) {
        ctx.addIssue({
          code: 'custom',
          path: ['periods'],
          message: `${sorted[i - 1].label} and ${sorted[i].label} overlap`,
        });
      }
    }
    const cells = new Set<string>();
    data.entries.forEach((e, i) => {
      if (!ids.has(e.periodId)) ctx.addIssue({ code: 'custom', path: ['entries', i, 'periodId'], message: 'Unknown period' });
      if (!data.workingDays.includes(e.day)) {
        ctx.addIssue({ code: 'custom', path: ['entries', i, 'day'], message: `${e.day} is not a working day` });
      }
      const key = `${e.day}:${e.periodId}`;
      if (cells.has(key)) ctx.addIssue({ code: 'custom', path: ['entries', i], message: 'Two entries for the same period' });
      cells.add(key);
    });
  });

export type SaveTimetableInput = z.infer<typeof saveTimetableSchema>;
