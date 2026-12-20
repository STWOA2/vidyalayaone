// Create / edit dialog for a fee structure (amounts in AED).
// The same component is used by the platform frontend (apps/platform-frontend/src/components/fees): keep them in step.
import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export const FEE_CATEGORIES = [
  { value: 'TUITION', label: 'Tuition' },
  { value: 'REGISTRATION', label: 'Registration' },
  { value: 'TRANSPORT', label: 'Transport' },
  { value: 'BOOKS', label: 'Books' },
  { value: 'UNIFORM', label: 'Uniform' },
  { value: 'ACTIVITIES', label: 'Activities' },
  { value: 'EXAM', label: 'Examination' },
  { value: 'OTHER', label: 'Other' },
] as const;

export const FEE_SCHEDULES = [
  { value: 'TERM', label: 'Per term' },
  { value: 'ANNUAL', label: 'Annual' },
  { value: 'MONTHLY', label: 'Monthly' },
] as const;

export type FeeCategory = (typeof FEE_CATEGORIES)[number]['value'];
export type FeeSchedule = (typeof FEE_SCHEDULES)[number]['value'];

export interface FeeStructureItem {
  id?: string;
  category: FeeCategory;
  name: string;
  amount: number;
  isOptional: boolean;
  dueDate?: string | null;
  description?: string | null;
}

export interface FeeStructure {
  id: string;
  schoolId: string;
  name: string;
  academicYear: string;
  classIds: string[];
  classes: { id: string; name: string }[];
  paymentSchedule: FeeSchedule;
  notes?: string | null;
  isActive: boolean;
  items: FeeStructureItem[];
  total: number;
  requiredTotal: number;
  currency: string;
  updatedAt: string;
}

export interface FeeStructureInput {
  name: string;
  academicYear: string;
  classIds: string[];
  paymentSchedule: FeeSchedule;
  notes?: string | null;
  isActive: boolean;
  items: FeeStructureItem[];
}

