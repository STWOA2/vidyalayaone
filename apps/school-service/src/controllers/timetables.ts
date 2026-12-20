import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput, PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { logger } from '@noviq/logger';
import { saveTimetableSchema, TIMETABLE_DAYS } from '../validations/validationSchemas';
import { profileService } from '../services/profileService';

const { prisma } = DatabaseService;

// Section timetables. School admins (class.manage_timetable) build them; staff who can view classes see any
// section's timetable; students and parents (class.view_timetable only) see the timetables of their own students.

interface Period {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
}

const fail = (res: Response, status: number, message: string, extra: Record<string, unknown> = {}) => {
  res.status(status).json({ success: false, error: { message, ...extra }, timestamp: new Date().toISOString() });
};

const canManage = () => hasPermission(PERMISSIONS.CLASS.MANAGE_TIMETABLE);
/** Staff see every section; students and parents only their own. */
const canViewAnySection = () =>
  canManage() ||
  (hasPermission(PERMISSIONS.CLASS.VIEW_TIMETABLE) && (hasPermission(PERMISSIONS.CLASS.VIEW) || hasPermission(PERMISSIONS.SECTION.VIEW)));

const contextToken = (req: Request) => req.headers['x-context-token'] as string | undefined;

const dayOrder = (days: string[]) => TIMETABLE_DAYS.filter((d) => days.includes(d));
const byStart = (a: Period, b: Period) => a.startTime.localeCompare(b.startTime);

function loadSection(schoolId: string, sectionId: string) {
  return prisma.section.findFirst({
    where: { id: sectionId, class: { schoolId } },
    select: { id: true, name: true, class: { select: { id: true, name: true, academicYear: true } } },
  });
}

function loadTimetable(sectionId: string) {
  return prisma.timetable.findFirst({ where: { sectionId }, include: { entries: true } });
}

type TimetableWithEntries = NonNullable<Awaited<ReturnType<typeof loadTimetable>>>;

async function teacherNames(ids: string[], token?: string) {
  const names = new Map<string, string>();
  await Promise.all(
    ids.map(async (id) => {
      const result = await profileService.getTeacherDetails(id, token);
      const t = result.success ? result.data?.teacher : undefined;
      if (t) names.set(id, [t.firstNameEn, t.lastNameEn].filter(Boolean).join(' '));
    }),
  );
  return names;
}

/** The timetable with subject and teacher names, ready for the page. */
async function present(timetable: TimetableWithEntries | null, token?: string) {
  if (!timetable) return null;
  const subjectIds = [...new Set(timetable.entries.map((e) => e.subjectId).filter((id): id is string => !!id))];
  const teacherIds = [...new Set(timetable.entries.map((e) => e.teacherId).filter((id): id is string => !!id))];
  const [subjects, teachers] = await Promise.all([
    subjectIds.length ? prisma.subject.findMany({ where: { id: { in: subjectIds } }, select: { id: true, name: true, code: true } }) : [],
    teacherNames(teacherIds, token),
  ]);
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  return {
    id: timetable.id,
    academicYear: timetable.academicYear,
    workingDays: dayOrder(timetable.workingDays),
    periods: [...((timetable.periods as unknown as Period[]) ?? [])].sort(byStart),
    entries: timetable.entries.map((e) => ({
      day: e.day,
      periodId: e.periodId,
      subjectId: e.subjectId,
      subjectName: e.subjectId ? subjectById.get(e.subjectId)?.name ?? 'Removed subject' : null,
      subjectCode: e.subjectId ? subjectById.get(e.subjectId)?.code ?? null : null,
      teacherId: e.teacherId,
      teacherName: e.teacherId ? teachers.get(e.teacherId) ?? 'Unknown teacher' : null,
      room: e.room,
      note: e.note,
    })),
    updatedAt: timetable.updatedAt,
  };
}

const sectionInfo = (section: NonNullable<Awaited<ReturnType<typeof loadSection>>>) => ({
  section: { id: section.id, name: section.name },
  class: { id: section.class.id, name: section.class.name, academicYear: section.class.academicYear },
});

/** GET /timetables/sections/:sectionId — one section's timetable (null when none has been made yet). */
export async function getSectionTimetable(req: Request, res: Response): Promise<void> {
  try {
    const schoolId = req.claims?.schoolId;
    if (!schoolId) return fail(res, 403, 'No school is linked to your account');
    if (!canViewAnySection()) return fail(res, 403, 'You do not have permission to view this timetable');

    const section = await loadSection(schoolId, req.params.sectionId);
    if (!section) return fail(res, 404, 'Section not found');

    const timetable = await present(await loadTimetable(section.id), contextToken(req));
    res.json({ success: true, data: { ...sectionInfo(section), timetable, canEdit: canManage() }, timestamp: new Date().toISOString() });
  } catch (error) {
    logger.error('Error fetching section timetable', { error: error instanceof Error ? error.message : error });
    fail(res, 500, 'Internal server error while fetching the timetable');
  }
}

