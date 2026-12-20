import { Request, Response } from 'express';
import DatabaseService from '../services/database';
import { validateInput, PERMISSIONS, hasPermission } from '@noviq/common-utils';
import { logger } from '@noviq/logger';
import { createFeeStructureSchema, updateFeeStructureSchema } from '../validations/validationSchemas';
import { getSelectableAcademicYears } from '../utils/academicYear';

const { prisma } = DatabaseService;

// Fee structures are managed by school users for their own school (fee.view/create/update/delete), and by the
// platform admin for any school (fee.manage_all_schools, passing schoolId).

const fail = (res: Response, status: number, message: string, extra: Record<string, unknown> = {}) => {
  res.status(status).json({ success: false, error: { message, ...extra }, timestamp: new Date().toISOString() });
};

const canManageAllSchools = () => hasPermission(PERMISSIONS.FEE.MANAGE_ALL_SCHOOLS);

/** The school a request acts on, or null after sending an error. */
function resolveSchoolId(req: Request, res: Response, requested: string | undefined, permission: string): string | null {
  const own = req.claims?.schoolId || undefined;
  if (canManageAllSchools()) {
    const schoolId = requested || own;
    if (!schoolId) {
      fail(res, 400, 'schoolId is required');
      return null;
    }
    return schoolId;
  }
  if (!hasPermission(permission)) {
    fail(res, 403, 'You do not have permission to manage fee structures');
    return null;
  }
  if (!own) {
    fail(res, 403, 'No school is linked to your account');
    return null;
  }
  if (requested && requested !== own) {
    fail(res, 403, 'You can only manage fee structures of your own school');
    return null;
  }
  return own;
}

type StructureWithItems = Awaited<ReturnType<typeof loadStructure>>;

function loadStructure(id: string, schoolId: string) {
  return prisma.feeStructure.findFirst({
    where: { id, schoolId },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  });
}

async function classNamesFor(schoolId: string, classIds: string[]) {
  if (classIds.length === 0) return new Map<string, string>();
  const classes = await prisma.class.findMany({ where: { schoolId, id: { in: classIds } }, select: { id: true, name: true } });
  return new Map(classes.map((c) => [c.id, c.name]));
}

function present(structure: NonNullable<StructureWithItems>, names: Map<string, string>) {
  const items = structure.items.map((item) => ({
    ...item,
    amount: Number(item.amount),
    dueDate: item.dueDate ? item.dueDate.toISOString().slice(0, 10) : null,
  }));
  const total = items.reduce((sum, i) => sum + i.amount, 0);
  const requiredTotal = items.filter((i) => !i.isOptional).reduce((sum, i) => sum + i.amount, 0);
  return {
    ...structure,
    items,
    classes: structure.classIds.map((id) => ({ id, name: names.get(id) ?? 'Removed class' })),
    currency: 'AED',
    total: Math.round(total * 100) / 100,
    requiredTotal: Math.round(requiredTotal * 100) / 100,
  };
}

/** Classes must belong to the school and to the structure's academic year. */
async function checkClasses(res: Response, schoolId: string, academicYear: string, classIds: string[]) {
  const unique = [...new Set(classIds)];
  const found = await prisma.class.count({ where: { schoolId, academicYear, id: { in: unique } } });
  if (found !== unique.length) {
    fail(res, 400, `Some classes are not ${academicYear} classes of this school`);
    return null;
  }
  return unique;
}

const itemRows = (items: { category: any; name: string; amount: number; isOptional: boolean; dueDate?: string | null; description?: string | null }[]) =>
  items.map((item, index) => ({
    category: item.category,
    name: item.name,
    amount: item.amount,
    isOptional: item.isOptional,
    dueDate: item.dueDate ? new Date(`${item.dueDate}T00:00:00.000Z`) : null,
    description: item.description || null,
    sortOrder: index,
  }));

const handleUniqueName = (res: Response, error: any) => {
  if (error?.code === 'P2002') {
    fail(res, 409, 'A fee structure with this name already exists for this academic year');
    return true;
  }
  return false;
};

export async function listFeeStructures(req: Request, res: Response): Promise<void> {
  try {
    const schoolId = resolveSchoolId(req, res, req.query.schoolId as string | undefined, PERMISSIONS.FEE.VIEW);
    if (!schoolId) return;
    const academicYear = req.query.academicYear as string | undefined;

    const structures = await prisma.feeStructure.findMany({
      where: { schoolId, ...(academicYear && { academicYear }) },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ academicYear: 'desc' }, { name: 'asc' }],
    });
    const names = await classNamesFor(schoolId, [...new Set(structures.flatMap((s) => s.classIds))]);

    res.json({
      success: true,
      data: { schoolId, academicYear: academicYear ?? null, feeStructures: structures.map((s) => present(s, names)) },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('Error listing fee structures', { error: error instanceof Error ? error.message : error });
    fail(res, 500, 'Internal server error while listing fee structures');
  }
}

