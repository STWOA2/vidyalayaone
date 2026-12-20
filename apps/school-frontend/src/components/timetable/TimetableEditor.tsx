import { useMemo, useState } from 'react';
import { Coffee, Copy, Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import {
  DAY_LABELS,
  TIMETABLE_DAYS,
  TeacherClashError,
  type TeacherClash,
  type Timetable,
  type TimetableDay,
  type TimetableEntry,
  type TimetableInput,
  type TimetablePeriod,
} from '@/api/timetables';
import { TimetableGrid, cellKey } from './TimetableGrid';

// Builds or changes one section's weekly timetable: working days, the day's periods, and a subject,
// teacher and room for each lesson period.

export interface EditorSubject {
  id: string;
  name: string;
  code?: string;
}

export interface EditorTeacher {
  id: string;
  name: string;
  subjectIds: string[];
}

interface TimetableEditorProps {
  title: string;
  initial: Timetable | null;
  subjects: EditorSubject[];
  teachers: EditorTeacher[];
  /** Throws TeacherClashError when teachers would be in two sections at once. */
  onSave: (input: TimetableInput, allowTeacherClashes: boolean) => Promise<void>;
  onCancel: () => void;
}

const NONE = '__none';
const newId = () => `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** A starting point for a new timetable: Monday to Friday, seven 45-minute periods and a break. */
function defaultPeriods(): TimetablePeriod[] {
  const periods: TimetablePeriod[] = [];
  let start = 7 * 60 + 30;
  let n = 1;
  for (let i = 0; i < 8; i++) {
    const isBreak = i === 3;
    const length = isBreak ? 20 : 45;
    periods.push({ id: newId(), label: isBreak ? 'Break' : `Period ${n++}`, startTime: toTime(start), endTime: toTime(start + length), isBreak });
    start += length;
  }
  return periods;
}

type Cell = { subjectId: string | null; teacherId: string | null; room: string | null; note: string | null };

export function TimetableEditor({ title, initial, subjects, teachers, onSave, onCancel }: TimetableEditorProps) {
  const [workingDays, setWorkingDays] = useState<TimetableDay[]>(initial?.workingDays ?? ['MON', 'TUE', 'WED', 'THU', 'FRI']);
  const [periods, setPeriods] = useState<TimetablePeriod[]>(initial?.periods ?? defaultPeriods);
  const [cells, setCells] = useState<Map<string, Cell>>(
    () =>
      new Map(
        (initial?.entries ?? []).map((e) => [
          cellKey(e.day, e.periodId),
          { subjectId: e.subjectId ?? null, teacherId: e.teacherId ?? null, room: e.room ?? null, note: e.note ?? null },
        ]),
      ),
  );
  const [editingCell, setEditingCell] = useState<{ day: TimetableDay; periodId: string } | null>(null);
  const [draft, setDraft] = useState<Cell>({ subjectId: null, teacherId: null, room: null, note: null });
  const [copyFrom, setCopyFrom] = useState<TimetableDay>('MON');
  const [saving, setSaving] = useState(false);
  const [clashes, setClashes] = useState<TeacherClash[] | null>(null);
  const [clashDialogOpen, setClashDialogOpen] = useState(false);

  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const teacherById = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const periodById = useMemo(() => new Map(periods.map((p) => [p.id, p])), [periods]);

  const sortedPeriods = useMemo(() => [...periods].sort((a, b) => a.startTime.localeCompare(b.startTime)), [periods]);
  const orderedDays = TIMETABLE_DAYS.filter((d) => workingDays.includes(d));

  // What the grid shows: the cells, with names.
  const gridEntries: TimetableEntry[] = [...cells.entries()].map(([key, c]) => {
    const [day, periodId] = key.split(':') as [TimetableDay, string];
    const subject = c.subjectId ? subjectById.get(c.subjectId) : undefined;
    return {
      day,
      periodId,
      ...c,
      subjectName: c.subjectId ? subject?.name ?? 'Removed subject' : null,
      subjectCode: subject?.code ?? null,
      teacherName: c.teacherId ? teacherById.get(c.teacherId)?.name ?? 'Unknown teacher' : null,
    };
  });

  const flaggedCells = useMemo(() => new Set((clashes ?? []).map((c) => cellKey(c.day, c.periodId))), [clashes]);

  // Teachers of the chosen subject first.
  const teacherOptions = useMemo(() => {
    const subjectId = draft.subjectId;
    const list = [...teachers].sort((a, b) => a.name.localeCompare(b.name));
    if (!subjectId) return list.map((t) => ({ ...t, teachesSubject: false }));
    return list
      .map((t) => ({ ...t, teachesSubject: t.subjectIds.includes(subjectId) }))
      .sort((a, b) => Number(b.teachesSubject) - Number(a.teachesSubject));
  }, [teachers, draft.subjectId]);

  const toggleDay = (day: TimetableDay) =>
    setWorkingDays((days) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day]));

  const updatePeriod = (id: string, patch: Partial<TimetablePeriod>) =>
    setPeriods((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const addPeriod = (isBreak: boolean) =>
    setPeriods((ps) => {
      const last = [...ps].sort((a, b) => a.startTime.localeCompare(b.startTime)).at(-1);
      const start = last ? toMinutes(last.endTime) : 8 * 60;
      const lessons = ps.filter((p) => !p.isBreak).length;
      return [
        ...ps,
        {
          id: newId(),
          label: isBreak ? 'Break' : `Period ${lessons + 1}`,
          startTime: toTime(start),
          endTime: toTime(Math.min(start + (isBreak ? 20 : 45), 23 * 60 + 59)),
          isBreak,
        },
      ];
    });

  const removePeriod = (id: string) => {
    setPeriods((ps) => ps.filter((p) => p.id !== id));
    setCells((cs) => new Map([...cs].filter(([key]) => !key.endsWith(`:${id}`))));
  };

  const copyDayToAll = () => {
    setCells((cs) => {
      const next = new Map(cs);
      for (const day of orderedDays) {
        if (day === copyFrom) continue;
        for (const p of periods) {
          const source = cs.get(cellKey(copyFrom, p.id));
          if (source) next.set(cellKey(day, p.id), { ...source });
          else next.delete(cellKey(day, p.id));
        }
      }
      return next;
    });
    toast.success(`Copied ${DAY_LABELS[copyFrom]}'s lessons to the other days`);
  };

  const openCell = (day: TimetableDay, periodId: string) => {
    setDraft(cells.get(cellKey(day, periodId)) ?? { subjectId: null, teacherId: null, room: null, note: null });
    setEditingCell({ day, periodId });
  };

  const saveCell = () => {
    if (!editingCell) return;
    const key = cellKey(editingCell.day, editingCell.periodId);
    const clean: Cell = {
      subjectId: draft.subjectId,
      teacherId: draft.teacherId,
      room: draft.room?.trim() || null,
      note: draft.note?.trim() || null,
    };
    setCells((cs) => {
      const next = new Map(cs);
      if (clean.subjectId || clean.teacherId || clean.room || clean.note) next.set(key, clean);
      else next.delete(key);
      return next;
    });
    setClashes((cl) => cl?.filter((c) => cellKey(c.day, c.periodId) !== key) ?? null);
    setEditingCell(null);
  };

  const clearCell = () => {
    if (!editingCell) return;
    const key = cellKey(editingCell.day, editingCell.periodId);
    setCells((cs) => {
      const next = new Map(cs);
      next.delete(key);
      return next;
    });
    setEditingCell(null);
  };

  /** A problem with the periods the server would refuse, or null. */
  const periodProblem = (): string | null => {
    if (orderedDays.length === 0) return 'Choose at least one working day';
    if (periods.length === 0) return 'Add at least one period';
    for (const p of sortedPeriods) {
      if (!p.label.trim()) return 'Every period needs a name';
      if (!p.startTime || !p.endTime || p.startTime >= p.endTime) return `${p.label} must end after it starts`;
    }
    for (let i = 1; i < sortedPeriods.length; i++) {
      if (sortedPeriods[i].startTime < sortedPeriods[i - 1].endTime) return `${sortedPeriods[i - 1].label} and ${sortedPeriods[i].label} overlap`;
    }
    return null;
  };

  const save = async (allowTeacherClashes = false) => {
    const problem = periodProblem();
    if (problem) {
      toast.error(problem);
      return;
    }
    const breakIds = new Set(periods.filter((p) => p.isBreak).map((p) => p.id));
    const input: TimetableInput = {
      workingDays: orderedDays,
      periods: sortedPeriods.map((p) => ({ ...p, label: p.label.trim() })),
      entries: gridEntries
        .filter((e) => workingDays.includes(e.day) && periodById.has(e.periodId) && !breakIds.has(e.periodId))
        .map(({ day, periodId, subjectId, teacherId, room, note }) => ({ day, periodId, subjectId, teacherId, room, note })),
    };
    setSaving(true);
    try {
      await onSave(input, allowTeacherClashes);
      setClashes(null);
    } catch (e) {
      if (e instanceof TeacherClashError) {
        setClashes(e.clashes);
        setClashDialogOpen(true);
      }
      else toast.error(e instanceof Error ? e.message : 'Could not save the timetable');
    } finally {
      setSaving(false);
    }
  };

  const editingPeriod = editingCell ? periodById.get(editingCell.periodId) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancel} disabled={saving}>
            <X className="w-4 h-4 mr-2" /> Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />} Save timetable
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Working days</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {TIMETABLE_DAYS.map((day) => (
                <Button
                  key={day}
                  type="button"
                  size="sm"
                  variant={workingDays.includes(day) ? 'default' : 'outline'}
                  onClick={() => toggleDay(day)}
                  aria-pressed={workingDays.includes(day)}
                >
                  {DAY_LABELS[day].slice(0, 3)}
                </Button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Periods</CardTitle>
              <CardDescription>The same bell schedule applies to every working day.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {sortedPeriods.map((p) => (
                <div key={p.id} className={cn('rounded-md border p-2 space-y-2', p.isBreak && 'bg-muted/40')}>
                  <div className="flex items-center gap-2">
                    {p.isBreak && <Coffee className="w-4 h-4 text-muted-foreground shrink-0" />}
                    <Input
                      value={p.label}
                      onChange={(e) => updatePeriod(p.id, { label: e.target.value })}
                      className="h-8"
                      aria-label="Period name"
                      maxLength={50}
                    />
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => removePeriod(p.id)} aria-label={`Remove ${p.label}`}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input type="time" value={p.startTime} onChange={(e) => updatePeriod(p.id, { startTime: e.target.value })} className="h-8" aria-label="Start time" />
                    <span className="text-muted-foreground">–</span>
                    <Input type="time" value={p.endTime} onChange={(e) => updatePeriod(p.id, { endTime: e.target.value })} className="h-8" aria-label="End time" />
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground shrink-0">
                      <Switch checked={p.isBreak} onCheckedChange={(v) => updatePeriod(p.id, { isBreak: v })} /> Break
                    </label>
                  </div>
                </div>
              ))}
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => addPeriod(false)} disabled={periods.length >= 20}>
                  <Plus className="w-4 h-4 mr-1" /> Period
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => addPeriod(true)} disabled={periods.length >= 20}>
                  <Coffee className="w-4 h-4 mr-1" /> Break
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="min-w-0">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 space-y-0">
            <div>
              <CardTitle className="text-base">Lessons</CardTitle>
              <CardDescription>Click a period to set its subject, teacher and room.</CardDescription>
            </div>
            {orderedDays.length > 1 && (
              <div className="flex items-center gap-2">
                <Select value={copyFrom} onValueChange={(v) => setCopyFrom(v as TimetableDay)}>
                  <SelectTrigger className="h-8 w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {orderedDays.map((d) => (
                      <SelectItem key={d} value={d}>
                        {DAY_LABELS[d]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button type="button" variant="outline" size="sm" onClick={copyDayToAll}>
                  <Copy className="w-4 h-4 mr-1" /> Copy to all days
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent>
            {orderedDays.length === 0 || periods.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">Choose working days and add periods to start.</p>
            ) : (
              <TimetableGrid
                timetable={{ workingDays: orderedDays, periods: sortedPeriods, entries: gridEntries }}
                onCellClick={openCell}
                flaggedCells={flaggedCells}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* One lesson */}
      <Dialog open={!!editingCell} onOpenChange={(open) => !open && setEditingCell(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingCell && DAY_LABELS[editingCell.day]}, {editingPeriod?.label}
            </DialogTitle>
            <DialogDescription>
              {editingPeriod?.startTime}–{editingPeriod?.endTime}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Subject</Label>
              <Select value={draft.subjectId ?? NONE} onValueChange={(v) => setDraft((d) => ({ ...d, subjectId: v === NONE ? null : v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a subject" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No subject</SelectItem>
                  {subjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                      {s.code ? ` (${s.code})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {subjects.length === 0 && <p className="text-xs text-muted-foreground">This class has no subjects yet. Add them on the Classes page.</p>}
            </div>
            <div className="space-y-2">
              <Label>Teacher</Label>
              <Select value={draft.teacherId ?? NONE} onValueChange={(v) => setDraft((d) => ({ ...d, teacherId: v === NONE ? null : v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a teacher" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No teacher</SelectItem>
                  {teacherOptions.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                      {t.teachesSubject ? ' ✓' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {draft.subjectId && <p className="text-xs text-muted-foreground">✓ teaches this subject</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="tt-room">Room</Label>
                <Input id="tt-room" value={draft.room ?? ''} onChange={(e) => setDraft((d) => ({ ...d, room: e.target.value }))} maxLength={50} placeholder="e.g. 204" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tt-note">Note</Label>
                <Input id="tt-note" value={draft.note ?? ''} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} maxLength={200} placeholder="e.g. Library" />
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            <Button type="button" variant="ghost" onClick={clearCell}>
              Clear
            </Button>
            <Button type="button" onClick={saveCell}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Teacher clashes found on save */}
      <AlertDialog open={clashDialogOpen} onOpenChange={setClashDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Teachers already busy</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>These teachers are teaching another section at the same time (marked in red):</p>
                <ul className="list-disc pl-5 space-y-1 text-sm">
                  {(clashes ?? []).map((c, i) => (
                    <li key={i}>
                      <strong>{teacherById.get(c.teacherId)?.name ?? 'A teacher'}</strong> on {DAY_LABELS[c.day]}, {periodById.get(c.periodId)?.label}: also in {c.withSection},{' '}
                      {c.withPeriod}
                    </li>
                  ))}
                </ul>
                <p>Save anyway if the sections are taught together.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Fix them</AlertDialogCancel>
            <AlertDialogAction onClick={() => void save(true)}>Save anyway</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
