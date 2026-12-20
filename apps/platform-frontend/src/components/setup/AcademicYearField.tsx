import type { Control, FieldValues, Path } from 'react-hook-form';
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getCurrentAcademicYear, getSelectableAcademicYears } from '@/lib/academicYear';

// Academic year picker for the setup forms: only the current and the next academic year can be set up.
export function AcademicYearField<T extends FieldValues>({ control }: { control: Control<T> }) {
  const current = getCurrentAcademicYear();
  return (
    <FormField
      control={control}
      name={'academicYear' as Path<T>}
      render={({ field }) => (
        <FormItem className="max-w-xs">
          <FormLabel className="text-base font-semibold">Academic Year</FormLabel>
          <Select onValueChange={field.onChange} value={field.value}>
            <FormControl>
              <SelectTrigger className="h-12 text-base">
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {getSelectableAcademicYears().map((year) => (
                <SelectItem key={year} value={year}>
                  {year} {year === current ? '(current)' : '(next)'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormDescription>Only the current and the next academic year can be set up</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
