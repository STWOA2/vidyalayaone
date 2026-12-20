// Table of fee structures with edit/delete actions (amounts in AED).
// The same component is used by the platform frontend (apps/platform-frontend/src/components/fees): keep them in step.
import { useState } from 'react';
import { Pencil, Trash2, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
import { FEE_CATEGORIES, FEE_SCHEDULES, formatAed, type FeeStructure } from './FeeStructureEditor';

const scheduleLabel = (v: string) => FEE_SCHEDULES.find((s) => s.value === v)?.label ?? v;
const categoryLabel = (v: string) => FEE_CATEGORIES.find((c) => c.value === v)?.label ?? v;

interface Props {
  structures: FeeStructure[];
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (structure: FeeStructure) => void;
  /** Reject with an Error to keep the dialog open. */
  onDelete: (structure: FeeStructure) => Promise<void>;
}

export function FeeStructureList({ structures, canEdit, canDelete, onEdit, onDelete }: Props) {
  const [toDelete, setToDelete] = useState<FeeStructure | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await onDelete(toDelete);
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Classes</TableHead>
            <TableHead>Fees</TableHead>
            <TableHead>Schedule</TableHead>
            <TableHead className="text-right">Required</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead>Status</TableHead>
            {(canEdit || canDelete) && <TableHead className="text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {structures.map((s) => (
            <TableRow key={s.id}>
              <TableCell>
                <div className="font-medium">{s.name}</div>
                <div className="text-xs text-muted-foreground">{s.academicYear}</div>
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {s.classes.map((c) => (
                    <Badge key={c.id} variant="secondary">
                      {c.name}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell className="text-sm">
                {s.items.map((i, idx) => (
                  <div key={i.id ?? idx} className="whitespace-nowrap">
                    {i.name} <span className="text-muted-foreground">({categoryLabel(i.category)}{i.isOptional ? ', optional' : ''})</span>: {formatAed(i.amount)}
                  </div>
                ))}
              </TableCell>
              <TableCell>{scheduleLabel(s.paymentSchedule)}</TableCell>
              <TableCell className="text-right whitespace-nowrap">{formatAed(s.requiredTotal)}</TableCell>
              <TableCell className="text-right whitespace-nowrap">{formatAed(s.total)}</TableCell>
              <TableCell>
                <Badge variant={s.isActive ? 'default' : 'outline'}>{s.isActive ? 'Active' : 'Inactive'}</Badge>
              </TableCell>
              {(canEdit || canDelete) && (
                <TableCell className="text-right whitespace-nowrap">
                  {canEdit && (
                    <Button variant="ghost" size="icon" onClick={() => onEdit(s)} aria-label={`Edit ${s.name}`}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                  )}
                  {canDelete && (
                    <Button variant="ghost" size="icon" onClick={() => setToDelete(s)} aria-label={`Delete ${s.name}`}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  )}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && !deleting && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{toDelete?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the fee structure and all its fees for {toDelete?.academicYear}. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
              disabled={deleting}
            >
              {deleting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
