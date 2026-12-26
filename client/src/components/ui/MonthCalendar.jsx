import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function buildMonthGrid(year, month) {
  const firstDay = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const leadingEmpty = (firstDay.getDay() + 6) % 7;
  const mm = String(month).padStart(2, "0");

  const cells = Array.from({ length: leadingEmpty }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ day, dateKey: `${year}-${mm}-${String(day).padStart(2, "0")}` });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function MonthCalendar({ dayMap, itemLabel, selectedDateKey, todayKey, viewMonth, onSelectDate, onChangeMonth, onGoToday }) {
  const { year, month } = viewMonth;
  const cells = useMemo(() => buildMonthGrid(year, month), [year, month]);

  const shiftMonth = (delta) => {
    const next = month + delta;
    if (next < 1) onChangeMonth({ year: year - 1, month: 12 });
    else if (next > 12) onChangeMonth({ year: year + 1, month: 1 });
    else onChangeMonth({ year, month: next });
  };

  return (
    <div className="rounded-2xl border border-[#dce5ee] bg-white p-3.5 sm:p-5">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold tracking-tight text-[#152a42] sm:text-lg">
          Tháng {String(month).padStart(2, "0")} / {year}
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Tháng trước"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[9px] border border-[#c6d4e4] bg-white text-[#152a42] transition hover:bg-[#edf4fb] sm:min-h-[38px] sm:min-w-[38px]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onGoToday}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[9px] border border-[#c6d4e4] bg-white px-3 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb] sm:min-h-[38px]"
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Tháng sau"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[9px] border border-[#c6d4e4] bg-white text-[#152a42] transition hover:bg-[#edf4fb] sm:min-h-[38px] sm:min-w-[38px]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#dce5ee]">
        <div className="grid grid-cols-7 border-b border-[#dce5ee] bg-[#f4f7fb]">
          {WEEKDAYS.map((wd) => (
            <div key={wd} className="py-2 text-center text-xs font-semibold text-[#4e647b]">{wd}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 divide-x divide-y divide-[#dce5ee] bg-white">
          {cells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="min-h-[52px] bg-[#f8fafc] sm:min-h-[72px]" aria-hidden="true" />;
            }
            const { day, dateKey } = cell;
            const info = dayMap.get(dateKey);
            const isToday = dateKey === todayKey;
            const isSelected = dateKey === selectedDateKey;
            const ariaText = `${day}/${month}/${year}${isToday ? ", Hôm nay" : ""}${info ? `, ${info.count} ${itemLabel}` : ""}`;

            return (
              <button
                key={dateKey}
                type="button"
                aria-label={ariaText}
                aria-pressed={isSelected}
                onClick={() => onSelectDate(dateKey)}
                className={`group relative flex min-h-[52px] flex-col items-center justify-between p-1.5 text-center transition focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-[#0759a2] sm:min-h-[72px] sm:p-2 ${
                  isSelected ? "bg-[#e9f2fc] ring-2 ring-inset ring-[#0759a2]" : "hover:bg-[#f4f7fb]"
                }`}
              >
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold tabular-nums sm:text-sm ${
                    isToday ? "bg-[#0759a2] font-bold text-white" : isSelected ? "font-bold text-[#073f77]" : "text-[#152a42]"
                  }`}
                >
                  {day}
                </span>
                {info ? (
                  <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums sm:px-2 sm:text-[11px] ${info.pillClass}`}>
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${info.dotClass}`} aria-hidden="true" />
                    <span className="sm:hidden">{info.count}</span>
                    <span className="hidden sm:inline">{info.count} buổi</span>
                  </span>
                ) : (
                  <span className="h-4" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
