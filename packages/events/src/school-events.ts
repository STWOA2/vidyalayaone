import { z } from "zod";

export const ClassUpsertedPayload = z.object({
  classId: z.string().uuid(),
  schoolId: z.string().uuid(),
  name: z.string().min(1),
  section: z.string().optional(),
  academicYearId: z.string().uuid(),
});
export type ClassUpsertedPayload = z.infer<typeof ClassUpsertedPayload>;

export const AcademicYearUpsertedPayload = z.object({
  academicYearId: z.string().uuid(),
  schoolId: z.string().uuid(),
  name: z.string().min(1),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  isCurrent: z.boolean(),
});
export type AcademicYearUpsertedPayload = z.infer<typeof AcademicYearUpsertedPayload>;

export const TermUpsertedPayload = z.object({
  termId: z.string().uuid(),
  schoolId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  name: z.string().min(1),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  sortOrder: z.number().int().min(0),
});
export type TermUpsertedPayload = z.infer<typeof TermUpsertedPayload>;

export const LegalEntityUpdatedPayload = z.object({
  legalEntityId: z.string().uuid(),
  nameEn: z.string().min(1),
  nameAr: z.string().min(1),
  trn: z.string().min(1),
  settlementAccount: z.string().min(1),
  address: z.string().min(1),
  version: z.number().int().min(1),
});
export type LegalEntityUpdatedPayload = z.infer<typeof LegalEntityUpdatedPayload>;

export const SCHOOL_EVENT_TYPES = {
  ClassUpserted: "ClassUpserted",
  AcademicYearUpserted: "AcademicYearUpserted",
  TermUpserted: "TermUpserted",
  LegalEntityUpdated: "LegalEntityUpdated",
} as const;

export const SCHOOL_EVENT_SCHEMAS = {
  [SCHOOL_EVENT_TYPES.ClassUpserted]: ClassUpsertedPayload,
  [SCHOOL_EVENT_TYPES.AcademicYearUpserted]: AcademicYearUpsertedPayload,
  [SCHOOL_EVENT_TYPES.TermUpserted]: TermUpsertedPayload,
  [SCHOOL_EVENT_TYPES.LegalEntityUpdated]: LegalEntityUpdatedPayload,
} as const;
