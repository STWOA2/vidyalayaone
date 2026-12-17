import { z } from "zod";

export const StudentAdmissionAcceptedPayload = z.object({
  studentId: z.string().uuid(),
  schoolId: z.string().uuid(),
  classId: z.string().uuid(),
  guardianPhone: z.string().min(1),
  guardianFirstNameEn: z.string().min(1),
  guardianLastNameEn: z.string().min(1),
  guardianFirstNameAr: z.string().min(1),
  guardianLastNameAr: z.string().min(1),
  guardianEmail: z.string().email().optional(),
});
export type StudentAdmissionAcceptedPayload = z.infer<typeof StudentAdmissionAcceptedPayload>;

export const StudentEnrolledPayload = z.object({
  studentId: z.string().uuid(),
  schoolId: z.string().uuid(),
  classId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  enrollmentId: z.string().uuid(),
});
export type StudentEnrolledPayload = z.infer<typeof StudentEnrolledPayload>;

export const EnrolmentChangedPayload = z.object({
  studentId: z.string().uuid(),
  schoolId: z.string().uuid(),
  enrollmentId: z.string().uuid(),
  oldClassId: z.string().uuid(),
  newClassId: z.string().uuid(),
  reason: z.string().min(1),
});
export type EnrolmentChangedPayload = z.infer<typeof EnrolmentChangedPayload>;

export const StudentWithdrawnPayload = z.object({
  studentId: z.string().uuid(),
  schoolId: z.string().uuid(),
  enrollmentId: z.string().uuid(),
  effectiveDate: z.string().datetime(),
  reason: z.string().min(1),
});
export type StudentWithdrawnPayload = z.infer<typeof StudentWithdrawnPayload>;

export const GuardianUpsertedPayload = z.object({
  guardianId: z.string().uuid(),
  schoolId: z.string().uuid(),
  studentId: z.string().uuid(),
  phone: z.string().min(1),
  firstNameEn: z.string().min(1),
  lastNameEn: z.string().min(1),
  firstNameAr: z.string().min(1),
  lastNameAr: z.string().min(1),
  email: z.string().email().optional(),
  relation: z.string().min(1),
});
export type GuardianUpsertedPayload = z.infer<typeof GuardianUpsertedPayload>;

export const UserProvisionedPayload = z.object({
  userId: z.string().uuid(),
  schoolId: z.string().uuid(),
  studentId: z.string().uuid(),
  guardianPhone: z.string().min(1),
});
export type UserProvisionedPayload = z.infer<typeof UserProvisionedPayload>;

export const UserProvisioningFailedPayload = z.object({
  schoolId: z.string().uuid(),
  studentId: z.string().uuid(),
  guardianPhone: z.string().min(1),
  errorCode: z.string().min(1),
  errorMessage: z.string().min(1),
});
export type UserProvisioningFailedPayload = z.infer<typeof UserProvisioningFailedPayload>;

export const PROFILE_EVENT_TYPES = {
  StudentAdmissionAccepted: "StudentAdmissionAccepted",
  StudentEnrolled: "StudentEnrolled",
  EnrolmentChanged: "EnrolmentChanged",
  StudentWithdrawn: "StudentWithdrawn",
  GuardianUpserted: "GuardianUpserted",
  UserProvisioned: "UserProvisioned",
  UserProvisioningFailed: "UserProvisioningFailed",
} as const;

export const PROFILE_EVENT_SCHEMAS = {
  [PROFILE_EVENT_TYPES.StudentAdmissionAccepted]: StudentAdmissionAcceptedPayload,
  [PROFILE_EVENT_TYPES.StudentEnrolled]: StudentEnrolledPayload,
  [PROFILE_EVENT_TYPES.EnrolmentChanged]: EnrolmentChangedPayload,
  [PROFILE_EVENT_TYPES.StudentWithdrawn]: StudentWithdrawnPayload,
  [PROFILE_EVENT_TYPES.GuardianUpserted]: GuardianUpsertedPayload,
  [PROFILE_EVENT_TYPES.UserProvisioned]: UserProvisionedPayload,
  [PROFILE_EVENT_TYPES.UserProvisioningFailed]: UserProvisioningFailedPayload,
} as const;
