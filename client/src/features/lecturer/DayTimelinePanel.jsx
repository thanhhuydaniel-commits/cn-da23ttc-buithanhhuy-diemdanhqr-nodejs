import { CalendarPlus, Clock } from "lucide-react";
import { DayTimelineShell } from "../../components/ui/DayTimelineShell";
import { STATUS_BADGE_META, getVietnamHourMinute, parseSessionTitleAndNote } from "./lecturerUtils";

export function DayTimelinePanel({ selectedDateKey, todayKey, sessions, hasAnyOpenSession, loading, onOpenNewSession, onOpenSession }) {
  const isToday = selectedDateKey === todayKey;

  return (
    <DayTimelineShell
      selectedDateKey={selectedDateKey}
      todayKey={todayKey}
      items={sessions}
      getOpenedAt={(s) => s.openedAt}
      subtitle={sessions.length > 0 ? `${sessions.length} buổi điểm danh` : "Chưa có buổi điểm danh"}
      headerAction={
        isToday && !hasAnyOpenSession ? (
          <button
            type="button"
            disabled={loading}
            onClick={onOpenNewSession}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[9px] bg-[#0759a2] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#064985] disabled:opacity-60 sm:min-h-[40px] sm:w-auto"
          >
            <CalendarPlus className="h-4 w-4" />
            <span>Mở buổi điểm danh</span>
          </button>
        ) : null
      }
      emptyHint={
        isToday
          ? hasAnyOpenSession
            ? "Lớp đang có một buổi đang mở. Hãy kết thúc buổi đó trước khi mở buổi mới."
            : "Bấm Mở buổi điểm danh ở trên để bắt đầu điểm danh cho lớp."
          : "Chọn ngày khác có đánh dấu trên lịch để xem chi tiết."
      }
      renderItem={(session) => {
        const isOpen = session.status === "OPEN";
        const badge = STATUS_BADGE_META[session.status] || STATUS_BADGE_META.CLOSED;
        const { baseTitle, note } = parseSessionTitleAndNote(session.title);
        return (
          <article
            key={session.id}
            className={`rounded-xl border p-3.5 transition ${isOpen ? "border-[#7bc9a5] bg-[#f6fcf9]" : "border-[#dce5ee] bg-[#fcfdff]"}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-[#4e647b]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{getVietnamHourMinute(session.openedAt)} – {session.closedAt ? getVietnamHourMinute(session.closedAt) : "Đang mở"}</span>
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                <span>{badge.label}</span>
              </span>
            </div>
            <div className="mt-2.5 flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex flex-wrap items-center gap-2">
                <h4 className="text-[15px] font-bold text-[#152a42]">{baseTitle}</h4>
                {note ? <span className="rounded-md bg-[#eef4fb] px-2 py-0.5 text-xs font-semibold text-[#073f77]">{note}</span> : null}
              </div>
              <button
                type="button"
                onClick={() => onOpenSession(session.id)}
                className={`inline-flex min-h-[44px] w-full shrink-0 items-center justify-center rounded-[9px] px-3.5 py-2 text-xs font-semibold transition sm:min-h-[38px] sm:w-auto ${
                  isOpen ? "bg-[#0759a2] text-white hover:bg-[#064985]" : "border border-[#c6d4e4] bg-white text-[#152a42] hover:bg-[#edf4fb]"
                }`}
              >
                {isOpen ? "Vào điểm danh" : "Xem kết quả"}
              </button>
            </div>
          </article>
        );
      }}
    />
  );
}
