import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarClock, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { api } from '@/api/api';
import { timetablesAPI, type MyTimetable, type SectionTimetable, type TimetableSummary } from '@/api/timetables';
import { useAuthStore } from '@/store/authStore';
import { useAcademicYear } from '@/store/academicYearStore';
import { PERMISSIONS } from '@/utils/permissions';
import { TimetableGrid } from '@/components/timetable/TimetableGrid';
import { TimetableEditor, type EditorSubject, type EditorTeacher } from '@/components/timetable/TimetableEditor';

// Section timetables. School admins build and change them; other staff browse any section;
// students and parents see only their own (their children's) timetable, read-only.

const lastUpdated = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function Loading({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 text-muted-foreground py-10 justify-center">
      <Loader2 className="w-4 h-4 animate-spin" /> {label}
    </div>
  );
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="py-10 text-center space-y-3">
      <p className="text-destructive">{message}</p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export default function TimetablePage() {
  const { user } = useAuthStore();
  const permissions: string[] = (user as { permissions?: string[] } | null)?.permissions ?? [];
  const canManage = permissions.includes(PERMISSIONS.CLASS.MANAGE_TIMETABLE);
  const isStaff = canManage || permissions.includes(PERMISSIONS.CLASS.VIEW) || permissions.includes(PERMISSIONS.SECTION.VIEW);

  return <DashboardLayout>{isStaff ? <SchoolTimetables canManage={canManage} /> : <MyTimetables />}</DashboardLayout>;
}

/* ---------------- Students and parents: read-only ---------------- */

function MyTimetables() {
  const [items, setItems] = useState<MyTimetable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await timetablesAPI.mine());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your timetable');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const one = (item: MyTimetable) => (
    <Card key={item.student.id}>
      <CardHeader>
        <CardTitle className="text-base">
          {item.class && item.section ? `${item.class.name} – Section ${item.section.name}` : item.student.name}
        </CardTitle>
        <CardDescription>
          {items.length > 1 || !item.class ? `${item.student.name}` : null}
          {item.timetable && ` · Updated ${lastUpdated(item.timetable.updatedAt)}`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!item.section ? (
          <p className="py-8 text-center text-muted-foreground">{item.student.name} is not placed in a class yet.</p>
        ) : !item.timetable ? (
          <p className="py-8 text-center text-muted-foreground">The school has not published this class's timetable yet.</p>
        ) : (
          <TimetableGrid timetable={item.timetable} />
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <PageTitle subtitle="The weekly class schedule." />
      {loading ? (
        <Loading label="Loading timetable…" />
      ) : error ? (
        <LoadError message={error} onRetry={() => void load()} />
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">No student is linked to your account.</CardContent>
        </Card>
      ) : items.length === 1 ? (
        one(items[0])
      ) : (
        <Tabs defaultValue={items[0].student.id}>
          <TabsList>
            {items.map((i) => (
              <TabsTrigger key={i.student.id} value={i.student.id}>
                {i.student.name}
              </TabsTrigger>
            ))}
          </TabsList>
          {items.map((i) => (
            <TabsContent key={i.student.id} value={i.student.id}>
              {one(i)}
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}

function PageTitle({ subtitle, action }: { subtitle: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <CalendarClock className="w-6 h-6" /> Timetable
        </h1>
        <p className="text-muted-foreground">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

/* ---------------- Staff: any section; admins can edit ---------------- */

interface ClassOption {
  id: string;
  name: string;
  sections: { id: string; name: string }[];
  subjects: EditorSubject[];
}

function SchoolTimetables({ canManage }: { canManage: boolean }) {
  const { school } = useAuthStore();
  const academicYear = useAcademicYear();
  const [params, setParams] = useSearchParams();
  const sectionId = params.get('section');

  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [summaries, setSummaries] = useState<TimetableSummary[]>([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [classesError, setClassesError] = useState<string | null>(null);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);

  const [current, setCurrent] = useState<SectionTimetable | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [teachers, setTeachers] = useState<EditorTeacher[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadClasses = useCallback(async () => {
    if (!school?.id) return;
    setClassesLoading(true);
    setClassesError(null);
    try {
      const [response, list] = await Promise.all([api.getClassesAndSections(school.id, academicYear), timetablesAPI.list(academicYear)]);
      if (!response.success) throw new Error(response.message || 'Could not load classes');
      setClasses(((response.data as { classes?: ClassOption[] })?.classes ?? []).map((c) => ({ ...c, subjects: c.subjects ?? [] })));
      setSummaries(list);
    } catch (e) {
      setClassesError(e instanceof Error ? e.message : 'Could not load classes');
    } finally {
      setClassesLoading(false);
    }
  }, [school?.id, academicYear]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  // Keep the class picker on the section in the URL.
  useEffect(() => {
    if (!sectionId) return;
    const owner = classes.find((c) => c.sections.some((s) => s.id === sectionId));
    if (owner) setSelectedClassId(owner.id);
  }, [classes, sectionId]);

  const loadSection = useCallback(async () => {
    if (!sectionId) {
      setCurrent(null);
      return;
    }
    setLoading(true);
    setError(null);
    setEditing(false);
    try {
      setCurrent(await timetablesAPI.getSection(sectionId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the timetable');
    } finally {
      setLoading(false);
    }
  }, [sectionId]);

  useEffect(() => {
    void loadSection();
  }, [loadSection]);

  const startEditing = async () => {
    if (!teachers) {
      const response = await api.getTeachersBySchool();
      const list = response.success ? response.data?.teachers ?? [] : [];
      if (!response.success) toast.error('Could not load teachers; you can still set subjects');
      setTeachers(
        list.map((t) => ({ id: t.id, name: [t.firstName, t.lastName].filter(Boolean).join(' ') || t.employeeId, subjectIds: t.subjectIds ?? [] })),
      );
    }
    setEditing(true);
  };

  const hasTimetable = useMemo(() => new Set(summaries.filter((s) => s.entryCount > 0).map((s) => s.sectionId)), [summaries]);
  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? null;
  const classSubjects = classes.find((c) => c.id === current?.class.id)?.subjects ?? [];
  const sectionTitle = current ? `${current.class.name} – Section ${current.section.name}` : '';

  const pickSection = (id: string) => setParams(id ? { section: id } : {}, { replace: false });

  const remove = async () => {
    if (!sectionId) return;
    try {
      await timetablesAPI.remove(sectionId);
      toast.success('Timetable deleted');
      setConfirmDelete(false);
      await Promise.all([loadSection(), loadClasses()]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete the timetable');
    }
  };

  if (editing && current) {
    return (
      <TimetableEditor
        title={`${current.timetable ? 'Edit' : 'New'} timetable · ${sectionTitle}`}
        initial={current.timetable}
        subjects={classSubjects}
        teachers={teachers ?? []}
        onCancel={() => setEditing(false)}
        onSave={async (input, allowClashes) => {
          const saved = await timetablesAPI.save(current.section.id, input, allowClashes);
          toast.success('Timetable saved');
          setCurrent(saved);
          setEditing(false);
          void timetablesAPI.list(academicYear).then(setSummaries).catch(() => undefined);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageTitle
        subtitle={`Class timetables for ${academicYear}. Change the year in the top bar.${canManage ? ' Choose a section to build or change its timetable.' : ''}`}
      />

      <Card>
        <CardContent className="pt-6">
          {classesLoading ? (
            <Loading label="Loading classes…" />
          ) : classesError ? (
            <LoadError message={classesError} onRetry={() => void loadClasses()} />
          ) : classes.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">No classes for {academicYear} yet. Create them on the Classes page.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 items-center">
                <Select
                  value={selectedClassId ?? undefined}
                  onValueChange={(id) => {
                    setSelectedClassId(id);
                    const first = classes.find((c) => c.id === id)?.sections[0];
                    pickSection(first?.id ?? '');
                  }}
                >
                  <SelectTrigger className="w-56">
                    <SelectValue placeholder="Choose a class" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedClass && (
                  <div className="flex flex-wrap gap-2">
                    {selectedClass.sections.length === 0 && <span className="text-sm text-muted-foreground">This class has no sections.</span>}
                    {selectedClass.sections.map((s) => (
                      <Button key={s.id} size="sm" variant={s.id === sectionId ? 'default' : 'outline'} onClick={() => pickSection(s.id)}>
                        Section {s.name}
                        {!hasTimetable.has(s.id) && (
                          <Badge variant="secondary" className="ml-2 text-[10px] px-1.5 py-0">
                            none
                          </Badge>
                        )}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {sectionId && (
        <Card>
          {loading ? (
            <Loading label="Loading timetable…" />
          ) : error ? (
            <LoadError message={error} onRetry={() => void loadSection()} />
          ) : current ? (
            <>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 space-y-0">
                <div>
                  <CardTitle>{sectionTitle}</CardTitle>
                  <CardDescription>
                    {current.timetable ? `Updated ${lastUpdated(current.timetable.updatedAt)}` : 'No timetable yet'}
                  </CardDescription>
                </div>
                {current.canEdit && (
                  <div className="flex gap-2">
                    {current.timetable && (
                      <Button variant="outline" onClick={() => setConfirmDelete(true)}>
                        <Trash2 className="w-4 h-4 mr-2" /> Delete
                      </Button>
                    )}
                    <Button onClick={() => void startEditing()}>
                      {current.timetable ? <Pencil className="w-4 h-4 mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                      {current.timetable ? 'Edit timetable' : 'Create timetable'}
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent>
                {current.timetable ? (
                  <TimetableGrid timetable={current.timetable} />
                ) : (
                  <p className="py-8 text-center text-muted-foreground">
                    This section has no timetable yet.{current.canEdit ? ' Use “Create timetable” to build one.' : ''}
                  </p>
                )}
              </CardContent>
            </>
          ) : null}
        </Card>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this timetable?</AlertDialogTitle>
            <AlertDialogDescription>
              {sectionTitle}'s timetable will be removed for staff, students and parents. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void remove()} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
