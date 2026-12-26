import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Clock, Play, Plus, RefreshCw, RotateCcw, Search, Trash2, Users } from "lucide-react";
import { api } from "../../lib/api";
import { FilterDropdown } from "../student/FilterDropdown";
import {
  COURSE_STATUS_META,
  coursePath,
  formatShortSemester,
  matchesSearch,
} from "./lecturerUtils";

const MAX_VISIBLE_CLASS_TAGS = 3;

const COURSE_ACCENTS = ["border-t-[#002855]", "border-t-[#0288d1]", "border-t-[#0d7490]"];

export function LecturerCoursesView({
  courses,
  loading,
  onReload,
  onCreateCourse,
  onOpenCourse,
  onOpenSession,
  onDeleteCourse,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [semesterFilter, setSemesterFilter] = useState("");
  const [sessionInfoMap, setSessionInfoMap] = useState({});
  const [statusReloadTick, setStatusReloadTick] = useState(0);
  const fetchedIdsRef = useRef(new Set());

  const semesterOptions = useMemo(
    () =>
      [...new Set(courses.map((c) => c.semester).filter(Boolean))].map((sem) => ({
        value: sem,
        label: sem,
      })),
    [courses]
  );

  const classOptions = useMemo(() => {
    const map = new Map();
    for (const c of courses) {
      for (const sc of c.studentClasses || []) {
        map.set(sc.id, sc);
      }
    }
    return [...map.values()]
      .sort((a, b) => a.code.localeCompare(b.code, "vi"))
      .map((sc) => ({ value: sc.id, label: sc.code }));
  }, [courses]);

  const filteredCourses = useMemo(() => {
    return courses.filter((course) => {
      if (semesterFilter && course.semester !== semesterFilter) return false;
      if (
        classFilter &&
        !(course.studentClasses || []).some((sc) => sc.id === classFilter)
      ) {
        return false;
      }
      const searchTargets = [
        course.subjectCode,
        course.subjectName,
        course.name,
        course.scheduleNote,
        ...(course.studentClasses || []).flatMap((sc) => [sc.code, sc.name]),
      ];
      return matchesSearch(searchTargets, searchQuery);
    });
  }, [classFilter, courses, searchQuery, semesterFilter]);

  const displayedCourses = useMemo(() => {
    return [...filteredCourses].sort((a, b) => {
      const aOpen = sessionInfoMap[a.id]?.status === "OPEN" ? 1 : 0;
      const bOpen = sessionInfoMap[b.id]?.status === "OPEN" ? 1 : 0;
      return bOpen - aOpen;
    });
  }, [filteredCourses, sessionInfoMap]);

  const hasActiveFilters = Boolean(searchQuery.trim() || classFilter || semesterFilter);

  function resetFilters() {
    setSearchQuery("");
    setClassFilter("");
    setSemesterFilter("");
  }

  useEffect(() => {
    let cancelled = false;
    const idsToFetch = filteredCourses
      .map((c) => c.id)
      .filter((id) => !fetchedIdsRef.current.has(id));

    if (idsToFetch.length === 0) return;

    const pendingInThisEffect = new Set(idsToFetch);
    for (const id of idsToFetch) {
      fetchedIdsRef.current.add(id);
    }

    setSessionInfoMap((prev) => {
      const next = { ...prev };
      for (const id of idsToFetch) {
        if (!next[id]) next[id] = { status: "LOADING", openSessionId: null };
      }
      return next;
    });

    async function fetchBatch() {
      const queue = [...idsToFetch];
      const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
        while (queue.length > 0 && !cancelled) {
          const id = queue.shift();
          try {
            const data = await api.get(`${coursePath(id)}/attendance-sessions`);
            const sessions = data.attendanceSessions || [];
            const openItem = sessions.find((s) => s.status === "OPEN");
            const nextInfo = {
              status: openItem ? "OPEN" : sessions.length > 0 ? "CLOSED" : "EMPTY",
              openSessionId: openItem?.id || null,
            };
            if (!cancelled) {
              pendingInThisEffect.delete(id);
              setSessionInfoMap((prev) => ({ ...prev, [id]: nextInfo }));
            }
          } catch {
            if (!cancelled) {
              pendingInThisEffect.delete(id);
              fetchedIdsRef.current.delete(id);
              setSessionInfoMap((prev) => ({
                ...prev,
                [id]: { status: "ERROR", openSessionId: null },
              }));
            }
          }
        }
      });
      await Promise.all(workers);
    }

    void fetchBatch();

    return () => {
      cancelled = true;
      for (const id of pendingInThisEffect) {
        fetchedIdsRef.current.delete(id);
      }
    };
  }, [filteredCourses, statusReloadTick]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-[#002855] sm:text-[1.75rem]">
          Lớp học phần của tôi
        </h1>

        <button
          type="button"
          onClick={onCreateCourse}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0288d1] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0277bd]"
        >
          <Plus className="h-4 w-4" />
          <span>Tạo lớp học phần</span>
        </button>
      </header>

      <section className="rounded-xl border border-[#d6e0eb] bg-white p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <label htmlFor="lecturer-course-search" className="mb-1.5 block text-xs font-semibold text-[#4e647b]">
              Tìm lớp học phần
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
              <input
                id="lecturer-course-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tên môn, mã môn, lớp hoặc lịch học..."
                className="min-h-[44px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm text-[#152a42] outline-none placeholder:text-[#627387] focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
              />
            </div>
          </div>

          <FilterDropdown
            label="Lớp sinh viên"
            value={classFilter}
            options={classOptions}
            placeholder="Tất cả lớp"
            onChange={setClassFilter}
          />

          <FilterDropdown
            label="Học kỳ"
            value={semesterFilter}
            options={semesterOptions}
            placeholder="Tất cả học kỳ"
            onChange={setSemesterFilter}
          />
        </div>

        <div className="my-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="text-sm tabular-nums text-[#4e647b]">
              {loading
                ? "Đang tải danh sách lớp học phần…"
                : `${displayedCourses.length} / ${courses.length} lớp học phần`}
            </p>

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

          <button
            type="button"
            disabled={loading}
            onClick={() => {
              fetchedIdsRef.current.clear();
              setSessionInfoMap({});
              setStatusReloadTick((t) => t + 1);
              onReload();
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Tải lại danh sách</span>
          </button>
        </div>

        {loading && courses.length === 0 ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-52 animate-pulse rounded-xl bg-slate-200/70" />
            ))}
          </div>
        ) : displayedCourses.length > 0 ? (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {displayedCourses.map((course, idx) => {
              const info = sessionInfoMap[course.id];
              const statusKey = info?.status || "UNKNOWN";
              const openSessionId = info?.openSessionId || null;
              const statusMeta = COURSE_STATUS_META[statusKey] || COURSE_STATUS_META.UNKNOWN;
              const scList = course.studentClasses || [];
              const visibleClasses = scList.slice(0, MAX_VISIBLE_CLASS_TAGS);
              const extraClasses = scList.slice(MAX_VISIBLE_CLASS_TAGS);

              return (
                <article
                  key={course.id}
                  className={`flex h-full flex-col gap-3 rounded-xl border border-[#d6e0eb] border-t-[4px] ${
                    COURSE_ACCENTS[idx % COURSE_ACCENTS.length]
                  } bg-white p-4 transition hover:border-[#9fb6cf] sm:p-5`}
                >
                  <header className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        title={course.semester}
                        className="rounded-md bg-[#eef4fb] px-2 py-0.5 text-xs font-semibold text-[#002855]"
                      >
                        {formatShortSemester(course.semester)}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${statusMeta.cls}`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                        <span>{statusMeta.label}</span>
                      </span>
                    </div>

                    <div>
                      <h2 className="text-[16.5px] font-bold leading-snug text-[#152a42]">
                        {course.subjectName}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        {course.subjectCode ? (
                          <span className="font-medium tabular-nums text-[#4e647b]">
                            {course.subjectCode}
                          </span>
                        ) : null}
                        <span className="rounded bg-[#f0f5fb] px-2 py-0.5 font-semibold text-[#073f77]">
                          {course.name}
                        </span>
                      </div>
                    </div>
                  </header>

                  <div className="space-y-2 border-t border-[#eef3f8] pt-3 text-xs">
                    <div className="flex items-start gap-2">
                      <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4e647b]" aria-hidden="true" />
                      <div className="flex flex-wrap gap-1.5">
                        {visibleClasses.length > 0 ? (
                          <>
                            {visibleClasses.map((sc) => (
                              <span
                                key={sc.id}
                                title={sc.name}
                                className="rounded-md bg-[#eef4fb] px-2 py-0.5 font-semibold text-[#002855]"
                              >
                                {sc.code}
                              </span>
                            ))}
                            {extraClasses.length > 0 ? (
                              <span
                                title={extraClasses.map((sc) => `${sc.code} (${sc.name})`).join(", ")}
                                className="rounded-md border border-[#c6d4e4] bg-[#f4f7fb] px-2 py-0.5 font-semibold text-[#4e647b]"
                              >
                                +{extraClasses.length} lớp
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-[#4e647b]">Chưa thêm lớp sinh viên</span>
                        )}
                      </div>
                    </div>

                    {course.scheduleNote ? (
                      <div className="flex items-center gap-2 text-[#4e647b]">
                        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate" title={course.scheduleNote}>
                          {course.scheduleNote}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-auto flex items-center gap-2 pt-1">
                    {openSessionId && onOpenSession ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenSession(course.id, openSessionId)}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-[#126344] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#0e4f36] sm:text-sm"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Vào điểm danh</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenCourse(course.id, "sessions")}
                          className="inline-flex min-h-[42px] items-center justify-center rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-2 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
                        >
                          Chi tiết
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenCourse(course.id, "sessions")}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-[#0759a2] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#064985]"
                      >
                        <span>Vào học phần</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteCourse(course)}
                      aria-label={`Xóa ${course.subjectName} ${course.name}`}
                      className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-[9px] border border-rose-200 bg-white px-3 py-2 text-rose-600 transition hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#bdcde1] bg-[#f5f8fc] px-4 py-10 text-center">
            <p className="text-sm text-[#4e647b]">
              {courses.length
                ? "Không có lớp phù hợp với tìm kiếm và bộ lọc."
                : "Bạn chưa có lớp học phần. Bấm Tạo lớp học phần để bắt đầu."}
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
