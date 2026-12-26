import { useMemo } from "react";
import { MonthCalendar } from "../../components/ui/MonthCalendar";
import { toVietnamDateKey } from "./lecturerUtils";

export function SessionCalendarView({ sessions, ...calendarProps }) {
  const dayMap = useMemo(() => {
    const map = new Map();
    for (const s of sessions) {
      const key = toVietnamDateKey(s.openedAt);
      if (!key) continue;
      const prev = map.get(key) || { count: 0, hasOpen: false };
      const hasOpen = prev.hasOpen || s.status === "OPEN";
      map.set(key, {
        count: prev.count + 1,
        hasOpen,
        pillClass: hasOpen ? "bg-[#e0f4ea] text-[#126344]" : "bg-[#eef4fb] text-[#073f77]",
        dotClass: hasOpen ? "bg-[#126344]" : "bg-[#0759a2]",
      });
    }
    return map;
  }, [sessions]);

  return <MonthCalendar dayMap={dayMap} itemLabel="buổi điểm danh" {...calendarProps} />;
}
