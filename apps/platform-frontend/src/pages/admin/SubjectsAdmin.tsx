import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { schoolAPI, canManageGlobalSubjects, GlobalSubject } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/hooks/use-toast';
import { ArrowLeft, BookOpen, Loader2, Pencil, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';

// Mirrors the server's validation (school-service validationSchemas.ts)
const subjectSchema = z.object({
  name: z.string().trim().min(1, 'Subject name is required').max(100, 'Subject name must be at most 100 characters'),
  code: z
    .string()
    .trim()
    .min(1, 'Subject code is required')
    .max(10, 'Subject code must be at most 10 characters')
    .regex(/^[A-Z0-9_-]+$/, 'Use uppercase letters, numbers, hyphens and underscores only'),
  description: z.string().trim().max(500, 'Description must be at most 500 characters').optional(),
});

type SubjectForm = z.infer<typeof subjectSchema>;

const emptyForm: SubjectForm = { name: '', code: '', description: '' };

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong');

const SubjectsAdmin = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const [subjects, setSubjects] = useState<GlobalSubject[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [editing, setEditing] = useState<GlobalSubject | null>(null); // null + dialogOpen = creating
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [deleting, setDeleting] = useState<GlobalSubject | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // The role (with permissions) arrives from /auth/me shortly after login.
  const roleLoaded = !!user?.role;
  const allowed = canManageGlobalSubjects(user);

  const form = useForm<SubjectForm>({
    resolver: zodResolver(subjectSchema),
    defaultValues: emptyForm,
  });

  const loadSubjects = useCallback(async () => {
    setIsLoading(true);
    try {
      setSubjects(await schoolAPI.listGlobalSubjects());
    } catch (error) {
      toast({ variant: 'destructive', title: 'Could not load subjects', description: errorMessage(error) });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (allowed) loadSubjects();
  }, [allowed, loadSubjects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return subjects;
    return subjects.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (s.description ?? '').toLowerCase().includes(q),
    );
  }, [subjects, search]);

  const openCreate = () => {
    setEditing(null);
    form.reset(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (subject: GlobalSubject) => {
    setEditing(subject);
    form.reset({ name: subject.name, code: subject.code, description: subject.description ?? '' });
    setDialogOpen(true);
  };

  const handleSave = async (values: SubjectForm) => {
    // Names and codes are unique across the whole list. The create endpoint upserts by name,
    // so a duplicate name would silently overwrite another subject: block it here.
    const others = subjects.filter((s) => s.id !== editing?.id);
    if (others.some((s) => s.name.toLowerCase() === values.name.toLowerCase())) {
      form.setError('name', { message: 'Another subject already has this name' });
      return;
    }
    if (others.some((s) => s.code === values.code)) {
      form.setError('code', { message: 'Another subject already uses this code' });
      return;
    }

    setIsSaving(true);
    try {
      if (editing) {
        await schoolAPI.updateGlobalSubject(editing.id, {
          name: values.name,
          code: values.code,
          description: values.description ? values.description : null,
        });
        toast({ title: 'Subject updated', description: `${values.name} (${values.code}) was saved.` });
      } else {
        await schoolAPI.createGlobalSubject({
          name: values.name,
          code: values.code,
          description: values.description || null,
        });
        toast({ title: 'Subject created', description: `${values.name} (${values.code}) was added.` });
      }
      setDialogOpen(false);
      await loadSubjects();
    } catch (error) {
      toast({ variant: 'destructive', title: editing ? 'Update failed' : 'Create failed', description: errorMessage(error) });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      await schoolAPI.deleteGlobalSubject(deleting.id);
      toast({ title: 'Subject deleted', description: `${deleting.name} was removed.` });
      setDeleting(null);
      await loadSubjects();
    } catch (error) {
      toast({ variant: 'destructive', title: 'Delete failed', description: errorMessage(error) });
    } finally {
      setIsDeleting(false);
    }
  };

  const pageShell = (content: React.ReactNode) => (
    <div className="min-h-screen overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-background via-background to-muted/20" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]" />
      <div className="relative container mx-auto px-6 lg:px-8 py-12">
        <div className="max-w-5xl mx-auto">
          <Button
            variant="ghost"
            onClick={() => navigate('/dashboard')}
            className="text-muted-foreground hover:text-foreground hover:bg-muted/50 mb-8"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Dashboard
          </Button>
          {content}
        </div>
      </div>
    </div>
  );

  if (!roleLoaded) {
    return pageShell(
      <div className="flex justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>,
    );
  }

  if (!allowed) {
    return pageShell(
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="py-16 text-center space-y-4">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-destructive/10 rounded-2xl">
            <ShieldAlert className="h-8 w-8 text-destructive" />
          </div>
          <h2 className="text-2xl font-semibold">Access restricted</h2>
          <p className="text-muted-foreground max-w-md mx-auto">
            Only platform administrators can manage the subject list shared by all schools.
          </p>
        </CardContent>
      </Card>,
    );
  }

  return pageShell(
    <>
      {/* Header */}
      <div className="text-center space-y-6 mb-12">
        <div className="inline-flex items-center justify-center w-20 h-20 bg-primary/10 backdrop-blur-sm rounded-2xl">
          <BookOpen className="h-10 w-10 text-primary" />
        </div>
        <div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-4">Manage Subjects</h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            The subject list shared by every school. Schools pick from these when they set up their classes.
          </p>
        </div>
      </div>

      <Card className="bg-card/50 backdrop-blur-sm border-border/50 shadow-large">
        <CardHeader className="pb-6">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
            <div>
              <CardTitle className="text-2xl font-bold">Subjects</CardTitle>
              <CardDescription className="text-base">
                {isLoading ? 'Loading…' : `${subjects.length} subject${subjects.length === 1 ? '' : 's'}`}
              </CardDescription>
            </div>
            <div className="flex gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, code…"
                  className="pl-9 w-56"
                  aria-label="Search subjects"
                />
              </div>
              <Button onClick={openCreate}>
                <Plus className="mr-2 h-4 w-4" />
                Add Subject
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              {subjects.length === 0 ? 'No subjects yet. Add the first one.' : `No subjects match “${search}”.`}
            </div>
          ) : (
            <TooltipProvider>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Code</TableHead>
                    <TableHead className="hidden md:table-cell">Description</TableHead>
                    <TableHead className="text-right">Used by</TableHead>
                    <TableHead className="w-28 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((subject) => {
                    const inUse = (subject.classCount ?? 0) > 0;
                    return (
                      <TableRow key={subject.id}>
                        <TableCell className="font-medium">{subject.name}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="font-mono">{subject.code}</Badge>
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-muted-foreground max-w-xs truncate">
                          {subject.description || '—'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {subject.classCount ?? 0} {subject.classCount === 1 ? 'class' : 'classes'}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEdit(subject)}
                              aria-label={`Edit ${subject.name}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                {/* span keeps the tooltip working on a disabled button */}
                                <span>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={inUse}
                                    onClick={() => setDeleting(subject)}
                                    aria-label={`Delete ${subject.name}`}
                                    className="text-destructive hover:text-destructive"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                {inUse ? 'In use by classes; remove it from those classes first' : 'Delete subject'}
                              </TooltipContent>
                            </Tooltip>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TooltipProvider>
          )}
        </CardContent>
      </Card>

      {/* Create / edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={(open) => !isSaving && setDialogOpen(open)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Subject' : 'Add Subject'}</DialogTitle>
            <DialogDescription>
              {editing
                ? (editing.classCount ?? 0) > 0
                  ? `Changes apply to all ${editing.classCount} class(es) using this subject, across every school.`
                  : 'Changes apply to every school.'
                : 'The new subject becomes available to every school.'}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleSave)} className="space-y-5">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name *</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Arabic" autoFocus {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Code *</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. ARB"
                        className="font-mono"
                        maxLength={10}
                        {...field}
                        onChange={(e) => field.onChange(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                      />
                    </FormControl>
                    <FormDescription>Up to 10 characters: uppercase letters, numbers, - and _.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Optional" rows={3} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={isSaving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {editing ? 'Save Changes' : 'Create Subject'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && !isDeleting && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.name} ({deleting?.code}) will be removed from the list for every school. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault(); // keep the dialog open until the request finishes
                handleDelete();
              }}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>,
  );
};

export default SubjectsAdmin;
