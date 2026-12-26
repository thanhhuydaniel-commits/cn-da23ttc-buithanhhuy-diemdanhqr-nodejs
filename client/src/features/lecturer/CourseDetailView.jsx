import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  FileSpreadsheet,
  List,
  Play,
  RefreshCw,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "../../lib/api";
import { Modal } from "../../components/ui/Modal";
import { Alert } from "../../components/ui/Alert";
import { ImportClassModal } from "./ImportClassModal";
import { ImportExcelModal } from "./ImportExcelModal";
import { AddIndividualStudentsModal } from "./AddIndividualStudentsModal";
import { SessionCalendarView } from "./SessionCalendarView";
import { DayTimelinePanel } from "./DayTimelinePanel";
import {
  SESSION_NOTE_PRESETS,
  STATUS_BADGE_META,
  composeSessionTitle,
  coursePath,
  formatDateTime,
  formatTodayLabel,
  matchesSearch,
  parseSessionTitleAndNote,
  summarizeCourseClasses,
  toVietnamDateKey,
} from "./lecturerUtils";

const SESSION_FILTERS = [
  { value: "", label: "Tất cả" },
  { value: "OPEN", label: "Đang mở" },
  { value: "CLOSED", label: "Đã đóng" },
];

export function CourseDetailView({
  course,
  classes,
  activeTab,
  onTabChange,
  onBackHome,
  onOpenSession,
  onReloadCourses,
  onNotify,
}) {
  const [students, setStudents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [openSessionInfo, setOpenSessionInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const todayKey = useMemo(() => toVietnamDateKey(new Date()), []);
  const [historyViewMode, setHistoryViewMode] = useState("calendar"); // "calendar" | "list"
  const [selectedDateKey, setSelectedDateKey] = useState(() => toVietnamDateKey(new Date()));
  const [viewMonth, setViewMonth] = useState(() => {
    const [y, m] = toVietnamDateKey(new Date()).split("-").map(Number);
    return { year: y, month: m };
  });

  const [studentSearch, setStudentSearch] = useState("");
  const [sessionSearch, setSessionSearch] = useState("");
  const [sessionStatusFilter, setSessionStatusFilter] = useState("");

  const [openSessionModal, setOpenSessionModal] = useState(false);
  const [newSessionTitle, setNewSessionTitle] = useState("");
  const [newSessionNote, setNewSessionNote] = useState("");
  const [openingSession, setOpeningSession] = useState(false);
  const [openSessionError, setOpenSessionError] = useState("");

  const [importClassOpen, setImportClassOpen] = useState(false);
  const [importExcelOpen, setImportExcelOpen] = useState(false);
  const [addIndividualOpen, setAddIndividualOpen] = useState(false);

  const loadCourseData = useCallback(async () => {
    if (!course?.id) return;
    setLoading(true);
    setError("");
    try {
      const [studentsRes, sessionsRes] = await Promise.all([
        api.get(`${coursePath(course.id)}/students`),
        api.get(`${coursePath(course.id)}/attendance-sessions`),
      ]);
      setStudents(studentsRes.students || []);
      setOpenSessionInfo(studentsRes.openSession || null);
      setSessions(sessionsRes.attendanceSessions || []);
    } catch (err) {
      setError(err.message || "Chưa tải được dữ liệu lớp học phần.");
    } finally {
      setLoading(false);
    }
  }, [course?.id]);

  useEffect(() => {
    void loadCourseData();
  }, [loadCourseData]);

  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c.code])),
    [classes]
  );

  const openSession = useMemo(
    () => sessions.find((s) => s.status === "OPEN") || null,
    [sessions]
  );

  const filteredStudents = useMemo(
    () =>
      students.filter((s) => {
        const clsCode = s.studentClassCode || classMap.get(s.studentClassId) || "—";
        return matchesSearch([s.studentCode, s.fullName, clsCode], studentSearch);
      }),
    [classMap, studentSearch, students]
  );

  const filteredSessions = useMemo(
    () =>
      sessions.filter(
        (s) =>
          (!sessionStatusFilter || s.status === sessionStatusFilter) &&
          matchesSearch([s.title, formatDateTime(s.openedAt), formatDateTime(s.closedAt)], sessionSearch)
      ),
    [sessionSearch, sessionStatusFilter, sessions]
  );

  const selectedDaySessions = useMemo(
    () => sessions.filter((s) => toVietnamDateKey(s.openedAt) === selectedDateKey),
    [selectedDateKey, sessions]
  );

  function openNewSessionDialog() {
    setNewSessionTitle(`Buổi ${sessions.length + 1}`);
    setNewSessionNote("");
    setOpenSessionError("");
    setOpenSessionModal(true);
  }

  function handleGoToday() {
    const [y, m] = todayKey.split("-").map(Number);
    setViewMonth({ year: y, month: m });
    setSelectedDateKey(todayKey);
  }

  async function handleCreateSession(e) {
    e.preventDefault();
    const trimmed = newSessionTitle.trim();
    if (!trimmed) {
      setOpenSessionError("Hãy nhập tên buổi điểm danh.");
      return;
    }
    const finalTitle = composeSessionTitle(trimmed, newSessionNote);
    setOpeningSession(true);
    setOpenSessionError("");
    try {
      const data = await api.post(`${coursePath(course.id)}/attendance-sessions`, {
        title: finalTitle,
      });
      setOpenSessionModal(false);
      onOpenSession(data.attendanceSession.id);
    } catch (err) {
      setOpenSessionError(err.message || "Không mở được buổi điểm danh.");
    } finally {
      setOpeningSession(false);
    }
  }

  async function handleEnrollmentSuccess(msg, tone = "success") {
    onNotify(msg, tone);
    await Promise.all([onReloadCourses(), loadCourseData()]);
  }

  return (
    <div className="space-y-3.5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackHome}
            className="mb-1 inline-flex min-h-[38px] items-center gap-1.5 rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Về danh sách lớp học phần</span>
          </button>
          <h1 className="text-xl font-bold tracking-tight text-[#152a42] sm:text-2xl">
            {course.subjectName} — {course.name}
          </h1>
          <p className="text-xs font-medium text-[#152a42] sm:text-sm">
            Lớp sinh viên: {summarizeCourseClasses(course)} ·{" "}
            <span className="font-normal text-[#4e647b]">
              {course.semester}
              {course.scheduleNote ? ` · ${course.scheduleNote}` : ""}
            </span>
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadCourseData()}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-[9px] border border-[#c6d4e4] bg-white px-3.5 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          <span>Tải lại lớp</span>
        </button>
      </header>

      <Alert tone="error" message={error} onDismiss={() => setError("")} />

      <div className="flex gap-1 border-b border-[#dce5ee]" role="tablist" aria-label="Nội dung lớp học phần">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "sessions"}
          onClick={() => onTabChange("sessions")}
          className={`min-h-[44px] border-b-[2.5px] px-4 py-2 text-sm font-semibold transition ${
            activeTab === "sessions"
              ? "border-[#0288d1] text-[#002855]"
              : "border-transparent text-[#4e647b] hover:border-[#b8d0e8] hover:text-[#152a42]"
          }`}
        >
          Buổi điểm danh ({sessions.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "students"}
          onClick={() => onTabChange("students")}
          className={`min-h-[44px] border-b-[2.5px] px-4 py-2 text-sm font-semibold transition ${
            activeTab === "students"
              ? "border-[#0288d1] text-[#002855]"
              : "border-transparent text-[#4e647b] hover:border-[#b8d0e8] hover:text-[#152a42]"
          }`}
        >
          Sinh viên ({students.length})
        </button>
      </div>

      {activeTab === "sessions" ? (
        <div className="space-y-4">
          {/* Hero mở buổi điểm danh */}
          <section className="flex flex-col justify-between gap-3 rounded-xl border border-[#0b3b6e] border-l-4 border-l-[#29b6f6] bg-[#002855] p-4 text-white sm:flex-row sm:items-center sm:px-5 sm:py-4">
            <div>
              <h2 className="text-base font-bold tracking-tight sm:text-lg">Điểm danh tại lớp</h2>
              <p className="mt-0.5 text-xs text-[#c5e4fa] sm:text-sm">
                {loading
                  ? "Đang kiểm tra buổi điểm danh…"
                  : openSession
                  ? `Đang mở: ${openSession.title}`
                  : "Chưa có buổi điểm danh đang mở."}
              </p>
            </div>

            {openSession ? (
              <button
                type="button"
                onClick={() => onOpenSession(openSession.id)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#29b6f6] px-4 py-2 text-sm font-bold text-[#002244] transition hover:bg-[#5cc8fa]"
              >
                <Play className="h-4 w-4" />
                <span>Tiếp tục điểm danh</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={openNewSessionDialog}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#29b6f6] px-4 py-2 text-sm font-bold text-[#002244] transition hover:bg-[#5cc8fa] disabled:opacity-60"
              >
                <CalendarPlus className="h-4 w-4" />
                <span>Mở buổi điểm danh</span>
              </button>
            )}
          </section>

          {/* Lịch sử buổi điểm danh (Lịch tháng / Danh sách) */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#152a42] sm:text-xl">Lịch sử buổi điểm danh</h2>

              <div
                role="group"
                aria-label="Chế độ xem lịch sử buổi điểm danh"
                className="inline-flex gap-2 rounded-xl border border-[#dce5ee] bg-white p-1"
              >
                <button
                  type="button"
                  aria-pressed={historyViewMode === "calendar"}
                  onClick={() => setHistoryViewMode("calendar")}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    historyViewMode === "calendar"
                      ? "bg-[#e9f2fc] text-[#073f77]"
                      : "text-[#4e647b] hover:bg-[#f4f7fb] hover:text-[#152a42]"
                  }`}
                >
                  <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  <span>Lịch</span>
                </button>
                <button
                  type="button"
                  aria-pressed={historyViewMode === "list"}
                  onClick={() => setHistoryViewMode("list")}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    historyViewMode === "list"
                      ? "bg-[#e9f2fc] text-[#073f77]"
                      : "text-[#4e647b] hover:bg-[#f4f7fb] hover:text-[#152a42]"
                  }`}
                >
                  <List className="h-4 w-4" aria-hidden="true" />
                  <span>Danh sách</span>
                </button>
              </div>
            </div>

            {historyViewMode === "calendar" ? (
              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
                <SessionCalendarView
                  sessions={sessions}
                  selectedDateKey={selectedDateKey}
                  todayKey={todayKey}
                  viewMonth={viewMonth}
                  onSelectDate={setSelectedDateKey}
                  onChangeMonth={setViewMonth}
                  onGoToday={handleGoToday}
                />
                <DayTimelinePanel
                  selectedDateKey={selectedDateKey}
                  todayKey={todayKey}
                  sessions={selectedDaySessions}
                  hasAnyOpenSession={Boolean(openSession)}
                  loading={loading}
                  onOpenNewSession={openNewSessionDialog}
                  onOpenSession={onOpenSession}
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-[#dce5ee] bg-white p-4 sm:p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-[#152a42]">Danh sách tất cả các buổi</p>
                  <p className="text-sm tabular-nums text-[#4e647b]">
                    {filteredSessions.length} / {sessions.length} buổi
                  </p>
                </div>

                <div className="my-4 flex flex-wrap items-end justify-between gap-3">
                  <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
                    <input
                      type="search"
                      value={sessionSearch}
                      onChange={(e) => setSessionSearch(e.target.value)}
                      placeholder="Tìm tên buổi hoặc ngày mở..."
                      className="min-h-[44px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
                    />
                  </div>

                  <div className="inline-flex gap-2 rounded-xl border border-[#dce5ee] bg-[#f4f7fb] p-1">
                    {SESSION_FILTERS.map((opt) => {
                      const active = sessionStatusFilter === opt.value;
                      return (
                        <button
                          key={opt.value || "ALL"}
                          type="button"
                          onClick={() => setSessionStatusFilter(opt.value)}
                          className={`min-h-[36px] rounded-[8px] px-3 py-1 text-xs font-semibold transition ${
                            active
                              ? "bg-white text-[#073f77] shadow-xs ring-1 ring-[#b8d0e8]"
                              : "text-[#4e647b] hover:text-[#152a42]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#dce5ee]">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#f4f7fb] text-xs font-semibold text-[#4e647b]">
                      <tr>
                        <th className="px-4 py-3">Buổi điểm danh</th>
                        <th className="px-4 py-3">Ngày giờ mở</th>
                        <th className="px-4 py-3">Trạng thái</th>
                        <th className="px-4 py-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#dce5ee]">
                      {filteredSessions.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#4e647b]">
                            {loading
                              ? "Đang tải…"
                              : sessions.length
                              ? "Không có buổi phù hợp bộ lọc."
                              : "Chưa có buổi điểm danh."}
                          </td>
                        </tr>
                      ) : (
                        filteredSessions.map((session) => {
                          const meta = STATUS_BADGE_META[session.status] || STATUS_BADGE_META.CLOSED;
                          const { baseTitle, note } = parseSessionTitleAndNote(session.title);
                          return (
                            <tr key={session.id} className="hover:bg-[#f8fbff]">
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-[#152a42]">{baseTitle}</span>
                                  {note ? (
                                    <span className="rounded-md bg-[#eef4fb] px-2 py-0.5 text-xs font-semibold text-[#073f77]">
                                      {note}
                                    </span>
                                  ) : null}
                                </div>
                              </td>
                              <td className="px-4 py-3 tabular-nums text-[#4e647b]">
                                {formatDateTime(session.openedAt)}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${meta.cls}`}
                                >
                                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                  {meta.label}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => onOpenSession(session.id)}
                                  className={`min-h-[38px] rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                                    session.status === "OPEN"
                                      ? "bg-[#0759a2] text-white hover:bg-[#064985]"
                                      : "border border-[#c6d4e4] bg-white text-[#152a42] hover:bg-[#edf4fb]"
                                  }`}
                                >
                                  {session.status === "OPEN" ? "Vào điểm danh" : "Xem kết quả"}
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Tab Sinh viên */
        <section className="rounded-2xl border border-[#dce5ee] bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#152a42]">Sinh viên trong lớp học phần</h2>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setImportExcelOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[9px] bg-[#0759a2] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#064985]"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>Nhập Excel</span>
              </button>
              <button
                type="button"
                onClick={() => setAddIndividualOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[9px] border border-[#c6d4e4] bg-white px-3.5 py-2 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
              >
                <UserPlus className="h-4 w-4" />
                <span>Thêm từng sinh viên</span>
              </button>
              <button
                type="button"
                onClick={() => setImportClassOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[9px] border border-[#c6d4e4] bg-white px-3.5 py-2 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
              >
                <Users className="h-4 w-4" />
                <span>Thêm theo lớp</span>
              </button>
            </div>
          </div>

          <div className="relative my-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              type="search"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Tìm sinh viên theo MSSV, họ tên hoặc mã lớp..."
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#dce5ee]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#f4f7fb] text-xs font-semibold text-[#4e647b]">
                <tr>
                  <th className="px-4 py-3">MSSV</th>
                  <th className="px-4 py-3">Họ tên</th>
                  <th className="px-4 py-3">Lớp sinh viên</th>
                  <th className="px-4 py-3">Email</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dce5ee]">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#4e647b]">
                      {loading
                        ? "Đang tải…"
                        : students.length
                        ? "Không có sinh viên phù hợp."
                        : "Chưa có sinh viên trong học phần."}
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => (
                    <tr key={s.studentId} className="hover:bg-[#f8fbff]">
                      <td className="px-4 py-2.5 font-semibold tabular-nums text-[#152a42]">
                        {s.studentCode}
                      </td>
                      <td className="px-4 py-2.5">{s.fullName}</td>
                      <td className="px-4 py-2.5">
                        <span className="rounded-md bg-[#eef4fb] px-2 py-0.5 text-xs font-semibold text-[#002855]">
                          {s.studentClassCode || classMap.get(s.studentClassId) || "—"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[#4e647b]">{s.email}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal Mở buổi điểm danh */}
      <Modal
        open={openSessionModal}
        onClose={() => {
          if (!openingSession) setOpenSessionModal(false);
        }}
        icon={CalendarPlus}
        title="Mở buổi điểm danh"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateSession} className="space-y-4">
          <div className="rounded-xl border border-[#dce5ee] bg-[#f4f7fb] p-3 text-sm space-y-1">
            <p className="font-semibold text-[#152a42]">
              {course.subjectName} — {course.name}
            </p>
            <p className="text-xs text-[#4e647b]">
              Lớp sinh viên: {summarizeCourseClasses(course)} · {course.semester}
            </p>
            <p className="text-xs text-[#4e647b]">
              Ngày: {formatTodayLabel()}. Ngày giờ mở được ghi nhận khi bấm Mở điểm danh.
            </p>
          </div>

          <div>
            <label htmlFor="new-session-title" className="mb-1.5 block text-sm font-semibold text-[#152a42]">
              Tên buổi
            </label>
            <input
              id="new-session-title"
              type="text"
              required
              maxLength={100}
              value={newSessionTitle}
              onChange={(e) => setNewSessionTitle(e.target.value)}
              className="min-h-[44px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-2 text-sm outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="new-session-note" className="block text-sm font-semibold text-[#152a42]">
              Ghi chú / Thời điểm buổi (tùy chọn)
            </label>
            <div className="flex flex-wrap gap-2">
              {SESSION_NOTE_PRESETS.map((preset) => {
                const active = newSessionNote.trim() === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setNewSessionNote(active ? "" : preset)}
                    className={`min-h-[38px] rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? "border-[#0759a2] bg-[#e9f2fc] text-[#073f77]"
                        : "border-[#c6d4e4] bg-white text-[#4e647b] hover:bg-[#f4f7fb] hover:text-[#152a42]"
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <input
              id="new-session-note"
              type="text"
              maxLength={45}
              value={newSessionNote}
              onChange={(e) => setNewSessionNote(e.target.value)}
              placeholder="Hoặc nhập ghi chú riêng (vd: Thực hành nhóm 1)..."
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-2 text-sm outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
          </div>

          <Alert tone="error" message={openSessionError} onDismiss={() => setOpenSessionError("")} />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={openingSession}
              onClick={() => setOpenSessionModal(false)}
              className="min-h-[40px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={openingSession}
              className="min-h-[40px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064985] disabled:opacity-60"
            >
              {openingSession ? "Đang mở..." : "Mở điểm danh"}
            </button>
          </div>
        </form>
      </Modal>

      <ImportClassModal
        open={importClassOpen}
        onClose={() => setImportClassOpen(false)}
        course={course}
        classes={classes}
        enrolledStudents={students}
        openSession={openSessionInfo}
        onSuccess={handleEnrollmentSuccess}
      />

      <ImportExcelModal
        open={importExcelOpen}
        onClose={() => setImportExcelOpen(false)}
        course={course}
        onSuccess={handleEnrollmentSuccess}
      />

      <AddIndividualStudentsModal
        open={addIndividualOpen}
        onClose={() => setAddIndividualOpen(false)}
        course={course}
        enrolledStudents={students}
        openSession={openSessionInfo}
        onSuccess={handleEnrollmentSuccess}
      />
    </div>
  );
}
