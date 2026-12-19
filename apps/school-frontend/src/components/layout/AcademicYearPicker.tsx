import { CalendarRange } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAcademicYearStore } from '@/store/academicYearStore';
import { getCurrentAcademicYear, getSelectableAcademicYears } from '@/utils/academicYear';

// Top-bar picker for the academic year the whole portal works in (current or next year).
export function AcademicYearPicker() {
  const selectedYear = useAcademicYearStore((s) => s.selectedYear);
  const setSelectedYear = useAcademicYearStore((s) => s.setSelectedYear);
  const current = getCurrentAcademicYear();

  return (
    <Select value={selectedYear} onValueChange={setSelectedYear}>
      <SelectTrigger className="h-9 w-[150px] rounded-xl" aria-label="Academic year">
        <CalendarRange className="w-4 h-4 mr-1 shrink-0" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {getSelectableAcademicYears().map((year) => (
          <SelectItem key={year} value={year}>
            {year} {year === current ? '(current)' : '(next)'}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
