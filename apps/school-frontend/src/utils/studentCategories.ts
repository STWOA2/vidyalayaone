// Residency categories used on the admission and edit forms (stored in Student.metaData.category).
// Older records may hold Indian categories (General, OBC, ...); those count as not set.
export const STUDENT_CATEGORIES = [
  { value: 'UAE_NATIONAL', label: 'UAE National' },
  { value: 'GCC_NATIONAL', label: 'GCC National' },
  { value: 'EXPATRIATE', label: 'Expatriate' },
] as const;

export type StudentCategory = (typeof STUDENT_CATEGORIES)[number]['value'];

export const isStudentCategory = (value: unknown): value is StudentCategory =>
  STUDENT_CATEGORIES.some((c) => c.value === value);

export const studentCategoryLabel = (value: unknown): string | undefined =>
  STUDENT_CATEGORIES.find((c) => c.value === value)?.label;