/** GET /timetables?academicYear= — which sections of the year have a timetable, for the admin's section picker. */
export async function listTimetables(req: Request, res: Response): Promise<void> {
  try {
    const schoolId = req.claims?.schoolId;
    if (!schoolId) return fail(res, 403, 'No school is linked to your account');
    if (!canViewAnySection()) return fail(res, 403, 'You do not have permission to view timetables');
    const academicYear = req.query.academicYear as string | undefined;

    const timetables = await prisma.timetable.findMany({
      where: { ...(academicYear && { academicYear }) },
      select: { sectionId: true, classId: true, updatedAt: true, _count: { select: { entries: true } } },
    });
    res.json({
      success: true,
      data: {
        timetables: timetables.map((t) => ({ sectionId: t.sectionId, classId: t.classId, entryCount: t._count.entries, updatedAt: t.updatedAt })),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('Error listing timetables', { error: error instanceof Error ? error.message : error });
    fail(res, 500, 'Internal server error while listing timetables');
  }
}

const overlaps = (a: Period, b: Period) => a.startTime < b.endTime && b.startTime < a.endTime;

/** Teachers this timetable puts in two places at once, against the other timetables of the same year. */
async function teacherClashes(timetableId: string | undefined, academicYear: string, periods: Period[], entries: { day: string; periodId: string; teacherId?: string | null }[]) {
  const withTeacher = entries.filter((e) => e.teacherId);
  if (withTeacher.length === 0) return [];
  const teacherIds = [...new Set(withTeacher.map((e) => e.teacherId!))];

  const others = await prisma.timetable.findMany({
    where: { academicYear, ...(timetableId && { id: { not: timetableId } }), entries: { some: { teacherId: { in: teacherIds } } } },
    include: { entries: { where: { teacherId: { in: teacherIds } } } },
  });
  if (others.length === 0) return [];

  const sections = await prisma.section.findMany({
    where: { id: { in: others.map((o) => o.sectionId) } },
    select: { id: true, name: true, class: { select: { name: true } } },
  });
  const sectionName = new Map(sections.map((s) => [s.id, `${s.class.name} ${s.name}`]));
  const periodById = new Map(periods.map((p) => [p.id, p]));

  const clashes: { day: string; periodId: string; teacherId: string; withSection: string; withPeriod: string }[] = [];
  for (const entry of withTeacher) {
    const mine = periodById.get(entry.periodId);
    if (!mine) continue;
    for (const other of others) {
      const otherPeriods = new Map(((other.periods as unknown as Period[]) ?? []).map((p) => [p.id, p]));
      for (const theirs of other.entries) {
        if (theirs.teacherId !== entry.teacherId || theirs.day !== entry.day) continue;
        const theirPeriod = otherPeriods.get(theirs.periodId);
        if (theirPeriod && overlaps(mine, theirPeriod)) {
          clashes.push({
            day: entry.day,
            periodId: entry.periodId,
            teacherId: entry.teacherId!,
            withSection: sectionName.get(other.sectionId) ?? 'another section',
            withPeriod: `${theirPeriod.label} (${theirPeriod.startTime}–${theirPeriod.endTime})`,
          });
        }
      }
    }
  }
  return clashes;
}

/**
 * PUT /timetables/sections/:sectionId — create or replace a section's timetable.
 * A teacher booked in another section at the same time is refused with 409 and the clashes,
 * unless ?allowTeacherClashes=true (e.g. a combined PE lesson).
 */
export async function saveSectionTimetable(req: Request, res: Response): Promise<void> {
  try {
    const schoolId = req.claims?.schoolId;
    if (!schoolId) return fail(res, 403, 'No school is linked to your account');
    if (!canManage()) return fail(res, 403, 'You do not have permission to manage timetables');

    const validation = validateInput(saveTimetableSchema, req.body, res);
    if (!validation.success) return;
    const data = validation.data;

    const section = await loadSection(schoolId, req.params.sectionId);
    if (!section) return fail(res, 404, 'Section not found');

    const periods: Period[] = [...data.periods].sort(byStart).map((p) => ({ ...p, isBreak: p.isBreak ?? false }));
    const breakIds = new Set(periods.filter((p) => p.isBreak).map((p) => p.id));
    // Breaks carry no lessons; empty cells are not stored.
    const entries = data.entries.filter((e) => !breakIds.has(e.periodId) && (e.subjectId || e.teacherId || e.room || e.note));

    const subjectIds = [...new Set(entries.map((e) => e.subjectId).filter((id): id is string => !!id))];
    if (subjectIds.length) {
      const found = await prisma.subject.count({ where: { id: { in: subjectIds } } });
      if (found !== subjectIds.length) return fail(res, 400, 'Some subjects no longer exist');
    }

    const existing = await prisma.timetable.findFirst({ where: { sectionId: section.id }, select: { id: true } });

    if (req.query.allowTeacherClashes !== 'true') {
      const clashes = await teacherClashes(existing?.id, section.class.academicYear, periods, entries);
      if (clashes.length) return fail(res, 409, 'Some teachers are already teaching another section at that time', { clashes });
    }

    const rows = entries.map((e) => ({
      day: e.day,
      periodId: e.periodId,
      subjectId: e.subjectId || null,
      teacherId: e.teacherId || null,
      room: e.room || null,
      note: e.note || null,
    }));
    const fields = { workingDays: dayOrder(data.workingDays), periods: periods as any, updatedBy: req.claims?.sub };

    const id = await prisma.$transaction(async (tx) => {
      if (existing) {
        await tx.timetableEntry.deleteMany({ where: { timetableId: existing.id } });
        await tx.timetable.update({ where: { id: existing.id }, data: { ...fields, entries: { create: rows } } });
        return existing.id;
      }
      const created = await tx.timetable.create({
        data: {
          schoolId,
          classId: section.class.id,
          sectionId: section.id,
          academicYear: section.class.academicYear,
          createdBy: req.claims?.sub,
          ...fields,
          entries: { create: rows },
        },
      });
      return created.id;
    });

    logger.info('Timetable saved', { schoolId, sectionId: section.id, timetableId: id, entries: rows.length });
    const timetable = await present(await loadTimetable(section.id), contextToken(req));
    res.status(existing ? 200 : 201).json({
      success: true,
      data: { ...sectionInfo(section), timetable, canEdit: true },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('Error saving timetable', { error: error instanceof Error ? error.message : error });
    fail(res, 500, 'Internal server error while saving the timetable');
  }
}

/** DELETE /timetables/sections/:sectionId — remove a section's timetable. */
export async function deleteSectionTimetable(req: Request, res: Response): Promise<void> {
  try {
    const schoolId = req.claims?.schoolId;
    if (!schoolId) return fail(res, 403, 'No school is linked to your account');
    if (!canManage()) return fail(res, 403, 'You do not have permission to manage timetables');

    const existing = await prisma.timetable.findFirst({ where: { sectionId: req.params.sectionId }, select: { id: true } });
    if (!existing) return fail(res, 404, 'This section has no timetable');

    await prisma.timetable.delete({ where: { id: existing.id } });
    logger.info('Timetable deleted', { schoolId, sectionId: req.params.sectionId });
    res.json({ success: true, data: { message: 'Timetable deleted' }, timestamp: new Date().toISOString() });
  } catch (error) {
    logger.error('Error deleting timetable', { error: error instanceof Error ? error.message : error });
    fail(res, 500, 'Internal server error while deleting the timetable');
  }
}

/** GET /timetables/mine — the timetables of the signed-in student, or of a parent's children. Read-only. */
export async function getMyTimetables(req: Request, res: Response): Promise<void> {
  try {
    const schoolId = req.claims?.schoolId;
    if (!schoolId) return fail(res, 403, 'No school is linked to your account');
    if (!hasPermission(PERMISSIONS.CLASS.VIEW_TIMETABLE)) return fail(res, 403, 'You do not have permission to view timetables');

    const token = contextToken(req);
    const students = await profileService.getMyStudents(token);

    const results = await Promise.all(
      students.map(async (student) => {
        const enrollment = student.enrollments[0];
        if (!enrollment) return { student: { id: student.id, name: student.name }, section: null, class: null, timetable: null };
        const section = await loadSection(schoolId, enrollment.sectionId);
        if (!section) return { student: { id: student.id, name: student.name }, section: null, class: null, timetable: null };
        return {
          student: { id: student.id, name: student.name },
          ...sectionInfo(section),
          timetable: await present(await loadTimetable(section.id), token),
        };
      }),
    );

    res.json({ success: true, data: { students: results }, timestamp: new Date().toISOString() });
  } catch (error) {
    logger.error('Error fetching own timetables', { error: error instanceof Error ? error.message : error });
    fail(res, 500, 'Internal server error while fetching your timetable');
  }
}
