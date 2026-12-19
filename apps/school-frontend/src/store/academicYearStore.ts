import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getCurrentAcademicYear, getSelectableAcademicYears } from '@/utils/academicYear';

// The academic year the portal is working in, picked in the top bar: the current year or the next one.
// Remembered in the browser; a remembered year that is no longer selectable falls back to the current year.
interface AcademicYearState {
  selectedYear: string;
  setSelectedYear: (year: string) => void;
}

const validYear = (year: string | undefined) =>
  year && getSelectableAcademicYears().includes(year) ? year : getCurrentAcademicYear();

export const useAcademicYearStore = create<AcademicYearState>()(
  persist(
    (set) => ({
      selectedYear: getCurrentAcademicYear(),
      setSelectedYear: (year) => set({ selectedYear: validYear(year) }),
    }),
    {
      name: 'noviq-academic-year',
      merge: (persisted, current) => ({
        ...current,
        selectedYear: validYear((persisted as Partial<AcademicYearState> | undefined)?.selectedYear),
      }),
    },
  ),
);

/** The selected academic year, for components. */
export const useAcademicYear = () => useAcademicYearStore((s) => s.selectedYear);

/** The selected academic year, outside React (API helpers). */
export const getSelectedAcademicYear = () => validYear(useAcademicYearStore.getState().selectedYear);
