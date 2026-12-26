import { useMemo } from "react";
import { Moon, Sun, Sunset } from "lucide-react";
import { formatVietnamDayHeading, getDayPeriod } from "../../lib/formatters";

const PERIOD_META = [
  { key: "Sáng", label: "Sáng", Icon: Sun, iconClass: "text-amber-600" },
  { key: "Chiều", label: "Chiều", Icon: Sunset, iconClass: "text-orange-600" },
  { key: "Tối", label: "Tối", Icon: Moon, iconClass: "text-[#0759a2]" },
];

export function DayTimelineShell({
  selectedDateKey,
  todayKey,
  items,
  getOpenedAt,
  subtitle,
  headerAction,
  emptyHint,
  renderItem,
}) {
  const isToday = selectedDateKey === todayKey;

  const grouped = useMemo(() => {
    const sorted = [...items].sort((a, b) => new Date(getOpenedAt(a)).getTime() - new Date(getOpenedAt(b)).getTime());
    const buckets = { Sáng: [], Chiều: [], Tối: [] };
    for (const item of sorted) buckets[getDayPeriod(getOpenedAt(item))].push(item);
    return buckets;
  }, [getOpenedAt, items]);

  return (
    <aside aria-label="Chi tiết buổi điểm danh trong ngày" className="rounded-2xl border border-[#dce5ee] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#dce5ee] pb-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-[#152a42] sm:text-lg">{formatVietnamDayHeading(selectedDateKey)}</h3>
            {isToday ? (
              <span className="rounded-full bg-[#e9f2fc] px-2.5 py-0.5 text-xs font-semibold text-[#073f77]">Hôm nay</span>
            ) : null}
          </div>
          <p className="text-xs text-[#4e647b]">{subtitle}</p>
        </div>
        {headerAction}
      </div>

      {items.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#bdcde1] bg-[#f4f7fb] px-4 py-8 text-center">
          <p className="text-sm font-semibold text-[#152a42]">Không có buổi điểm danh trong ngày này</p>
          <p className="mt-1 text-xs text-[#4e647b]">{emptyHint}</p>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {PERIOD_META.map(({ key, label, Icon, iconClass }) => {
            const list = grouped[key];
            if (!list?.length) return null;
            return (
              <div key={key} className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#4e647b]">
                  <Icon className={`h-3.5 w-3.5 ${iconClass}`} aria-hidden="true" />
                  <span>{label}</span>
                </div>
                <div className="space-y-2.5">{list.map(renderItem)}</div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
