// UAE school years start in late August and run to early July, so August onwards belongs to the next year.
// Copies live in profile-service and school-service (src/utils), school-frontend (src/utils) and
// platform-frontend (src/lib): keep them in step.
export const ACADEMIC_YEAR_START_MONTH = 8; // August

/** The academic year that a date falls in, as YYYY-YY (e.g. 2026-27). */
export function getCurrentAcademicYear(date: Date = new Date()): string {
  const year = date.getFullYear();
  const start = date.getMonth() + 1 >= ACADEMIC_YEAR_START_MONTH ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** The current academic year and the ones around it, newest last, for year pickers. */
export function getAcademicYearOptions(before = 2, after = 1, date: Date = new Date()): string[] {
  const current = Number(getCurrentAcademicYear(date).slice(0, 4));
  const years: string[] = [];
  for (let y = current - before; y <= current + after; y++) {
    years.push(`${y}-${String((y + 1) % 100).padStart(2, '0')}`);
  }
  return years;
}

/** The years that can be chosen or created: the current academic year and the next one. */
export function getSelectableAcademicYears(date: Date = new Date()): string[] {
  return getAcademicYearOptions(0, 1, date);
}
