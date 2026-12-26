import { useMemo, useState } from "react";
import { CheckCircle2, Clock, QrCode, RefreshCw, RotateCcw, Search, User } from "lucide-react";
import { useStudent } from "../../context/StudentContext";
import { FilterDropdown } from "./FilterDropdown";
import { ResultBadge } from "./ResultBadge";
import { foldVietnamese, formatDateTime, formatShortSemester } from "./studentUtils";

const COURSE_ACCENTS = ["border-t-[#002855]", "border-t-[#0288d1]", "border-t-[#0d7490]"];

function AttendanceHero({ openSessions, onScan, onRefresh, refreshing }) {
  if (openSessions.length === 0) {
    return (
      <section
        aria-label="Trạng thái buổi điểm danh"
        className="mb-3.5 flex flex-col justify-between gap-2.5 rounded-xl border border-[#d6e0eb] border-l-4 border-l-[#0288d1] bg-white px-4 py-3 sm:mb-4 sm:flex-row sm:items-center sm:px-5"
      >
        <div className="flex items-center gap-2.5">
          <QrCode className="h-5 w-5 shrink-0 text-[#0288d1]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#152a42]">
            Hiện chưa có buổi điểm danh đang mở
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#c6d4e4] bg-[#f4f6f9] px-3.5 py-2 text-xs font-semibold text-[#002855] transition hover:bg-[#e9f2fc] disabled:opacity-60 sm:min-h-[38px] sm:w-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#0288d1] ${refreshing ? "animate-spin" : ""}`} />
          <span>Kiểm tra lại</span>
        </button>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="attendance-hero-title"
      className="mb-4 overflow-hidden rounded-xl border border-[#0b3b6e] bg-[#002855] text-white shadow-[0_6px_20px_rgba(0,40,85,0.14)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/12 bg-[#0288d1]/18 px-4 py-2.5 sm:px-5">
        <h2
          id="attendance-hero-title"
          className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#b8e6ff]"
        >
          <span className="h-2 w-2 rounded-full bg-[#4ade80]" aria-hidden="true" />
          <span>Buổi đang mở ({openSessions.length})</span>
        </h2>
      </div>

      <div className="divide-y divide-white/12 px-4 sm:px-5">
        {openSessions.map(({ course, session }) => (
          <div
            key={session.id}
            className="flex flex-col items-start justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
          >
            <div className="min-w-0">
              <h3 className="text-[16px] font-bold leading-snug text-white">
                {course.subjectName} — {course.name}
              </h3>
              <p className="mt-0.5 text-xs text-[#c5e4fa]">
                {session.title} · Mở lúc {formatDateTime(session.openedAt)}
              </p>
            </div>
            {session.result === "PRESENT" ? (
              <ResultBadge result={session.result} />
            ) : (
              <button
                type="button"
                onClick={() => onScan(session.id)}
                className="inline-flex min-h-[48px] w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#29b6f6] px-5 py-2.5 text-sm font-bold text-[#002244] transition hover:bg-[#5cc8fa] active:scale-[0.98] sm:min-h-[44px] sm:w-auto"
              >
                <QrCode className="h-4 w-4 shrink-0" />
                <span>Quét QR điểm danh</span>
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function StudentStats({ summary }) {
  const items = [
    { label: "Lớp học phần", value: summary?.courses ?? 0, valueClass: "text-[#002855]", barClass: "bg-[#002855]" },
    { label: "Buổi đang mở", value: summary?.open ?? 0, valueClass: "text-[#0288d1]", barClass: "bg-[#0288d1]" },
    { label: "Có mặt", value: summary?.present ?? 0, valueClass: "text-[#126344]", barClass: "bg-[#126344]" },
    { label: "Vắng", value: summary?.absent ?? 0, valueClass: "text-[#9a303d]", barClass: "bg-[#9a303d]" },
  ];

  return (
    <div
      className="mb-4 grid grid-cols-2 overflow-hidden rounded-xl border border-[#d6e0eb] bg-white lg:grid-cols-4"
      aria-label="Tổng quan điểm danh"
    >
      {items.map((item, idx) => (
        <div
          key={item.label}
          className={`px-4 py-3 sm:px-5 sm:py-3.5 ${
            idx % 2 === 1 ? "border-l border-[#e6eef7]" : ""
          } ${idx >= 2 ? "border-t border-[#e6eef7] lg:border-t-0" : ""} ${
            idx > 0 ? "lg:border-l lg:border-[#e6eef7]" : ""
          }`}
        >
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${item.barClass}`} aria-hidden="true" />
            <span className="text-[12.5px] font-semibold text-[#4e647b] sm:text-[13.5px]">
              {item.label}
            </span>
          </div>
          <strong
            className={`mt-1 block text-[26px] font-bold leading-none tabular-nums sm:text-[30px] ${item.valueClass}`}
          >
            {item.value}
          </strong>
        </div>
      ))}
    </div>
  );
}

function CourseCard({ course, accentClass, onScan, onHistory }) {
  const openSession = course.sessions.find((s) => s.status === "OPEN");
  const presentCount = course.sessions.filter((s) => s.result === "PRESENT").length;
  const attendanceText = course.sessions.length
    ? `Có mặt ${presentCount} / ${course.sessions.length} buổi`
    : "Chưa có buổi điểm danh";

  return (
    <article
      className={`flex h-full flex-col gap-3 rounded-xl border border-[#d6e0eb] border-t-[4px] ${accentClass} bg-white p-4 transition hover:border-[#9fb6cf] sm:p-5`}
    >
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            title={course.semester}
            className="rounded-md bg-[#eef4fb] px-2 py-0.5 text-xs font-semibold text-[#002855]"
          >
            {formatShortSemester(course.semester)}
          </span>
          {openSession ? <ResultBadge result={openSession.result} /> : null}
        </div>

        <div>
          <h3 className="text-[16.5px] font-bold leading-snug text-[#152a42]">
            {course.subjectName}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            {course.subjectCode ? (
              <span className="font-medium tabular-nums text-[#4e647b]">{course.subjectCode}</span>
            ) : null}
            <span className="rounded bg-[#f0f5fb] px-2 py-0.5 font-semibold text-[#073f77]">
              {course.name}
            </span>
          </div>
        </div>
      </header>

      <div className="space-y-1.5 border-t border-[#eef3f8] pt-2.5 text-xs text-[#4e647b]">
        <p className="flex items-center gap-2 text-[#152a42]">
          <User className="h-3.5 w-3.5 shrink-0 text-[#4e647b]" aria-hidden="true" />
          <span className="font-medium">GV: {course.lecturerName}</span>
        </p>
        {course.scheduleNote ? (
          <p className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate" title={course.scheduleNote}>
              {course.scheduleNote}
            </span>
          </p>
        ) : null}
        <p className="flex items-center gap-2">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#126344]" aria-hidden="true" />
          <span>{attendanceText}</span>
        </p>
      </div>

      {!openSession && course.hasPendingOpenSession ? (
        <p className="rounded-lg bg-[#eaf2fb] px-2.5 py-2 text-xs text-[#214876]">
          Bạn tham gia từ buổi sau. Nếu cần điểm danh buổi đang mở, hãy liên hệ giảng viên.
        </p>
      ) : null}

      <div className="mt-auto flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
        {openSession && openSession.result !== "PRESENT" ? (
          <button
            type="button"
            onClick={() => onScan(openSession.id)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0288d1] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#0277bd] active:scale-[0.98] sm:flex-1"
          >
            <QrCode className="h-4 w-4 shrink-0" />
            <span>Quét QR</span>
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => onHistory(course.id)}
          className={`inline-flex min-h-[44px] w-full items-center justify-center whitespace-nowrap rounded-lg border border-[#c6d4e4] bg-white px-3.5 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb] sm:w-auto ${
            openSession && openSession.result !== "PRESENT" ? "" : "sm:flex-1"
          }`}
        >
          Xem lịch sử
        </button>
      </div>
    </article>
  );
}

export function StudentHomeView() {
  const { overview, refreshing, loadOverview, openScan, openCourseHistory } = useStudent();
  const [searchQuery, setSearchQuery] = useState("");
  const [semesterFilter, setSemesterFilter] = useState("");

  const courses = overview?.courses || [];
  const summary = overview?.summary;

  const semesterOptions = useMemo(
    () =>
      [...new Set(courses.map((c) => c.semester).filter(Boolean))].map((sem) => ({
        value: sem,
        label: sem,
      })),
    [courses]
  );

  const openSessions = useMemo(
    () =>
      courses.flatMap((course) =>
        course.sessions
          .filter((session) => session.status === "OPEN")
          .map((session) => ({ course, session }))
      ),
    [courses]
  );

  const filteredCourses = useMemo(() => {
    const foldedQuery = foldVietnamese(searchQuery.trim());
    return courses.filter((course) => {
      if (semesterFilter && course.semester !== semesterFilter) return false;
      if (!foldedQuery) return true;
      const haystack = foldVietnamese(
        `${course.subjectCode} ${course.subjectName} ${course.name} ${course.lecturerName} ${course.scheduleNote}`
      );
      return haystack.includes(foldedQuery);
    });
  }, [courses, searchQuery, semesterFilter]);

  const hasActiveFilters = Boolean(searchQuery.trim() || semesterFilter);

  function resetFilters() {
    setSearchQuery("");
    setSemesterFilter("");
  }

  return (
    <div>
      <AttendanceHero
        openSessions={openSessions}
        onScan={openScan}
        onRefresh={() => loadOverview()}
        refreshing={refreshing}
      />

      <StudentStats summary={summary} />

      <section aria-labelledby="courses-title" className="rounded-xl border border-[#d6e0eb] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="courses-title" className="text-base font-bold tracking-tight text-[#002855] sm:text-lg">
            Lớp học phần của tôi ({filteredCourses.length})
          </h2>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#c6d4e4] bg-white px-3 py-1.5 text-xs font-semibold text-[#0288d1] transition hover:bg-[#e9f2fc]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Đặt lại bộ lọc</span>
            </button>
          ) : null}
        </div>

        <div className="my-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div>
            <label htmlFor="course-search" className="mb-1.5 block text-xs font-semibold text-[#4e647b]">
              Tìm lớp học phần
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
              <input
                id="course-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên môn, mã môn hoặc GV..."
                className="min-h-[44px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-base text-[#152a42] outline-none transition placeholder:text-[#627387] focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20 sm:text-sm"
              />
            </div>
          </div>

          <FilterDropdown
            label="Học kỳ"
            value={semesterFilter}
            options={semesterOptions}
            placeholder="Tất cả học kỳ"
            onChange={setSemesterFilter}
          />
        </div>

        {filteredCourses.length > 0 ? (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {filteredCourses.map((course, index) => (
              <CourseCard
                key={course.id}
                course={course}
                accentClass={COURSE_ACCENTS[index % COURSE_ACCENTS.length]}
                onScan={openScan}
                onHistory={openCourseHistory}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#bdcde1] bg-[#f5f8fc] px-4 py-8 text-center">
            <p className="text-sm text-[#4e647b]">
              {courses.length > 0
                ? "Không có lớp phù hợp bộ lọc."
                : "Bạn chưa được thêm vào lớp học phần. Hãy liên hệ giảng viên để được thêm vào lớp."}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-xs font-semibold text-[#0759a2] transition hover:bg-[#e9f2fc]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Đặt lại bộ lọc</span>
              </button>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