export async function createFeeStructure(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(createFeeStructureSchema, req.body, res);
    if (!validation.success) return;
    const data = validation.data;

    const schoolId = resolveSchoolId(req, res, data.schoolId, PERMISSIONS.FEE.CREATE);
    if (!schoolId) return;
    const classIds = await checkClasses(res, schoolId, data.academicYear, data.classIds);
    if (!classIds) return;

    const created = await prisma.feeStructure.create({
      data: {
        schoolId,
        name: data.name,
        academicYear: data.academicYear,
        classIds,
        paymentSchedule: data.paymentSchedule,
        notes: data.notes || null,
        isActive: data.isActive ?? true,
        createdBy: req.claims?.sub,
        updatedBy: req.claims?.sub,
        items: { create: itemRows(data.items) },
      },
    });
    const structure = await loadStructure(created.id, schoolId);
    logger.info('Fee structure created', { schoolId, feeStructureId: created.id });
    res.status(201).json({
      success: true,
      data: { feeStructure: present(structure!, await classNamesFor(schoolId, classIds)) },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    if (handleUniqueName(res, error)) return;
    logger.error('Error creating fee structure', { error: error instanceof Error ? error.message : error });
    fail(res, 500, 'Internal server error while creating fee structure');
  }
}

export async function updateFeeStructure(req: Request, res: Response): Promise<void> {
  try {
    const validation = validateInput(updateFeeStructureSchema, req.body, res);
    if (!validation.success) return;
    const data = validation.data;

    const schoolId = resolveSchoolId(req, res, data.schoolId ?? (req.query.schoolId as string | undefined), PERMISSIONS.FEE.UPDATE);
    if (!schoolId) return;

    const existing = await prisma.feeStructure.findFirst({ where: { id: req.params.feeStructureId, schoolId } });
    if (!existing) return fail(res, 404, 'Fee structure not found');

    if (data.academicYear !== existing.academicYear && !getSelectableAcademicYears().includes(data.academicYear)) {
      return fail(res, 400, `Academic year must be the current or next one: ${getSelectableAcademicYears().join(' or ')}`);
    }
    const classIds = await checkClasses(res, schoolId, data.academicYear, data.classIds);
    if (!classIds) return;

    await prisma.$transaction(async (tx) => {
      await tx.feeStructureItem.deleteMany({ where: { feeStructureId: existing.id } });
      await tx.feeStructure.update({
        where: { id: existing.id },
        data: {
          name: data.name,
          academicYear: data.academicYear,
          classIds,
          paymentSchedule: data.paymentSchedule,
          notes: data.notes || null,
          isActive: data.isActive ?? existing.isActive,
          updatedBy: req.claims?.sub,
          items: { create: itemRows(data.items) },
        },
      });
    });
    const structure = await loadStructure(existing.id, schoolId);
    logger.info('Fee structure updated', { schoolId, feeStructureId: existing.id });
    res.json({
      success: true,
      data: { feeStructure: present(structure!, await classNamesFor(schoolId, classIds)) },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    if (handleUniqueName(res, error)) return;
    logger.error('Error updating fee structure', { error: error instanceof Error ? error.message : error });
    fail(res, 500, 'Internal server error while updating fee structure');
  }
}

export async function deleteFeeStructure(req: Request, res: Response): Promise<void> {
  try {
    const schoolId = resolveSchoolId(req, res, req.query.schoolId as string | undefined, PERMISSIONS.FEE.DELETE);
    if (!schoolId) return;

    const existing = await prisma.feeStructure.findFirst({ where: { id: req.params.feeStructureId, schoolId } });
    if (!existing) return fail(res, 404, 'Fee structure not found');

    await prisma.feeStructure.delete({ where: { id: existing.id } });
    logger.info('Fee structure deleted', { schoolId, feeStructureId: existing.id });
    res.json({ success: true, data: { message: 'Fee structure deleted', id: existing.id }, timestamp: new Date().toISOString() });
  } catch (error) {
    logger.error('Error deleting fee structure', { error: error instanceof Error ? error.message : error });
    fail(res, 500, 'Internal server error while deleting fee structure');
  }
}

/** Schools the platform admin can pick on the fee structures page. */
export async function listSchoolsForFees(req: Request, res: Response): Promise<void> {
  try {
    if (!canManageAllSchools()) return fail(res, 403, 'You do not have permission to manage fee structures of all schools');
    const schools = await prisma.school.findMany({
      select: { id: true, name: true, subdomain: true, isActive: true },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data: { schools }, timestamp: new Date().toISOString() });
  } catch (error) {
    logger.error('Error listing schools for fees', { error: error instanceof Error ? error.message : error });
    fail(res, 500, 'Internal server error while listing schools');
  }
}
