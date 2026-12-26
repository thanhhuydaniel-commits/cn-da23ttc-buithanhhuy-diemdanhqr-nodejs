import { Clock, QrCode, UserCheck } from "lucide-react";
import { DayTimelineShell } from "../../components/ui/DayTimelineShell";
import { ResultBadge } from "./ResultBadge";
import { getVietnamHourMinute, parseSessionTitleAndNote } from "./studentUtils";

export function StudentDayTimelinePanel({ selectedDateKey, todayKey, sessions, onQuickScan }) {
  return (
    <DayTimelineShell
      selectedDateKey={selectedDateKey}
      todayKey={todayKey}
      items={sessions}
      getOpenedAt={(item) => item.session.openedAt}
      subtitle={sessions.length > 0 ? `${sessions.length} buổi học` : "Không có buổi điểm danh"}
      emptyHint="Chọn ngày có đánh dấu trên lịch để xem chi tiết kết quả điểm danh của bạn."
      renderItem={({ course, session }) => {
        const isOpenPending = session.status === "OPEN" && session.result === "NOT_RECORDED";
        const { baseTitle, note } = parseSessionTitleAndNote(session.title);
        return (
          <article
            key={session.id}
            className={`rounded-xl border p-3.5 transition ${isOpenPending ? "border-[#e6c267] bg-[#fffcf2]" : "border-[#dce5ee] bg-[#fcfdff]"}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-[#4e647b]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{getVietnamHourMinute(session.openedAt)} – {session.closedAt ? getVietnamHourMinute(session.closedAt) : "Đang mở"}</span>
              </span>
              <ResultBadge result={session.result} />
            </div>
            <div className="mt-2 space-y-1">
              <h4 className="text-[15px] font-bold leading-snug text-[#152a42]">
                {course.subjectName}
                <span className="font-semibold text-[#4e647b]"> · {course.name}</span>
              </h4>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-[#152a42]">{baseTitle}</span>
                {note ? <span className="rounded-md bg-[#eef4fb] px-2 py-0.5 font-semibold text-[#073f77]">{note}</span> : null}
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#eef3f8] pt-2.5">
              {session.attendedAt ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4e647b]">
                  {session.method === "MANUAL" ? (
                    <><UserCheck className="h-3.5 w-3.5" aria-hidden="true" /><span>Giảng viên ghi nhận ({getVietnamHourMinute(session.attendedAt)})</span></>
                  ) : (
                    <><QrCode className="h-3.5 w-3.5 text-[#0759a2]" aria-hidden="true" /><span>Quét QR ({getVietnamHourMinute(session.attendedAt)})</span></>
                  )}
                </span>
              ) : (
                <span className="text-xs text-[#4e647b]">{session.status === "OPEN" ? "Đang chờ điểm danh" : "Chưa ghi nhận"}</span>
              )}
              {isOpenPending && onQuickScan ? (
                <button
                  type="button"
                  onClick={() => onQuickScan(session.id)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[9px] bg-[#0759a2] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#064985]"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>Quét điểm danh</span>
                </button>
              ) : null}
            </div>
          </article>
        );
      }}
    />
  );
}
