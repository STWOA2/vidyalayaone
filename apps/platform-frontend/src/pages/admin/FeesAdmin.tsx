import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Banknote, Loader2, Plus, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/hooks/use-toast';
import { useAuthStore } from '@/store/authStore';
import { schoolAPI, feeAPI, canManageAllSchoolFees, type FeeSchoolOption } from '@/lib/api';
import { getCurrentAcademicYear, getSelectableAcademicYears } from '@/lib/academicYear';
import { FeeStructureEditor, type FeeStructure, type FeeStructureInput } from '@/components/fees/FeeStructureEditor';
import { FeeStructureList } from '@/components/fees/FeeStructureList';

// Platform admin: view and edit any school's fee structures for the current or next academic year.
export default function FeesAdmin() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const allowed = canManageAllSchoolFees(user);
  const current = getCurrentAcademicYear();

  const [schools, setSchools] = useState<FeeSchoolOption[]>([]);
  const [schoolId, setSchoolId] = useState<string>('');
  const [academicYear, setAcademicYear] = useState(current);
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<FeeStructure | null>(null);

  useEffect(() => {
    if (!allowed) return;
    feeAPI
      .listSchools()
      .then((list) => {
        setSchools(list);
        setSchoolId((id) => id || list[0]?.id || '');
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Could not load schools'));
  }, [allowed]);

  const refresh = useCallback(async () => {
    if (!schoolId) return;
    setLoading(true);
    setLoadError(null);
    try {
      setStructures(await feeAPI.list(schoolId, academicYear));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load fee structures');
    } finally {
      setLoading(false);
    }
  }, [schoolId, academicYear]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const loadClasses = useCallback(
    async (year: string) => {
      if (!schoolId) return [];
      const response = await schoolAPI.getClassesSections(schoolId, year);
      return (response.data?.classes ?? []).map((c: { id: string; name: string }) => ({ id: c.id, name: c.name }));
    },
    [schoolId],
  );

  const save = async (input: FeeStructureInput) => {
    if (editing) await feeAPI.update(schoolId, editing.id, input);
    else await feeAPI.create(schoolId, input);
    toast({ title: editing ? 'Fee structure saved' : 'Fee structure created' });
    await refresh();
  };

  const remove = async (structure: FeeStructure) => {
    try {
      await feeAPI.remove(schoolId, structure.id);
      toast({ title: 'Fee structure deleted' });
      await refresh();
    } catch (e) {
      toast({ variant: 'destructive', title: 'Delete failed', description: e instanceof Error ? e.message : undefined });
      throw e;
    }
  };

  if (!allowed) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-xl text-center space-y-4">
        <ShieldAlert className="w-12 h-12 mx-auto text-muted-foreground" />
        <h1 className="text-2xl font-bold">Access restricted</h1>
        <p className="text-muted-foreground">
          Only platform administrators can manage the fee structures of every school. School admins can edit their own
          school's fees under Fees in the school portal.
        </p>
        <Button variant="outline" onClick={() => navigate('/dashboard')}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Back to dashboard
        </Button>
      </div>
    );
  }

  const schoolName = schools.find((s) => s.id === schoolId)?.name;

  return (
    <div className="container mx-auto px-4 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Banknote className="w-7 h-7" /> School Fee Structures
          </h1>
          <p className="text-muted-foreground">Edit what each school charges. Amounts are in AED.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="space-y-1 min-w-[220px]">
            <Label>School</Label>
            <Select value={schoolId} onValueChange={setSchoolId}>
              <SelectTrigger>
                <SelectValue placeholder={schools.length ? 'Choose a school' : 'No schools yet'} />
              </SelectTrigger>
              <SelectContent>
                {schools.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                    {!s.isActive && ' (inactive)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Academic year</Label>
            <Select value={academicYear} onValueChange={setAcademicYear}>
              <SelectTrigger className="w-[170px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {getSelectableAcademicYears().map((y) => (
                  <SelectItem key={y} value={y}>
                    {y} {y === current ? '(current)' : '(next)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            disabled={!schoolId}
            onClick={() => {
              setEditing(null);
              setEditorOpen(true);
            }}
          >
            <Plus className="w-4 h-4 mr-2" /> New fee structure
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {schoolName ?? 'School'} · {academicYear}
          </CardTitle>
          <CardDescription>Required totals leave out optional fees such as transport.</CardDescription>
        </CardHeader>
        <CardContent>
          {!schoolId ? (
            <p className="py-8 text-center text-muted-foreground">Choose a school.</p>
          ) : loading ? (
            <div className="flex items-center gap-2 text-muted-foreground py-8 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading fee structures…
            </div>
          ) : loadError ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-destructive">{loadError}</p>
              <Button variant="outline" onClick={() => void refresh()}>
                Try again
              </Button>
            </div>
          ) : structures.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">No fee structures for {academicYear} yet.</p>
          ) : (
            <FeeStructureList
              structures={structures}
              canEdit
              canDelete
              onEdit={(s) => {
                setEditing(s);
                setEditorOpen(true);
              }}
              onDelete={remove}
            />
          )}
        </CardContent>
      </Card>

      <FeeStructureEditor
        open={editorOpen}
        onOpenChange={setEditorOpen}
        initial={editing}
        academicYears={getSelectableAcademicYears()}
        defaultAcademicYear={academicYear}
        loadClasses={loadClasses}
        onSave={save}
      />
    </div>
  );
}
