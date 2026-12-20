export { EventEnvelopeSchema } from "./envelope.js";
export type { EventEnvelope } from "./envelope.js";

export {
  StudentAdmissionAcceptedPayload,
  StudentEnrolledPayload,
  EnrolmentChangedPayload,
  StudentWithdrawnPayload,
  GuardianUpsertedPayload,
  UserProvisionedPayload,
  UserProvisioningFailedPayload,
  PROFILE_EVENT_TYPES,
  PROFILE_EVENT_SCHEMAS,
} from "./profile-events.js";

export {
  ClassUpsertedPayload,
  AcademicYearUpsertedPayload,
  TermUpsertedPayload,
  LegalEntityUpdatedPayload,
  SCHOOL_EVENT_TYPES,
  SCHOOL_EVENT_SCHEMAS,
} from "./school-events.js";

export const ALL_EVENT_TYPES = {
  StudentAdmissionAccepted: "StudentAdmissionAccepted",
  StudentEnrolled: "StudentEnrolled",
  EnrolmentChanged: "EnrolmentChanged",
  StudentWithdrawn: "StudentWithdrawn",
  GuardianUpserted: "GuardianUpserted",
  UserProvisioned: "UserProvisioned",
  UserProvisioningFailed: "UserProvisioningFailed",
  ClassUpserted: "ClassUpserted",
  AcademicYearUpserted: "AcademicYearUpserted",
  TermUpserted: "TermUpserted",
  LegalEntityUpdated: "LegalEntityUpdated",
} as const;

export type EventType = keyof typeof ALL_EVENT_TYPES;
