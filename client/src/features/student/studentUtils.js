import {
  TIME_ZONE,
  foldText as foldVietnamese,
  formatDateTime,
  formatShortSemester,
  formatTimeOnly,
  formatVietnamDayHeading,
  getDayPeriod,
  getVietnamHourMinute,
  parseSessionTitleAndNote,
  toVietnamDateKey,
} from "../../lib/formatters";

export {
  TIME_ZONE,
  foldVietnamese,
  formatDateTime,
  formatShortSemester,
  formatTimeOnly,
  formatVietnamDayHeading,
  getDayPeriod,
  getVietnamHourMinute,
  parseSessionTitleAndNote,
  toVietnamDateKey,
};

export const RESULT_META = {
  PRESENT: { label: "Có mặt", badgeClass: "bg-[#e0f4ea] text-[#126344]" },
  ABSENT: { label: "Vắng", badgeClass: "bg-[#fcebef] text-[#9a303d]" },
  NOT_RECORDED: { label: "Chưa điểm danh", badgeClass: "bg-[#fff1cf] text-[#765005]" },
};

export function lookupSessionInOverview(overview, sessionId) {
  if (!overview?.courses || !sessionId) return null;
  for (const course of overview.courses) {
    const session = course.sessions.find((s) => s.id === sessionId);
    if (session) return { course, session };
  }
  return null;
}

export function parseQrPayload(text, selectedSessionId = null) {
  if (typeof text !== "string" || text.length > 1000) throw new Error("Dữ liệu QR không hợp lệ.");

  let qr;
  try {
    qr = JSON.parse(text);
  } catch {
    throw new Error("Đây không phải mã QR điểm danh. Hãy quét mã đang chiếu trong lớp.");
  }

  if (
    !qr ||
    qr.type !== "attendance" ||
    qr.version !== 1 ||
    typeof qr.attendanceSessionId !== "string" ||
    !/^[a-f0-9]{24}$/i.test(qr.attendanceSessionId) ||
    typeof qr.token !== "string" ||
    qr.token.length > 100 ||
    !/^v1\.(?:0|[1-9][0-9]{0,12})\.[a-f0-9]{64}$/i.test(qr.token)
  ) {
    throw new Error("Dữ liệu QR điểm danh không hợp lệ.");
  }

  if (selectedSessionId && qr.attendanceSessionId !== selectedSessionId) {
    throw new Error("Mã QR thuộc buổi học khác. Hãy kiểm tra môn và nhóm trước khi quét.");
  }

  return qr;
}
