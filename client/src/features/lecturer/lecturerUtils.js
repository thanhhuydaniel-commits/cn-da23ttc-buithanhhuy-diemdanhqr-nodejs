import {
  TIME_ZONE,
  foldText,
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
  foldText,
  formatDateTime,
  formatShortSemester,
  formatTimeOnly,
  formatVietnamDayHeading,
  getDayPeriod,
  getVietnamHourMinute,
  parseSessionTitleAndNote,
  toVietnamDateKey,
};

export function matchesSearch(values, query) {
  const q = foldText(query);
  return !q || foldText(values.join(" ")).includes(q);
}

const textKey = (value) => foldText(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function groupKey(value) {
  const matches = [...foldText(value).matchAll(/\bnhom\s*0*(\d{1,3})\b/g)];
  return matches.length === 1 ? `group:${Number(matches[0][1])}` : `text:${textKey(value)}`;
}

function semesterKey(value) {
  const text = foldText(value);
  const years = text.match(/\b20\d{2}\b/g) || [];
  const match = text.match(/(?:hoc\s*ky|hk)\s*(iii|ii|i|[123]|he)(?=\s|[-,;:]|$)/);
  if (!match || years.length !== 2) return `text:${textKey(value)}`;
  const terms = { i: "1", ii: "2", iii: "3", he: "he" };
  return JSON.stringify([terms[match[1]] || match[1], ...years]);
}

export function cungHocPhan(a, b) {
  const codeA = String(a.subjectCode || "").trim();
  const codeB = String(b.subjectCode || "").trim();
  const sameSubject = codeA && codeB ? codeA === codeB : textKey(a.subjectName) === textKey(b.subjectName);
  return sameSubject && groupKey(a.name) === groupKey(b.name) && semesterKey(a.semester) === semesterKey(b.semester);
}

export function formatRosterTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  const h = new Intl.DateTimeFormat("vi-VN", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(d);
  return `${h} · ${new Intl.DateTimeFormat("vi-VN", { timeZone: TIME_ZONE }).format(d)}`;
}

export function formatTodayLabel() {
  return new Date().toLocaleDateString("vi-VN", { timeZone: TIME_ZONE });
}

export const SESSION_NOTE_PRESETS = ["Đầu giờ", "Sau ra chơi", "Đột xuất"];

export const MANUAL_REASON_PRESETS = [
  "Điện thoại hết pin",
  "Không có mạng",
  "Camera lỗi",
  "Đến trễ",
];

export function composeSessionTitle(baseTitle, note) {
  const cleanTitle = String(baseTitle ?? "").trim();
  const cleanNote = String(note ?? "").trim();
  return cleanNote ? `${cleanTitle} · ${cleanNote}`.slice(0, 150) : cleanTitle;
}

export const coursePath = (id) => `/api/course-sections/${encodeURIComponent(id)}`;
export const sessionPath = (courseId, sessionId) => `${coursePath(courseId)}/attendance-sessions/${encodeURIComponent(sessionId)}`;
export const summarizeCourseClasses = (course) => (course?.studentClasses || []).map((item) => item.code).join(", ") || "Chưa thêm lớp sinh viên";

export const STATUS_BADGE_META = {
  OPEN: { label: "Đang mở", cls: "bg-[#e0f4ea] text-[#126344]" },
  CLOSED: { label: "Đã đóng", cls: "bg-slate-100 text-[#4e647b]" },
  PRESENT: { label: "Có mặt", cls: "bg-[#e0f4ea] text-[#126344]" },
  ABSENT: { label: "Vắng", cls: "bg-[#fcebef] text-[#9a303d]" },
  NOT_RECORDED: { label: "Chưa điểm danh", cls: "bg-[#fff1cf] text-[#765005]" },
};

export const COURSE_STATUS_META = {
  OPEN: { label: "Đang mở", cls: "bg-[#e0f4ea] text-[#126344]" },
  CLOSED: { label: "Đã đóng", cls: "bg-slate-100 text-[#4e647b]" },
  EMPTY: { label: "Chưa mở buổi", cls: "bg-[#f4f6f9] text-[#4e647b]" },
  LOADING: { label: "Đang tải…", cls: "bg-[#e9f2fc] text-[#0759a2]" },
  ERROR: { label: "Lỗi tải", cls: "bg-[#fcebef] text-[#9a303d]" },
  UNKNOWN: { label: "Chưa có buổi", cls: "bg-slate-100 text-[#4e647b]" },
};
