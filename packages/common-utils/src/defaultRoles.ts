import { PERMISSIONS } from "./permissions";

/** A role every school gets when it is approved (auth-service creates them per school). */
export interface DefaultSchoolRole {
  name: string;
  description: string;
  permissions: string[];
}

/**
 * Roles the services look up by name for a school: TEACHER (create teacher), STUDENT (create student,
 * accept application) and PARENT (parent OTP login). School owners and admins use the platform-wide
 * DEFAULT role instead. Roles that already exist for a school are left as they are, so a school's
 * own changes to their permissions are kept.
 */
export const DEFAULT_SCHOOL_ROLES: DefaultSchoolRole[] = [
  {
    name: "TEACHER",
    description: "Teacher: classes, attendance, grading and messages for assigned classes",
    permissions: [
      PERMISSIONS.DASHBOARD.VIEW,
      PERMISSIONS.ME.VIEW,
      PERMISSIONS.STUDENT.VIEW,
      PERMISSIONS.STUDENT.VIEW_DETAILS,
      PERMISSIONS.TEACHER.VIEW,
      PERMISSIONS.CLASS.VIEW,
      PERMISSIONS.CLASS.VIEW_TIMETABLE,
      PERMISSIONS.SECTION.VIEW,
      PERMISSIONS.SUBJECT.VIEW,
      PERMISSIONS.ATTENDANCE.VIEW,
      PERMISSIONS.ATTENDANCE.MARK,
      PERMISSIONS.ATTENDANCE.EDIT,
      PERMISSIONS.ATTENDANCE.VIEW_REPORTS,
      PERMISSIONS.EXAM.VIEW,
      PERMISSIONS.EXAM.GRADE,
      PERMISSIONS.EXAM.VIEW_RESULTS,
      PERMISSIONS.ACADEMIC_CALENDAR.VIEW,
      PERMISSIONS.COMMUNICATION.SEND_MESSAGE,
      PERMISSIONS.COMMUNICATION.VIEW_MESSAGES,
      PERMISSIONS.REPORT.VIEW_TEACHER,
    ],
  },
  {
    name: "STUDENT",
    description: "Student: own profile, attendance, results, timetable and fees",
    permissions: [
      PERMISSIONS.DASHBOARD.VIEW,
      PERMISSIONS.ME.VIEW,
      PERMISSIONS.STUDENT.VIEW_OWN,
      PERMISSIONS.ATTENDANCE.VIEW_OWN,
      PERMISSIONS.EXAM.VIEW_OWN_RESULTS,
      PERMISSIONS.CLASS.VIEW_TIMETABLE,
      PERMISSIONS.SUBJECT.VIEW,
      PERMISSIONS.ACADEMIC_CALENDAR.VIEW,
      PERMISSIONS.FEE.VIEW_OWN,
      PERMISSIONS.COMMUNICATION.VIEW_MESSAGES,
      PERMISSIONS.REPORT.VIEW_STUDENT,
    ],
  },
  {
    name: "PARENT",
    description: "Parent: own children's profile, attendance, results and timetable; view and pay fees",
    permissions: [
      PERMISSIONS.DASHBOARD.VIEW,
      PERMISSIONS.ME.VIEW,
      PERMISSIONS.STUDENT.VIEW_OWN,
      PERMISSIONS.ATTENDANCE.VIEW_OWN,
      PERMISSIONS.EXAM.VIEW_OWN_RESULTS,
      PERMISSIONS.CLASS.VIEW_TIMETABLE,
      PERMISSIONS.ACADEMIC_CALENDAR.VIEW,
      PERMISSIONS.FEE.VIEW_OWN,
      PERMISSIONS.FEE.PAY,
      PERMISSIONS.COMMUNICATION.VIEW_MESSAGES,
    ],
  },
];
