import httpClient from './httpClient';

// School-service timetable API: one weekly timetable per section.

export const TIMETABLE_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
export type TimetableDay = (typeof TIMETABLE_DAYS)[number];

export const DAY_LABELS: Record<TimetableDay, string> = {
  MON: 'Monday',
  TUE: 'Tuesday',
  WED: 'Wednesday',
  THU: 'Thursday',
  FRI: 'Friday',
  SAT: 'Saturday',
  SUN: 'Sunday',
};

export interface TimetablePeriod {
  id: string;
  label: string;
  startTime: string; // HH:MM
  endTime: string;
  isBreak: boolean;
}

export interface TimetableEntryInput {
  day: TimetableDay;
  periodId: string;
  subjectId?: string | null;
  teacherId?: string | null;
  room?: string | null;
  note?: string | null;
}

export interface TimetableEntry extends TimetableEntryInput {
  subjectName: string | null;
  subjectCode: string | null;
  teacherName: string | null;
}

export interface Timetable {
  id: string;
  academicYear: string;
  workingDays: TimetableDay[];
  periods: TimetablePeriod[];
  entries: TimetableEntry[];
  updatedAt: string;
}

export interface TimetableInput {
  workingDays: TimetableDay[];
  periods: TimetablePeriod[];
  entries: TimetableEntryInput[];
}

export interface SectionTimetable {
  section: { id: string; name: string };
  class: { id: string; name: string; academicYear: string };
  timetable: Timetable | null;
  canEdit: boolean;
}

export interface MyTimetable {
  student: { id: string; name: string };
  section: { id: string; name: string } | null;
  class: { id: string; name: string; academicYear: string } | null;
  timetable: Timetable | null;
}

export interface TimetableSummary {
  sectionId: string;
  classId: string;
  entryCount: number;
  updatedAt: string;
}

export interface TeacherClash {
  day: TimetableDay;
  periodId: string;
  teacherId: string;
  withSection: string;
  withPeriod: string;
}

/** Thrown on save when teachers would be in two sections at once; save again with allowTeacherClashes to keep it. */
export class TeacherClashError extends Error {
  constructor(message: string, public clashes: TeacherClash[]) {
    super(message);
  }
}

type ApiError = {
  response?: {
    status?: number;
    data?: { error?: { message?: string; clashes?: TeacherClash[]; issues?: { path?: (string | number)[]; message: string }[] } };
  };
};

const errorMessage = (error: unknown, fallback: string) => {
  const data = (error as ApiError)?.response?.data?.error;
  const issue = data?.issues?.[0];
  if (issue) return issue.message;
  return data?.message || fallback;
};

export const timetablesAPI = {
  list: async (academicYear: string): Promise<TimetableSummary[]> => {
    try {
      const res = await httpClient.get('/school/timetables', { params: { academicYear } });
      return res.data.data.timetables;
    } catch (e) {
      throw new Error(errorMessage(e, 'Could not load timetables'));
    }
  },
  getSection: async (sectionId: string): Promise<SectionTimetable> => {
    try {
      const res = await httpClient.get(`/school/timetables/sections/${sectionId}`);
      return res.data.data;
    } catch (e) {
      throw new Error(errorMessage(e, 'Could not load the timetable'));
    }
  },
  save: async (sectionId: string, input: TimetableInput, allowTeacherClashes = false): Promise<SectionTimetable> => {
    try {
      const res = await httpClient.put(`/school/timetables/sections/${sectionId}`, input, {
        params: allowTeacherClashes ? { allowTeacherClashes: 'true' } : undefined,
      });
      return res.data.data;
    } catch (e) {
      const err = (e as ApiError)?.response;
      if (err?.status === 409 && err.data?.error?.clashes) {
        throw new TeacherClashError(errorMessage(e, 'Teacher clash'), err.data.error.clashes);
      }
      throw new Error(errorMessage(e, 'Could not save the timetable'));
    }
  },
  remove: async (sectionId: string): Promise<void> => {
    try {
      await httpClient.delete(`/school/timetables/sections/${sectionId}`);
    } catch (e) {
      throw new Error(errorMessage(e, 'Could not delete the timetable'));
    }
  },
  mine: async (): Promise<MyTimetable[]> => {
    try {
      const res = await httpClient.get('/school/timetables/mine');
      return res.data.data.students;
    } catch (e) {
      throw new Error(errorMessage(e, 'Could not load your timetable'));
    }
  },
};
