import DatabaseService from '../services/database';
import { DEFAULT_SCHOOL_ROLES } from '@noviq/common-utils';

const { prisma } = DatabaseService;

/**
 * Creates the default school roles (TEACHER, STUDENT, PARENT) a school does not have yet.
 * Roles that already exist are left unchanged, so it is safe to run again (e.g. on re-approval).
 */
export async function ensureDefaultSchoolRoles(schoolId: string): Promise<{ created: string[]; existing: string[] }> {
  const created: string[] = [];
  const existing: string[] = [];

  for (const role of DEFAULT_SCHOOL_ROLES) {
    const found = await prisma.role.findFirst({ where: { name: role.name, schoolId }, select: { id: true } });
    if (found) {
      existing.push(role.name);
      continue;
    }
    await prisma.role.create({
      data: { name: role.name, description: role.description, permissions: role.permissions, schoolId },
    });
    created.push(role.name);
  }

  return { created, existing };
}
