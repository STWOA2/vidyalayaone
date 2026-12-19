import { useCallback, useEffect, useState } from 'react';
import { Plus, Loader2, Banknote } from 'lucide-react';
import toast from 'react-hot-toast';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/api/api';
import { feeStructuresAPI } from '@/api/feeStructures';
import { useAuthStore } from '@/store/authStore';
import { useAcademicYear } from '@/store/academicYearStore';
import { getSelectableAcademicYears } from '@/utils/academicYear';
import { PERMISSIONS } from '@/utils/permissions';
import { FeeStructureEditor, type FeeStructure, type FeeStructureInput } from '@/components/fees/FeeStructureEditor';
import { FeeStructureList } from '@/components/fees/FeeStructureList';

// Fee structures of the signed-in user's school, for the academic year picked in the top bar.
export default function FeeStructuresPage() {
  const { user, school } = useAuthStore();
  const academicYear = useAcademicYear();
  const permissions: string[] = (user as { permissions?: string[] } | null)?.permissions ?? [];
  const canCreate = permissions.includes(PERMISSIONS.FEE.CREATE);
  const canEdit = permissions.includes(PERMISSIONS.FEE.UPDATE);
  const canDelete = permissions.includes(PERMISSIONS.FEE.DELETE);

  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<FeeStructure | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setStructures(await feeStructuresAPI.list(academicYear));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load fee structures');
    } finally {
      setLoading(false);
    }
  }, [academicYear]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const loadClasses = useCallback(
    async (year: string) => {
      if (!school?.id) return [];
      const response = await api.getClassesAndSections(school.id, year);
      const classes = (response.success && (response.data as { classes?: { id: string; name: string }[] })?.classes) || [];
      return classes.map((c) => ({ id: c.id, name: c.name }));
    },
    [school?.id],
  );

  const save = async (input: FeeStructureInput) => {
    if (editing) {
      await feeStructuresAPI.update(editing.id, input);
      toast.success('Fee structure saved');
    } else {
      await feeStructuresAPI.create(input);
      toast.success('Fee structure created');
    }
    await refresh();
  };

  const remove = async (structure: FeeStructure) => {
    try {
      await feeStructuresAPI.remove(structure.id);
      toast.success('Fee structure deleted');
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete the fee structure');
      throw e;
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Banknote className="w-6 h-6" /> Fee Structures
            </h1>
            <p className="text-muted-foreground">
              What {school?.name ?? 'the school'} charges in {academicYear}. Change the year in the top bar.
            </p>
          </div>
          {canCreate && (
            <Button
              onClick={() => {
                setEditing(null);
                setEditorOpen(true);
              }}
            >
              <Plus className="w-4 h-4 mr-2" /> New fee structure
            </Button>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{academicYear}</CardTitle>
            <CardDescription>Amounts in AED. Required totals leave out optional fees such as transport.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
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
              <p className="py-8 text-center text-muted-foreground">
                No fee structures for {academicYear} yet.{canCreate ? ' Create one with “New fee structure”.' : ''}
              </p>
            ) : (
              <FeeStructureList
                structures={structures}
                canEdit={canEdit}
                canDelete={canDelete}
                onEdit={(s) => {
                  setEditing(s);
                  setEditorOpen(true);
                }}
                onDelete={remove}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <FeeStructureEditor
        open={editorOpen}
        onOpenChange={setEditorOpen}
        initial={editing}
        academicYears={getSelectableAcademicYears()}
        defaultAcademicYear={academicYear}
        loadClasses={loadClasses}
        onSave={save}
      />
    </DashboardLayout>
  );
}