export const formatAed = (amount: number) =>
  `AED ${amount.toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface ItemRow {
  key: number;
  category: FeeCategory;
  name: string;
  amount: string;
  isOptional: boolean;
  dueDate: string;
  description: string;
}

let rowKey = 0;
const newRow = (item?: FeeStructureItem): ItemRow => ({
  key: ++rowKey,
  category: item?.category ?? 'TUITION',
  name: item?.name ?? (item ? '' : 'Tuition fee'),
  amount: item ? String(item.amount) : '',
  isOptional: item?.isOptional ?? false,
  dueDate: item?.dueDate ?? '',
  description: item?.description ?? '',
});

const AMOUNT = /^\d+(\.\d{1,2})?$/;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The structure being edited; leave out to create one. */
  initial?: FeeStructure | null;
  /** Years that can be chosen (current and next). An edited structure keeps its own year in the list. */
  academicYears: string[];
  defaultAcademicYear: string;
  /** Loads the school's classes for a year. */
  loadClasses: (academicYear: string) => Promise<{ id: string; name: string }[]>;
  /** Saves; reject with an Error whose message is shown in the dialog. */
  onSave: (input: FeeStructureInput) => Promise<void>;
}

export function FeeStructureEditor({ open, onOpenChange, initial, academicYears, defaultAcademicYear, loadClasses, onSave }: Props) {
  const [name, setName] = useState('');
  const [academicYear, setAcademicYear] = useState(defaultAcademicYear);
  const [classIds, setClassIds] = useState<string[]>([]);
  const [paymentSchedule, setPaymentSchedule] = useState<FeeSchedule>('TERM');
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [rows, setRows] = useState<ItemRow[]>([newRow()]);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset the form whenever the dialog opens.
  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? '');
    setAcademicYear(initial?.academicYear ?? defaultAcademicYear);
    setClassIds(initial?.classIds ?? []);
    setPaymentSchedule(initial?.paymentSchedule ?? 'TERM');
    setNotes(initial?.notes ?? '');
    setIsActive(initial?.isActive ?? true);
    setRows(initial?.items?.length ? initial.items.map(newRow) : [newRow()]);
    setError(null);
  }, [open, initial, defaultAcademicYear]);

  useEffect(() => {
    if (!open || !academicYear) return;
    let cancelled = false;
    setLoadingClasses(true);
    loadClasses(academicYear)
      .then((list) => !cancelled && setClasses(list))
      .catch(() => !cancelled && setClasses([]))
      .finally(() => !cancelled && setLoadingClasses(false));
    return () => {
      cancelled = true;
    };
  }, [open, academicYear, loadClasses]);

  const yearOptions = useMemo(
    () => (initial && !academicYears.includes(initial.academicYear) ? [initial.academicYear, ...academicYears] : academicYears),
    [initial, academicYears],
  );

  const totals = useMemo(() => {
    let total = 0;
    let required = 0;
    for (const r of rows) {
      const n = AMOUNT.test(r.amount) ? Number(r.amount) : 0;
      total += n;
      if (!r.isOptional) required += n;
    }
    return { total, required };
  }, [rows]);

  const updateRow = (key: number, patch: Partial<ItemRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const changeYear = (year: string) => {
    setAcademicYear(year);
    if (year !== academicYear) setClassIds([]); // classes belong to one academic year
  };

  const toggleClass = (id: string, checked: boolean) =>
    setClassIds((ids) => (checked ? [...new Set([...ids, id])] : ids.filter((x) => x !== id)));

  const validate = (): string | null => {
    if (!name.trim()) return 'Enter a name for the fee structure';
    if (classIds.length === 0) return 'Choose at least one class';
    if (rows.length === 0) return 'Add at least one fee';
    for (const [i, r] of rows.entries()) {
      if (!r.name.trim()) return `Fee ${i + 1}: enter a name`;
      if (!AMOUNT.test(r.amount) || Number(r.amount) <= 0) return `Fee ${i + 1}: enter an amount in AED above 0, with at most 2 decimals`;
    }
    return null;
  };

  const save = async () => {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        academicYear,
        classIds,
        paymentSchedule,
        notes: notes.trim() || null,
        isActive,
        items: rows.map((r) => ({
          category: r.category,
          name: r.name.trim(),
          amount: Number(r.amount),
          isOptional: r.isOptional,
          dueDate: r.dueDate || null,
          description: r.description.trim() || null,
        })),
      });
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the fee structure');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initial ? 'Edit fee structure' : 'New fee structure'}</DialogTitle>
          <DialogDescription>Fees for the chosen classes in one academic year. Amounts are in AED.</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2 md:col-span-1">
              <Label htmlFor="fee-name">Name *</Label>
              <Input id="fee-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. KG fees 2026-27" />
            </div>
            <div className="space-y-2">
              <Label>Academic year *</Label>
              <Select value={academicYear} onValueChange={changeYear}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {yearOptions.map((y) => (
                    <SelectItem key={y} value={y}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Payment schedule</Label>
              <Select value={paymentSchedule} onValueChange={(v) => setPaymentSchedule(v as FeeSchedule)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FEE_SCHEDULES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Classes *</Label>
            {loadingClasses ? (
              <p className="text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading classes…
              </p>
            ) : classes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No classes are set up for {academicYear} yet. Create the classes first.</p>
            ) : (
              <div className="flex flex-wrap gap-4">
                {classes.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox checked={classIds.includes(c.id)} onCheckedChange={(v) => toggleClass(c.id, v === true)} />
                    {c.name}
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Fees *</Label>
              <Button type="button" variant="outline" size="sm" onClick={() => setRows((rs) => [...rs, newRow({ category: 'OTHER', name: '', amount: 0, isOptional: false })])}>
                <Plus className="w-4 h-4 mr-1" /> Add fee
              </Button>
            </div>
            {rows.map((r, i) => (
              <div key={r.key} className="grid grid-cols-12 gap-2 items-start rounded-lg border p-3">
                <div className="col-span-12 md:col-span-2 space-y-1">
                  <Label className="text-xs">Category</Label>
                  <Select value={r.category} onValueChange={(v) => updateRow(r.key, { category: v as FeeCategory })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FEE_CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-12 md:col-span-3 space-y-1">
                  <Label className="text-xs">Fee name</Label>
                  <Input value={r.name} onChange={(e) => updateRow(r.key, { name: e.target.value })} placeholder={`Fee ${i + 1}`} />
                </div>
                <div className="col-span-6 md:col-span-2 space-y-1">
                  <Label className="text-xs">Amount (AED)</Label>
                  <Input value={r.amount} inputMode="decimal" onChange={(e) => updateRow(r.key, { amount: e.target.value.trim() })} placeholder="0.00" />
                </div>
                <div className="col-span-6 md:col-span-2 space-y-1">
                  <Label className="text-xs">Due date</Label>
                  <Input type="date" value={r.dueDate} onChange={(e) => updateRow(r.key, { dueDate: e.target.value })} />
                </div>
                <div className="col-span-8 md:col-span-2 space-y-1">
                  <Label className="text-xs">Optional</Label>
                  <div className="flex h-10 items-center gap-2">
                    <Switch checked={r.isOptional} onCheckedChange={(v) => updateRow(r.key, { isOptional: v })} />
                    <span className="text-xs text-muted-foreground">{r.isOptional ? 'Optional' : 'Required'}</span>
                  </div>
                </div>
                <div className="col-span-4 md:col-span-1 flex justify-end pt-6">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={rows.length === 1}
                    onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                    aria-label="Remove fee"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
                <div className="col-span-12 space-y-1">
                  <Input value={r.description} onChange={(e) => updateRow(r.key, { description: e.target.value })} placeholder="Description (optional)" />
                </div>
              </div>
            ))}
            <div className="flex justify-end gap-6 text-sm">
              <span className="text-muted-foreground">Required: <strong className="text-foreground">{formatAed(totals.required)}</strong></span>
              <span className="text-muted-foreground">Total incl. optional: <strong className="text-foreground">{formatAed(totals.total)}</strong></span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="fee-notes">Notes</Label>
              <Textarea id="fee-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Sibling discount of 10% applies" />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <div className="flex items-center gap-2 h-10">
                <Switch checked={isActive} onCheckedChange={setIsActive} />
                <span className="text-sm">{isActive ? 'Active' : 'Inactive'}</span>
              </div>
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {initial ? 'Save changes' : 'Create fee structure'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
