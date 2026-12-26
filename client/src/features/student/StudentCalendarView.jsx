import { useMemo } from "react";
import { MonthCalendar } from "../../components/ui/MonthCalendar";
import { toVietnamDateKey } from "./studentUtils";

export function StudentCalendarView({ sessions, ...calendarProps }) {
  const dayMap = useMemo(() => {
    const map = new Map();
    for (const { session } of sessions) {
      const key = toVietnamDateKey(session.openedAt);
      if (!key) continue;
      const prev = map.get(key) || { count: 0, hasOpen: false, hasAbsent: false };
      const hasOpen = prev.hasOpen || (session.status === "OPEN" && session.result === "NOT_RECORDED");
      const hasAbsent = prev.hasAbsent || session.result === "ABSENT";
      map.set(key, {
        count: prev.count + 1,
        hasOpen,
        hasAbsent,
        pillClass: hasOpen ? "bg-[#fff1cf] text-[#765005]" : hasAbsent ? "bg-[#fcebef] text-[#9a303d]" : "bg-[#e0f4ea] text-[#126344]",
        dotClass: hasOpen ? "bg-[#765005]" : hasAbsent ? "bg-[#9a303d]" : "bg-[#126344]",
      });
    }
    return map;
  }, [sessions]);

  return <MonthCalendar dayMap={dayMap} itemLabel="buổi học" {...calendarProps} />;
}
