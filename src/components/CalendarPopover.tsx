import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDateToday, parseDateString } from '../shared/parser';

interface CalendarPopoverProps {
  value: string; // DD-Mmm-YYYY or ''
  availableDates: Array<{ dateStr: string; dateTimestamp?: number }>;
  onChange: (dateStr: string) => void;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function toDateStrFromParts(year: number, monthIdx: number, day: number): string {
  return formatDateToday(new Date(year, monthIdx, day));
}

function getInitialMonthYear(value: string): { year: number; month: number } {
  if (value) {
    const parsed = parseDateString(value);
    if (parsed) {
      const dt = new Date(parsed.timestamp);
      return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

export const CalendarPopover: React.FC<CalendarPopoverProps> = ({
  value,
  availableDates,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [viewMonth, setViewMonth] = useState(() => getInitialMonthYear(value));
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setViewMonth(getInitialMonthYear(value));
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const popoverWidth = 296;
      const popoverHeight = 340;
      const left = Math.max(
        12,
        Math.min(rect.left, window.innerWidth - popoverWidth - 12)
      );
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const top =
        spaceBelow >= popoverHeight || rect.top < popoverHeight
          ? rect.bottom + 8
          : Math.max(12, rect.top - popoverHeight - 8);
      setPopoverPos({ top, left });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const availableSet = useMemo(
    () => new Set(availableDates.map((d) => d.dateStr)),
    [availableDates]
  );

  const todayStr = formatDateToday(new Date());

  const calendarCells = useMemo(() => {
    const { year, month } = viewMonth;
    const firstOfMonth = new Date(year, month, 1);
    // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthLastDate = new Date(year, month, 0).getDate();

    const cells: Array<{
      key: string;
      day: number;
      month: number;
      year: number;
      isCurrentMonth: boolean;
      dateStr: string;
    }> = [];

    // Leading days from previous month
    for (let i = startOffset - 1; i >= 0; i--) {
      const day = prevMonthLastDate - i;
      const dt = new Date(year, month - 1, day);
      cells.push({
        key: `prev-${dt.getFullYear()}-${dt.getMonth()}-${day}`,
        day,
        month: dt.getMonth(),
        year: dt.getFullYear(),
        isCurrentMonth: false,
        dateStr: formatDateToday(dt),
      });
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = toDateStrFromParts(year, month, day);
      cells.push({
        key: `cur-${year}-${month}-${day}`,
        day,
        month,
        year,
        isCurrentMonth: true,
        dateStr,
      });
    }

    // Trailing days from next month to fill complete weeks (5 or 6 rows)
    const remainder = cells.length % 7;
    const trailingCount = remainder === 0 ? 0 : 7 - remainder;
    for (let day = 1; day <= trailingCount; day++) {
      const dt = new Date(year, month + 1, day);
      cells.push({
        key: `next-${dt.getFullYear()}-${dt.getMonth()}-${day}`,
        day,
        month: dt.getMonth(),
        year: dt.getFullYear(),
        isCurrentMonth: false,
        dateStr: formatDateToday(dt),
      });
    }

    return cells;
  }, [viewMonth]);

  const goPrevMonth = () => {
    setViewMonth((prev) =>
      prev.month === 0
        ? { year: prev.year - 1, month: 11 }
        : { year: prev.year, month: prev.month - 1 }
    );
  };

  const goNextMonth = () => {
    setViewMonth((prev) =>
      prev.month === 11
        ? { year: prev.year + 1, month: 0 }
        : { year: prev.year, month: prev.month + 1 }
    );
  };

  const handleSelectCell = (dateStr: string) => {
    if (value === dateStr) {
      onChange('');
    } else {
      onChange(dateStr);
    }
    setOpen(false);
  };

  const isActive = Boolean(value);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Filter by Date"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-[10px] px-3.5 text-xs font-semibold transition-colors ${
          isActive
            ? 'bg-[#1a9383] text-white hover:bg-[#178375]'
            : 'bg-[#eef2f2] text-[#0d211e] hover:bg-[#e2eae9]'
        }`}
      >
        <CalendarIcon className={`h-3.5 w-3.5 ${isActive ? 'text-white' : 'text-[#1a9383]'}`} />
        <span className="tabular-nums">{value || 'All Dates'}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          } ${isActive ? 'text-white' : 'text-[#a4a7aa]'}`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Select date filter"
            style={{ top: popoverPos.top, left: popoverPos.left }}
            className="fixed z-[100] w-[296px] rounded-[16px] bg-white p-4 shadow-[0_16px_40px_rgba(5,89,73,0.18)] ring-1 ring-[#dcebe8]"
          >
          {/* Month & Year Header */}
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous month"
              onClick={goPrevMonth}
              className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#0d211e] transition-colors hover:bg-[#edf7f5] hover:text-[#055949]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <span className="text-sm font-bold tracking-tight text-[#0d211e]">
              {MONTH_NAMES[viewMonth.month]} {viewMonth.year}
            </span>

            <button
              type="button"
              aria-label="Next month"
              onClick={goNextMonth}
              className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#0d211e] transition-colors hover:bg-[#edf7f5] hover:text-[#055949]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="mb-1.5 grid grid-cols-7 text-center">
            {WEEKDAYS.map((dayName) => (
              <span
                key={dayName}
                className="py-1 text-[11px] font-semibold text-[#7f8c8a]"
              >
                {dayName}
              </span>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {calendarCells.map((cell) => {
              const isSelected = value === cell.dateStr;
              const isToday = cell.dateStr === todayStr;
              const hasAssets = availableSet.has(cell.dateStr);

              return (
                <div key={cell.key} className="flex items-center justify-center py-0.5">
                  <button
                    type="button"
                    onClick={() => handleSelectCell(cell.dateStr)}
                    title={hasAssets ? `${cell.dateStr} (has assets)` : cell.dateStr}
                    className={`relative flex h-9 w-9 items-center justify-center rounded-[10px] text-xs font-semibold tabular-nums transition-all ${
                      isSelected
                        ? 'bg-[#1a9383] font-bold text-white shadow-[0_0_0_4px_rgba(26,147,131,0.22)]'
                        : isToday
                          ? 'bg-[#eef2f2] font-bold text-[#0d211e] hover:bg-[#e2f2ef]'
                          : cell.isCurrentMonth
                            ? 'text-[#0d211e] hover:bg-[#edf7f5] hover:text-[#055949]'
                            : 'text-[#c6cccc] hover:bg-[#f4f6f6] hover:text-[#7f8c8a]'
                    }`}
                  >
                    {cell.day}
                    {hasAssets && !isSelected && (
                      <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#1a9383]" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Footer Quick Actions */}
          <div className="mt-3 flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => handleSelectCell(todayStr)}
              className="rounded-[8px] bg-[#eef2f2] px-2.5 py-1.5 text-[11px] font-bold text-[#055949] transition-colors hover:bg-[#e2f2ef]"
            >
              Today
            </button>

            <div className="flex items-center gap-1.5">
              {availableDates.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSelectCell(availableDates[0].dateStr)}
                  className="rounded-[8px] bg-[#e2f2ef] px-2.5 py-1.5 text-[11px] font-bold text-[#055949] transition-colors hover:bg-[#1a9383] hover:text-white"
                >
                  Latest
                </button>
              )}
              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="rounded-[8px] bg-[#1a9383] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#26a69a]"
                >
                  All Dates
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
