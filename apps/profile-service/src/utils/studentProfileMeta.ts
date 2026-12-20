import { Prisma } from '../generated/client';

// Student fields without a column of their own, kept in Student.metaData: category (UAE national,
// GCC national or expatriate) and religion.
export interface StudentProfileFields {
  category?: string;
  religion?: string;
}

/** metaData for a new student, or undefined when neither field was given. */
export function studentProfileMeta({ category, religion }: StudentProfileFields): Prisma.InputJsonObject | undefined {
  const meta: Record<string, string> = {};
  if (category) meta.category = category;
  if (religion) meta.religion = religion;
  return Object.keys(meta).length > 0 ? meta : undefined;
}

/** The stored metaData with the given fields replaced; undefined (leave as is) when none was sent. */
export function mergeStudentProfileMeta(stored: Prisma.JsonValue | null, fields: StudentProfileFields): Prisma.InputJsonObject | undefined {
  const changes = studentProfileMeta(fields);
  if (!changes) return undefined;
  const base = stored && typeof stored === 'object' && !Array.isArray(stored) ? (stored as Prisma.InputJsonObject) : {};
  return { ...base, ...changes };
}
