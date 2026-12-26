import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  History,
  List,
  QrCode,
  RotateCcw,
  Search,
  UserCheck,
} from "lucide-react";
import { useStudent } from "../../context/StudentContext";
import { FilterDropdown } from "./FilterDropdown";
import { ResultBadge } from "./ResultBadge";
import { StudentCalendarView } from "./StudentCalendarView";
import { StudentDayTimelinePanel } from "./StudentDayTimelinePanel";
import {
  foldVietnamese,
  formatDateTime,
  lookupSessionInOverview,
  parseSessionTitleAndNote,
  toVietnamDateKey,
} from "./studentUtils";

const PAGE_SIZE = 10;

const RESULT_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "PRESENT", label: "Có mặt" },
  { value: "ABSENT", label: "Vắng" },
  { value: "NOT_RECORDED", label: "Chưa điểm danh" },
];

const METHOD_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "QR", label: "Quét QR" },
  { value: "MANUAL", label: "Thủ công" },
];

function HistorySummary({ sessions }) {
  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;

    for (const { session } of sessions) {
      if (session.result === "PRESENT") present += 1;
      else if (session.result === "ABSENT") absent += 1;
    }

    return {
      total: sessions.length,
      present,
      absent,
    };
  }, [sessions]);

  const cards = [
    { label: "Tổng buổi", value: stats.total, valueClass: "text-[#002855]", barClass: "bg-[#002855]" },
    { label: "Có mặt", value: stats.present, valueClass: "text-[#126344]", barClass: "bg-[#126344]" },
    { label: "Vắng", value: stats.absent, valueClass: "text-[#9a303d]", barClass: "bg-[#9a303d]" },
  ];

  return (
    <div
      className="mb-4 grid grid-cols-3 divide-x divide-[#e6eef7] overflow-hidden rounded-xl border border-[#d6e0eb] bg-white"
      aria-label="Tóm tắt lịch sử điểm danh"
    >
      {cards.map((card) => (
        <div key={card.label} className="px-3 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-1.5">
            <span className={`h-2 w-2 shrink-0 rounded-full ${card.barClass}`} aria-hidden="true" />
            <span className="truncate text-[12.5px] font-semibold text-[#4e647b] sm:text-[14px]">
              {card.label}
            </span>
          </div>
          <strong
            className={`mt-1 block text-[26px] font-bold leading-none tabular-nums sm:text-[32px] ${card.valueClass}`}
          >
            {card.value}
          </strong>
        </div>
      ))}
    </div>
  );
}

