import { useState } from 'react';
import { getTodayDateString } from '../../utils/taskStatus';
import { Button } from '../Button/Button';
import styles from './CalendarGrid.module.css';

export interface CalendarEntry {
  id: string;
  date: string; // YYYY-MM-DD
  label: string;
  taskName?: string;
  deadlineDate?: string | null;
  deadlineTime?: string | null;
  isCompleted?: boolean;
  kind: 'planned' | 'deadline';
}

interface CalendarGridProps {
  entries: CalendarEntry[];
  ariaLabel: string;
  initialMonth?: Date;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatDateKey(year: number, monthZeroBased: number, day: number): string {
  const m = String(monthZeroBased + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function CalendarGrid({ entries, ariaLabel, initialMonth }: CalendarGridProps) {
  const [cursor, setCursor] = useState(() => {
    const base = initialMonth ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [hoveredEntryId, setHoveredEntryId] = useState<string | null>(null);

  const todayKey = getTodayDateString();
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const entriesByDate = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    const key = entry.date.slice(0, 10);
    const list = entriesByDate.get(key) ?? [];
    list.push(entry);
    entriesByDate.set(key, list);
  }

  const cells: Array<{ day: number | null; key: string }> = [];
  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ day: null, key: `empty-start-${i}` });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ day, key: formatDateKey(year, month, day) });
  }

  const monthLabel = cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <div className={styles.calendar}>
      <div className={styles.toolbar}>
        <Button
          variant="secondary"
          onClick={() => setCursor(new Date(year, month - 1, 1))}
        >
          Previous
        </Button>
        <h2 className={styles.monthTitle}>{monthLabel}</h2>
        <Button
          variant="secondary"
          onClick={() => setCursor(new Date(year, month + 1, 1))}
        >
          Next
        </Button>
      </div>

      <div className={styles.scrollWrap}>
        <div className={styles.grid} role="grid" aria-label={ariaLabel}>
          {WEEKDAYS.map((day) => (
            <div key={day} className={styles.dayHeader} role="columnheader">
              {day}
            </div>
          ))}
          {cells.map((cell) => {
            const dayEntries = cell.day ? (entriesByDate.get(cell.key) ?? []) : [];
            const isToday = cell.day !== null && cell.key === todayKey;

            return (
              <div
                key={cell.key}
                role="gridcell"
                aria-current={isToday ? 'date' : undefined}
                className={[
                  styles.cell,
                  cell.day === null ? styles.cellMuted : '',
                  isToday ? styles.cellToday : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {cell.day !== null && (
                  <span className={`${styles.dayNum} ${isToday ? styles.dayNumToday : ''}`}>
                    {cell.day}
                  </span>
                )}
                {dayEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className={styles.itemWrap}
                    onMouseEnter={() => setHoveredEntryId(entry.id)}
                    onMouseLeave={() => setHoveredEntryId(null)}
                  >
                    <div
                      tabIndex={0}
                      onFocus={() => setHoveredEntryId(entry.id)}
                      onBlur={() => setHoveredEntryId(null)}
                      className={[
                        styles.item,
                        entry.kind === 'deadline' ? styles.itemDeadline : '',
                        entry.isCompleted ? styles.itemCompleted : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {entry.label}
                    </div>

                    {hoveredEntryId === entry.id && (
                      <div className={styles.tooltip} role="tooltip">
                        <span className={styles.tooltipLabel}>Due</span>
                        <strong>{entry.taskName ?? entry.label}</strong>
                        <span>
                          {entry.deadlineDate
                            ? `${entry.deadlineDate.slice(0, 10)}${entry.deadlineTime ? ` ${entry.deadlineTime}` : ''}`
                            : 'No deadline'}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
