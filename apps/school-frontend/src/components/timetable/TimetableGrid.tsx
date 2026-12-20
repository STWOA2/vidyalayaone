import { Coffee } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DAY_LABELS, TIMETABLE_DAYS, type Timetable, type TimetableDay, type TimetableEntry } from '@/api/timetables';

// Read-only weekly timetable: periods down the side, working days across, today's column highlighted.

const todayCode = (): TimetableDay => TIMETABLE_DAYS[(new Date().getDay() + 6) % 7];

export const cellKey = (day: string, periodId: string) => `${day}:${periodId}`;

interface TimetableGridProps {
  timetable: Pick<Timetable, 'workingDays' | 'periods' | 'entries'>;
  /** Editing: makes lesson cells clickable. */
  onCellClick?: (day: TimetableDay, periodId: string) => void;
  /** Editing: cells to flag, e.g. teacher clashes. */
  flaggedCells?: Set<string>;
}

export function TimetableGrid({ timetable, onCellClick, flaggedCells }: TimetableGridProps) {
  const today = todayCode();
  const entries = new Map<string, TimetableEntry>(timetable.entries.map((e) => [cellKey(e.day, e.periodId), e]));
  const days = timetable.workingDays;

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-muted/50">
            <th className="sticky left-0 z-10 bg-muted/90 backdrop-blur px-3 py-2 text-left font-semibold w-32 min-w-[8rem]">Period</th>
            {days.map((day) => (
              <th
                key={day}
                className={cn('px-3 py-2 text-left font-semibold min-w-[9rem]', day === today && !onCellClick && 'text-primary')}
              >
                {DAY_LABELS[day]}
                {day === today && !onCellClick && <span className="ml-2 text-xs font-normal">(today)</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {timetable.periods.map((period) => (
            <tr key={period.id} className="border-t">
              <td className="sticky left-0 z-10 bg-background px-3 py-2 align-top">
                <div className="font-medium">{period.label}</div>
                <div className="text-xs text-muted-foreground tabular-nums">
                  {period.startTime}–{period.endTime}
                </div>
              </td>
              {period.isBreak ? (
                <td colSpan={days.length} className="px-3 py-2 bg-muted/30 text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Coffee className="w-4 h-4" /> {period.label}
                  </span>
                </td>
              ) : (
                days.map((day) => {
                  const entry = entries.get(cellKey(day, period.id));
                  const flagged = flaggedCells?.has(cellKey(day, period.id));
                  const content = entry ? (
                    <>
                      <div className="font-medium leading-tight">{entry.subjectName ?? entry.note ?? '—'}</div>
                      {entry.teacherName && <div className="text-xs text-muted-foreground">{entry.teacherName}</div>}
                      {entry.room && <div className="text-xs text-muted-foreground">Room {entry.room}</div>}
                      {entry.subjectName && entry.note && <div className="text-xs italic text-muted-foreground">{entry.note}</div>}
                    </>
                  ) : (
                    <span className="text-muted-foreground/60">{onCellClick ? '+ Add' : '—'}</span>
                  );
                  return (
                    <td
                      key={day}
                      className={cn(
                        'px-1 py-1 align-top border-l',
                        day === today && !onCellClick && 'bg-primary/5',
                      )}
                    >
                      {onCellClick ? (
                        <button
                          type="button"
                          onClick={() => onCellClick(day, period.id)}
                          className={cn(
                            'w-full min-h-[3.25rem] text-left rounded-md px-2 py-1.5 transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            flagged && 'ring-2 ring-destructive bg-destructive/10',
                          )}
                        >
                          {content}
                        </button>
                      ) : (
                        <div className="px-2 py-1.5 min-h-[3.25rem]">{content}</div>
                      )}
                    </td>
                  );
                })
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