function SegmentedFilter({ label, value, options, onChange }) {
  return (
    <div className="w-full sm:w-auto">
      <span className="mb-1.5 block text-xs font-semibold text-[#4e647b]">{label}</span>
      <div
        role="group"
        aria-label={label}
        className="flex w-full flex-wrap gap-1.5 rounded-xl border border-[#dce5ee] bg-[#f4f6f9] p-1 sm:inline-flex sm:w-auto"
      >
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value || "ALL"}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(opt.value)}
              className={`min-h-[44px] grow whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-semibold transition sm:min-h-[36px] sm:grow-0 ${
                active
                  ? "bg-white text-[#002855] shadow-xs ring-1 ring-[#b8d0e8]"
                  : "text-[#4e647b] hover:bg-white/60 hover:text-[#152a42]"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MethodPill({ method, attendedAt }) {
  if (!attendedAt) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-[#4e647b]">
        Chưa ghi nhận
      </span>
    );
  }

  if (method === "MANUAL") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-[#334155]">
        <UserCheck className="h-3.5 w-3.5 text-[#4e647b]" aria-hidden="true" />
        <span>Giảng viên ghi nhận</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#e9f2fc] px-2.5 py-1 text-xs font-semibold text-[#073f77]">
      <QrCode className="h-3.5 w-3.5 text-[#0759a2]" aria-hidden="true" />
      <span>Quét QR</span>
    </span>
  );
}

function HistoryRecordCard({ course, session, highlighted = false, onQuickScan }) {
  const isOpenPending = session.status === "OPEN" && session.result === "NOT_RECORDED";
  const { baseTitle, note } = parseSessionTitleAndNote(session.title);

  return (
    <article
      className={`rounded-xl border p-4 transition sm:p-5 ${
        highlighted
          ? "border-[#a5cced] border-l-4 border-l-[#0759a2] bg-[#edf6ff]"
          : "border-[#dce5ee] bg-[#fcfdff] hover:border-[#bfd2e6]"
      }`}
    >
      {highlighted ? (
        <p className="mb-2 text-xs font-semibold text-[#073f77]">Buổi điểm danh đang xem</p>
      ) : null}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {course?.subjectCode ? (
              <span className="rounded-md bg-[#eef4fb] px-2 py-0.5 font-semibold text-[#002855]">
                {course.subjectCode}
              </span>
            ) : null}
            {course?.semester ? (
              <span className="font-medium text-[#4e647b]">{course.semester}</span>
            ) : null}
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                session.status === "OPEN"
                  ? "bg-[#e0f4ea] text-[#126344]"
                  : "bg-slate-100 text-[#4e647b]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  session.status === "OPEN" ? "bg-[#126344]" : "bg-[#64748b]"
                }`}
                aria-hidden="true"
              />
              {session.status === "OPEN" ? "Đang mở" : "Đã đóng"}
            </span>
          </div>

          <h3 className="text-[16px] font-bold leading-snug text-[#152a42]">
            {course?.subjectName || "Buổi điểm danh"}
            {course?.name ? (
              <span className="font-semibold text-[#4e647b]"> · {course.name}</span>
            ) : null}
          </h3>

          <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-[#152a42]">
            <span>{baseTitle}</span>
            {note ? (
              <span className="rounded-md bg-[#eef4fb] px-2 py-0.5 text-xs font-semibold text-[#073f77]">
                {note}
              </span>
            ) : null}
            {course?.lecturerName ? (
              <span className="font-normal text-[#4e647b]">· GV: {course.lecturerName}</span>
            ) : null}
          </div>

          <p className="flex items-center gap-1.5 text-xs tabular-nums text-[#4e647b]">
            <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Mở lúc {formatDateTime(session.openedAt)}</span>
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 border-t border-[#e6eef7] pt-3 sm:items-end sm:border-t-0 sm:pt-0 sm:text-right">
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <ResultBadge result={session.result} />
            <MethodPill method={session.method} attendedAt={session.attendedAt} />
          </div>

          {session.attendedAt ? (
            <p className="text-xs tabular-nums text-[#4e647b]">
              Ghi nhận lúc {formatDateTime(session.attendedAt)}
            </p>
          ) : null}

          {isOpenPending && onQuickScan ? (
            <button
              type="button"
              onClick={() => onQuickScan(session.id)}
              className="mt-0.5 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0288d1] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#0277bd] sm:min-h-[40px] sm:w-auto"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Quét QR ngay</span>
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function StudentHistoryView() {
  const {
    overview,
    historyCourseId,
    setHistoryCourseId,
    highlightedSessionId,
    setHighlightedSessionId,
    latestReceipt,
    openScan,
  } = useStudent();

  const todayKey = useMemo(() => toVietnamDateKey(new Date()), []);
  const [viewMode, setViewMode] = useState(() => (historyCourseId ? "list" : "calendar"));
  const [selectedDateKey, setSelectedDateKey] = useState(() => toVietnamDateKey(new Date()));
  const [viewMonth, setViewMonth] = useState(() => {
    const [y, m] = toVietnamDateKey(new Date()).split("-").map(Number);
    return { year: y, month: m };
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [semesterFilter, setSemesterFilter] = useState("");
  const [resultFilter, setResultFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (historyCourseId) {
      setViewMode("list");
    }
  }, [historyCourseId]);

  const courses = overview?.courses || [];

  const allSessions = useMemo(
    () =>
      courses
        .flatMap((course) => course.sessions.map((session) => ({ course, session })))
        .sort((a, b) => new Date(b.session.openedAt) - new Date(a.session.openedAt)),
    [courses]
  );

  const selectedDaySessions = useMemo(
    () => allSessions.filter(({ session }) => toVietnamDateKey(session.openedAt) === selectedDateKey),
    [allSessions, selectedDateKey]
  );

  const semesterOptions = useMemo(
    () =>
      [...new Set(courses.map((c) => c.semester).filter(Boolean))].map((sem) => ({
        value: sem,
        label: sem,
      })),
    [courses]
  );

  const semesterCourses = useMemo(
    () => courses.filter((c) => !semesterFilter || c.semester === semesterFilter),
    [courses, semesterFilter]
  );

  const courseOptions = useMemo(
    () =>
      semesterCourses.map((course) => ({
        value: course.id,
        label: `${course.subjectName} · ${course.name}`,
      })),
    [semesterCourses]
  );

  const effectiveCourseId = useMemo(() => {
    if (!historyCourseId) return "";
    return semesterCourses.some((c) => c.id === historyCourseId) ? historyCourseId : "";
  }, [historyCourseId, semesterCourses]);

  const highlightedEntry = useMemo(() => {
    if (!highlightedSessionId) return null;
    const confirmation =
      latestReceipt?.sessionId === highlightedSessionId ? latestReceipt : null;
    const found = lookupSessionInOverview(overview, highlightedSessionId) || confirmation?.found;
    const session = confirmation
      ? {
          ...found?.session,
          id: highlightedSessionId,
          result: "PRESENT",
          attendedAt: confirmation.record.attendedAt,
          method: confirmation.record.method,
        }
      : found?.session;
    return session ? { course: found?.course, session } : null;
  }, [highlightedSessionId, latestReceipt, overview]);

  const filteredRows = useMemo(() => {
    if (highlightedSessionId) return [];
    const foldedQuery = foldVietnamese(searchQuery.trim());

    return allSessions.filter(({ course, session }) => {
      if (semesterFilter && course.semester !== semesterFilter) return false;
      if (effectiveCourseId && course.id !== effectiveCourseId) return false;
      if (resultFilter && session.result !== resultFilter) return false;
      if (methodFilter) {
        if (methodFilter === "QR" && session.method !== "QR") return false;
        if (methodFilter === "MANUAL" && session.method !== "MANUAL") return false;
      }
      if (foldedQuery) {
        const haystack = foldVietnamese(
          `${course.subjectCode} ${course.subjectName} ${course.name} ${session.title} ${course.lecturerName}`
        );
        if (!haystack.includes(foldedQuery)) return false;
      }
      return true;
    });
  }, [
    allSessions,
    effectiveCourseId,
    highlightedSessionId,
    methodFilter,
    resultFilter,
    searchQuery,
    semesterFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  const pagedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [currentPage, filteredRows]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || semesterFilter || effectiveCourseId || resultFilter || methodFilter
  );

  function resetFilters() {
    setSearchQuery("");
    setSemesterFilter("");
    setHistoryCourseId("");
    setResultFilter("");
    setMethodFilter("");
    setPage(1);
  }

  function handleGoToday() {
    const [y, m] = todayKey.split("-").map(Number);
    setViewMonth({ year: y, month: m });
    setSelectedDateKey(todayKey);
  }

  return (
    <div>
      {!highlightedSessionId ? <HistorySummary sessions={allSessions} /> : null}

      <section aria-labelledby="history-title" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="history-title" className="text-base font-bold tracking-tight text-[#002855] sm:text-lg">
              Kết quả các buổi học
            </h2>
            {!highlightedSessionId && viewMode === "list" && hasActiveFilters ? (
              <p className="text-xs tabular-nums text-[#4e647b]">
                {filteredRows.length} buổi phù hợp
              </p>
            ) : null}
          </div>

          {!highlightedSessionId ? (
            <div
              role="group"
              aria-label="Chế độ xem lịch sử điểm danh"
              className="inline-flex w-full gap-1.5 rounded-xl border border-[#d6e0eb] bg-white p-1 sm:w-auto"
            >
              <button
                type="button"
                aria-pressed={viewMode === "calendar"}
                onClick={() => setViewMode("calendar")}
                className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:min-h-[40px] sm:flex-initial sm:text-sm ${
                  viewMode === "calendar"
                    ? "bg-[#e9f2fc] text-[#002855]"
                    : "text-[#4e647b] hover:bg-[#f4f6f9] hover:text-[#152a42]"
                }`}
              >
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                <span>Lịch</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:min-h-[40px] sm:flex-initial sm:text-sm ${
                  viewMode === "list"
                    ? "bg-[#e9f2fc] text-[#002855]"
                    : "text-[#4e647b] hover:bg-[#f4f6f9] hover:text-[#152a42]"
                }`}
              >
                <List className="h-4 w-4" aria-hidden="true" />
                <span>Danh sách</span>
              </button>
            </div>
          ) : null}
        </div>

        {highlightedSessionId ? (
          <div className="rounded-2xl border border-[#dce5ee] bg-white p-4 sm:p-6">
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setHighlightedSessionId(null)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-[9px] border border-[#c6d4e4] bg-white px-3.5 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Quay về danh sách lịch sử</span>
              </button>

              {highlightedEntry ? (
                <HistoryRecordCard
                  course={highlightedEntry.course}
                  session={highlightedEntry.session}
                  highlighted
                  onQuickScan={openScan}
                />
              ) : (
                <p className="rounded-xl border border-dashed border-[#bdcde1] bg-[#f5f8fc] px-4 py-8 text-center text-sm text-[#4e647b]">
                  Không tìm thấy buổi điểm danh này trong lịch sử của bạn.
                </p>
              )}
            </div>
          </div>
        ) : viewMode === "calendar" ? (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <StudentCalendarView
              sessions={allSessions}
              selectedDateKey={selectedDateKey}
              todayKey={todayKey}
              viewMonth={viewMonth}
              onSelectDate={setSelectedDateKey}
              onChangeMonth={setViewMonth}
              onGoToday={handleGoToday}
            />
            <StudentDayTimelinePanel
              selectedDateKey={selectedDateKey}
              todayKey={todayKey}
              sessions={selectedDaySessions}
              onQuickScan={openScan}
            />
          </div>
        ) : (
          <div className="rounded-2xl border border-[#dce5ee] bg-white p-4 sm:p-6">
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.2fr)]">
                <div>
                  <label htmlFor="history-search" className="mb-1.5 block text-xs font-semibold text-[#4e647b]">
                    Tìm kiếm nhanh
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
                    <input
                      id="history-search"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Tìm tên môn, mã môn, buổi..."
                      className="min-h-[44px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-base text-[#152a42] outline-none transition placeholder:text-[#627387] focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20 sm:text-sm"
                    />
                  </div>
                </div>

                <FilterDropdown
                  label="Học kỳ"
                  value={semesterFilter}
                  options={semesterOptions}
                  placeholder="Tất cả học kỳ"
                  onChange={(val) => {
                    setSemesterFilter(val);
                    setPage(1);
                  }}
                />

                <FilterDropdown
                  label="Lớp học phần"
                  value={effectiveCourseId}
                  options={courseOptions}
                  placeholder="Tất cả lớp học phần"
                  onChange={(val) => {
                    setHistoryCourseId(val);
                    setPage(1);
                  }}
                />
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-3.5">
                  <SegmentedFilter
                    label="Trạng thái"
                    value={resultFilter}
                    options={RESULT_OPTIONS}
                    onChange={(val) => {
                      setResultFilter(val);
                      setPage(1);
                    }}
                  />

                  <SegmentedFilter
                    label="Hình thức ghi nhận"
                    value={methodFilter}
                    options={METHOD_OPTIONS}
                    onChange={(val) => {
                      setMethodFilter(val);
                      setPage(1);
                    }}
                  />
                </div>

                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-xs font-semibold text-[#0759a2] transition hover:bg-[#e9f2fc]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Đặt lại bộ lọc</span>
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-4">
              {pagedRows.length > 0 ? (
                <div className="space-y-3">
                  {pagedRows.map(({ course, session }) => (
                    <HistoryRecordCard
                      key={session.id}
                      course={course}
                      session={session}
                      onQuickScan={openScan}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#bdcde1] bg-[#f5f8fc] px-4 py-10 text-center">
                  <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#4e647b] shadow-xs">
                    <History className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-[#152a42]">
                    {allSessions.length === 0
                      ? "Chưa có buổi điểm danh nào"
                      : "Không tìm thấy buổi học phù hợp"}
                  </p>
                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Xóa bộ lọc</span>
                    </button>
                  ) : null}
                </div>
              )}

              {totalPages > 1 ? (
                <nav
                  aria-label="Phân trang lịch sử"
                  className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#dce5ee] pt-4"
                >
                  <p className="text-xs tabular-nums text-[#4e647b]">
                    Trang <strong className="text-[#152a42]">{currentPage}</strong> / {totalPages}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb] disabled:opacity-50 sm:min-h-[38px]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Trước</span>
                    </button>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb] disabled:opacity-50 sm:min-h-[38px]"
                    >
                      <span>Sau</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </nav>
              ) : null}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
