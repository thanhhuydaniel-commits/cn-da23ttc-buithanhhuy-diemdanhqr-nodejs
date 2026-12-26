export const TIME_ZONE = "Asia/Ho_Chi_Minh";

export function foldText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("vi-VN", { timeZone: TIME_ZONE, hour12: false });
}

export function formatTimeOnly(value) {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("vi-VN", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: false });
}

export function formatShortSemester(semester) {
  const text = String(semester ?? "").trim();
  const match = text.match(/Học\s*kỳ\s*(1|2|3|hè)\s*[—–-]\s*Năm\s*học\s*(\d{4}\s*[–-]\s*\d{4})/i);
  if (!match) return text;
  const term = match[1].toLowerCase() === "hè" ? "HK Hè" : `HK${match[1]}`;
  return `${term} · ${match[2].replace(/\s+/g, "")}`;
}

export function toVietnamDateKey(dateValue) {
  if (!dateValue) return "";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  const [year, month, day] = [get("year"), get("month"), get("day")];
  return year && month && day ? `${year}-${month}-${day}` : "";
}

export function getVietnamHourMinute(dateValue) {
  if (!dateValue) return "";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}

export function getDayPeriod(dateValue) {
  if (!dateValue) return "Sáng";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "Sáng";
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", hour12: false }).format(d)) % 24;
  return hour >= 5 && hour < 12 ? "Sáng" : hour >= 12 && hour < 18 ? "Chiều" : "Tối";
}

export function formatVietnamDayHeading(dateKey) {
  if (!dateKey) return "";
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const weekday = new Intl.DateTimeFormat("vi-VN", { timeZone: TIME_ZONE, weekday: "long" }).format(new Date(Date.UTC(y, m - 1, d, 5, 0, 0)));
  return `${weekday.charAt(0).toUpperCase() + weekday.slice(1)}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

export function parseSessionTitleAndNote(rawTitle) {
  const text = String(rawTitle ?? "").trim();
  const sepIndex = text.indexOf(" · ");
  if (sepIndex === -1) return { baseTitle: text, note: "" };
  return { baseTitle: text.slice(0, sepIndex).trim(), note: text.slice(sepIndex + 3).trim() };
}
