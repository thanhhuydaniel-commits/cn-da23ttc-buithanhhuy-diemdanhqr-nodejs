import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Maximize2,
  PowerOff,
  RefreshCw,
  Search,
  UserCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { Modal } from "../../components/ui/Modal";
import { Alert } from "../../components/ui/Alert";
import { ImportExcelModal } from "./ImportExcelModal";
import {
  MANUAL_REASON_PRESETS,
  STATUS_BADGE_META,
  formatDateTime,
  formatRosterTime,
  matchesSearch,
  sessionPath,
} from "./lecturerUtils";

export function AttendanceSessionView({
  course,
  sessionId,
  onBackToSessions,
  onNotify,
  onReloadCourses,
}) {
  const { refreshUser } = useAuth();
  const [roster, setRoster] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Socket & QR state
  const [wantQr, setWantQr] = useState(true);
  const [qrState, setQrState] = useState(null); // { data, receivedAt }
  const [qrPlaceholder, setQrPlaceholder] = useState("Đang chuẩn bị mã QR…");
  const [countdownMs, setCountdownMs] = useState(0);
  const [connStatus, setConnStatus] = useState({ tone: "info", text: "Chưa kết nối trực tiếp." });
  const [presentationOpen, setPresentationOpen] = useState(false);

  // Roster filters
  const [rosterSearch, setRosterSearch] = useState("");
  const [rosterFilter, setRosterFilter] = useState("");

  // Modals
  const [manualStudent, setManualStudent] = useState(null);
  const [manualNote, setManualNote] = useState("");
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualError, setManualError] = useState("");

  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closingSession, setClosingSession] = useState(false);
  const [closeError, setCloseError] = useState("");

  const [excelOpen, setExcelOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const socketRef = useRef(null);
  const wantQrRef = useRef(true);
  const mountedRef = useRef(true);
  const presentationStageRef = useRef(null);

  useEffect(() => {
    wantQrRef.current = wantQr;
  }, [wantQr]);

  const basePath = sessionPath(course.id, sessionId);
  const session = roster?.attendanceSession;
  const isOpen = session?.status === "OPEN";
  const isClosed = session?.status === "CLOSED";

  const stopSocket = useCallback(() => {
    const s = socketRef.current;
    socketRef.current = null;
    if (s) {
      s.removeAllListeners();
      s.disconnect();
    }
  }, []);

  const loadRoster = useCallback(async () => {
    try {
      const data = await api.get(`${basePath}/records`);
      if (!mountedRef.current) return;
      setRoster(data);
      setError("");
      if (data.attendanceSession?.status === "CLOSED") {
        stopSocket();
        setWantQr(false);
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err.message || "Chưa tải được danh sách điểm danh.");
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [basePath, stopSocket]);

  const connectSocket = useCallback(async () => {
    stopSocket();
    setQrState(null);
    setQrPlaceholder(wantQrRef.current ? "Đang kết nối và chờ QR mới…" : "QR đang được ẩn trên trang này.");
    setConnStatus({ tone: "info", text: "Đang kết nối trực tiếp…" });

    try {
      const { io } = await import("socket.io-client");
      if (!mountedRef.current) return;

      const socket = io({ autoConnect: false, reconnection: false, timeout: 10000 });
      socketRef.current = socket;

      const isActive = () => mountedRef.current && socketRef.current === socket;

      socket.on("connect", () => {
        if (!isActive()) return;
        socket.timeout(12000).emit(
          "attendance:join",
          { courseSectionId: course.id, attendanceSessionId: sessionId },
          (err, result) => {
            if (!isActive()) return;
            if (err || !result?.ok) {
              const msg = err
                ? "Chưa nhận được phản hồi. Bấm Kết nối lại để thử."
                : result.message;
              stopSocket();
              setQrState(null);
              setQrPlaceholder(msg);
              setConnStatus({ tone: "error", text: msg });
              if (result?.code === 401 || result?.code === 403) {
                void refreshUser();
              } else {
                void loadRoster();
              }
              return;
            }
            setConnStatus({ tone: "success", text: "Đang cập nhật trực tiếp" });
            void loadRoster();
          }
        );
      });

      socket.on("attendance:qr", (data) => {
        if (!isActive() || String(data.attendanceSessionId) !== sessionId) return;
        if (!wantQrRef.current) return;

        const receivedAt = performance.now();
        const img = new Image();
        img.onload = () => {
          if (!isActive() || !wantQrRef.current) return;
          const rem = data.expiresAt - data.serverTime - (performance.now() - receivedAt);
          if (rem <= 0) return;
          setQrState({ data, receivedAt });
          setCountdownMs(rem);
        };
        img.src = data.imageDataUrl;
      });

      socket.on("attendance:records-changed", (data) => {
        if (!isActive() || String(data.attendanceSessionId) !== sessionId) return;
        void loadRoster();
      });

      socket.on("attendance:closed", (data) => {
        if (!isActive() || String(data.attendanceSessionId) !== sessionId) return;
        stopSocket();
        setWantQr(false);
        setQrState(null);
        setQrPlaceholder("Buổi đã đóng. Không còn mã QR để quét.");
        setConnStatus({ tone: "info", text: "Buổi đã đóng." });
        void loadRoster();
      });

      socket.on("attendance:error", (data) => {
        if (!isActive()) return;
        setQrState(null);
        setQrPlaceholder(data.message);
        setConnStatus({ tone: "error", text: data.message });
      });

      socket.on("auth:error", (data) => {
        if (!isActive()) return;
        stopSocket();
        if (data.code === 401 || data.code === 403) {
          void refreshUser();
        } else {
          setQrState(null);
          setQrPlaceholder(data.message);
          setConnStatus({ tone: "error", text: data.message });
        }
      });

      socket.on("connect_error", (err) => {
        if (!isActive()) return;
        const code = err.data?.code;
        stopSocket();
        if (code === 401 || code === 403) {
          void refreshUser();
        } else {
          setQrState(null);
          setQrPlaceholder("Chưa kết nối được QR. Bấm Kết nối lại.");
          setConnStatus({ tone: "error", text: "Mất kết nối trực tiếp. Danh sách vẫn tự cập nhật." });
        }
      });

      socket.on("disconnect", () => {
        if (!isActive()) return;
        setQrState(null);
        setQrPlaceholder("Kết nối trực tiếp đã ngắt.");
        setConnStatus({
          tone: "error",
          text: "Mất kết nối trực tiếp. Bạn có thể kết nối lại hoặc tải danh sách.",
        });
      });

      socket.connect();
    } catch {
      if (mountedRef.current) {
        setConnStatus({ tone: "error", text: "Chưa tải được kết nối trực tiếp. Hãy tải lại trang." });
      }
    }
  }, [course.id, loadRoster, refreshUser, sessionId, stopSocket]);

  useEffect(() => {
    mountedRef.current = true;
    void loadRoster();

    return () => {
      mountedRef.current = false;
      stopSocket();
    };
  }, [loadRoster, stopSocket]);

  useEffect(() => {
    if (isOpen) {
      void connectSocket();
    } else if (isClosed) {
      stopSocket();
      setQrState(null);
      setQrPlaceholder("Buổi đã đóng. Không còn mã QR để quét.");
      setConnStatus({ tone: "info", text: "Buổi đã đóng." });
    }
  }, [connectSocket, isClosed, isOpen, stopSocket]);

  // 250ms QR countdown ticker
  useEffect(() => {
    if (!qrState) {
      setCountdownMs(0);
      return;
    }
    const timer = window.setInterval(() => {
      const rem =
        qrState.data.expiresAt - qrState.data.serverTime - (performance.now() - qrState.receivedAt);
      if (rem <= 0) {
        setQrState(null);
        setQrPlaceholder("Đang chờ QR mới…");
        setCountdownMs(0);
      } else {
        setCountdownMs(rem);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [qrState]);

  // 15s fallback polling + visibilitychange sync
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (!document.hidden) void loadRoster();
    }, 15000);

    const onVisibility = () => {
      if (document.hidden) {
        setQrState(null);
        setQrPlaceholder("QR tạm ẩn khi rời trang.");
      } else {
        void loadRoster();
        if (isOpen && wantQrRef.current && !socketRef.current?.connected) {
          void connectSocket();
        }
      }
    };

    const onPageHide = () => stopSocket();

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [connectSocket, isOpen, loadRoster, stopSocket]);

  function toggleQrVisibility() {
    if (!isOpen) return;
    const next = !wantQr;
    setWantQr(next);
    setQrState(null);
    setQrPlaceholder(next ? "Đang chờ QR mới…" : "QR đang được ẩn. Buổi điểm danh vẫn mở.");
    if (next && !socketRef.current?.connected) {
      void connectSocket();
    }
  }

  async function handleCopyPayload() {
    if (!qrState || countdownMs <= 0) return;
    const payloadStr = JSON.stringify({
      type: "attendance",
      version: 1,
      attendanceSessionId: qrState.data.attendanceSessionId,
      token: qrState.data.token,
    });
    try {
      await navigator.clipboard.writeText(payloadStr);
      onNotify("Đã sao chép dữ liệu QR đang có hiệu lực.");
    } catch {
      onNotify("Không tự động sao chép được. Hãy chọn và bấm Ctrl+C.", "error");
    }
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    const note = manualNote.trim();
    if (!manualStudent || !note || note.length > 300 || manualSubmitting) {
      setManualError("Lý do phải có từ 1 đến 300 ký tự.");
      return;
    }
    setManualSubmitting(true);
    setManualError("");

    try {
      const data = await api.post(`${basePath}/records/manual`, {
        studentId: manualStudent.studentId,
        note,
      });
      setManualStudent(null);
      setManualNote("");
      await loadRoster();
      onNotify(data.message || "Đã ghi nhận có mặt thủ công.");
    } catch (err) {
      setManualError(err.message || "Không ghi nhận được.");
    } finally {
      setManualSubmitting(false);
    }
  }

  async function handleCloseSession() {
    if (closingSession) return;
    setClosingSession(true);
    setCloseError("");
    try {
      const data = await api.patch(`${basePath}/close`, {});
      setCloseModalOpen(false);
      setPresentationOpen(false);
      stopSocket();
      setWantQr(false);
      await loadRoster();
      onNotify(data.message || "Đã kết thúc buổi điểm danh.");
    } catch (err) {
      setCloseError(err.message || "Không kết thúc được buổi điểm danh.");
    } finally {
      setClosingSession(false);
    }
  }

  async function handleExportExcel() {
    if (exporting || !roster) return;
    setExporting(true);
    try {
      const res = await fetch(`${basePath}/export.xlsx`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "Không xuất được Excel.");
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || "DiemDanh.xlsx";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotify(`Đã tải file ${filename}`);
    } catch (err) {
      onNotify(err.message || "Không xuất được Excel.", "error");
    } finally {
      setExporting(false);
    }
  }

  const sessionClasses = useMemo(() => {
    if (!roster?.students) return "Đang tải danh sách lớp của buổi…";
    const codes = [...new Set(roster.students.map((s) => s.studentClassCode).filter(Boolean))].sort(
      (a, b) => a.localeCompare(b, "vi")
    );
    return codes.join(", ") || "Chưa có lớp sinh viên trong buổi";
  }, [roster]);

  const filteredRoster = useMemo(() => {
    const list = roster?.students || [];
    return list.filter((s) => {
      if (!matchesSearch([s.studentCode, s.fullName, s.studentClassCode], rosterSearch)) {
        return false;
      }
      if (!rosterFilter) return true;
      if (rosterFilter === "MISSING") return s.status !== "PRESENT";
      return s.status === rosterFilter;
    });
  }, [roster, rosterFilter, rosterSearch]);

  const qrPayloadJson = qrState
    ? JSON.stringify({
        type: "attendance",
        version: 1,
        attendanceSessionId: qrState.data.attendanceSessionId,
        token: qrState.data.token,
      })
    : "";

  const secondsLeft = Math.ceil(countdownMs / 1000);
  const statusMeta = STATUS_BADGE_META[session?.status] || STATUS_BADGE_META.OPEN;

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackToSessions}
            className="mb-1.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Về danh sách buổi</span>
          </button>
          <p className="text-sm font-semibold text-[#0759a2]">
            {course.subjectName} — {course.name}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#152a42] sm:text-[1.8rem]">
            {session?.title || "Buổi điểm danh"}
          </h1>
          <p className="text-sm font-medium text-[#152a42]">Lớp sinh viên: {sessionClasses}</p>
        </div>

        {session ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${statusMeta.cls}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {statusMeta.label}
          </span>
        ) : null}
      </header>

      <Alert tone="error" message={error} onDismiss={() => setError("")} />

      {/* 3 KPI Summary Strip */}
      <div
        className="grid grid-cols-3 divide-x divide-[#e6eef7] overflow-hidden rounded-xl border border-[#d6e0eb] bg-white"
        aria-label="Tổng quan điểm danh của buổi"
      >
        <div className="px-3 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#002855]" aria-hidden="true" />
            <span className="whitespace-nowrap text-[12.5px] font-semibold text-[#4e647b] sm:text-[14px]">
              <span className="sm:hidden">Tổng SV</span>
              <span className="hidden sm:inline">Tổng sinh viên</span>
            </span>
          </div>
          <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums text-[#002855] sm:text-[32px]">
            {roster?.summary?.totalStudents ?? "—"}
          </strong>
        </div>

        <div className="px-3 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#126344]" aria-hidden="true" />
            <span className="whitespace-nowrap text-[12.5px] font-semibold text-[#4e647b] sm:text-[14px]">
              Có mặt
            </span>
          </div>
          <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums text-[#126344] sm:text-[32px]">
            {roster?.summary?.presentCount ?? "—"}
          </strong>
        </div>

        <div className="px-3 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#9a303d]" aria-hidden="true" />
            <span className="whitespace-nowrap text-[12.5px] font-semibold text-[#4e647b] sm:text-[14px]">
              {isClosed ? (
                "Vắng"
              ) : (
                <>
                  <span className="sm:hidden">Chưa quét</span>
                  <span className="hidden sm:inline">Chưa điểm danh</span>
                </>
              )}
            </span>
          </div>
          <strong className="mt-1 block text-[26px] font-bold leading-none tabular-nums text-[#9a303d] sm:text-[32px]">
            {roster?.summary?.notRecordedCount ?? "—"}
          </strong>
        </div>
      </div>

      {/* Main Grid: QR Card (when OPEN) + Roster Card */}
      <div className={`grid items-start gap-5 ${isOpen ? "lg:grid-cols-[330px_minmax(0,1fr)]" : "grid-cols-1"}`}>
        {isOpen ? (
          <div className="min-w-0 space-y-4 lg:sticky lg:top-4">
            <section className="overflow-hidden rounded-xl border border-[#d6e0eb] border-t-4 border-t-[#0288d1] bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#002855] sm:text-lg">Mã QR điểm danh</h2>
                <span className="rounded-md bg-[#eef4fb] px-2 py-0.5 text-xs font-bold tabular-nums text-[#0288d1]">
                  5 giây
                </span>
              </div>

              <div className="mt-3.5 mx-auto flex aspect-square w-full max-w-[290px] items-center justify-center overflow-hidden rounded-xl border-2 border-[#002855]/20 bg-white p-3">
                {qrState && wantQr ? (
                  <img
                    src={qrState.data.imageDataUrl}
                    alt="Mã QR điểm danh đang có hiệu lực"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <p className="px-3 text-center text-sm font-medium text-[#4e647b]">{qrPlaceholder}</p>
                )}
              </div>

              <div className="mt-3 space-y-2">
                <p className="min-h-[22px] text-center text-sm font-bold tabular-nums text-[#002855]">
                  {qrState && secondsLeft > 0 ? `Tự đổi mã sau ${secondsLeft} giây` : ""}
                </p>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e6eef7]">
                  <div
                    className="h-full rounded-full bg-[#0288d1] transition-all duration-200"
                    style={{
                      width: `${
                        qrState && countdownMs > 0
                          ? Math.min(100, Math.max(0, (countdownMs / 5000) * 100))
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    if (wantQr && !socketRef.current?.connected) void connectSocket();
                    setPresentationOpen(true);
                  }}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0288d1] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#0277bd]"
                >
                  <Maximize2 className="h-4 w-4 shrink-0" />
                  <span>Trình chiếu QR</span>
                </button>
                <button
                  type="button"
                  onClick={toggleQrVisibility}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#c6d4e4] bg-white px-3 py-2 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
                >
                  {wantQr ? <EyeOff className="h-4 w-4 shrink-0" /> : <Eye className="h-4 w-4 shrink-0" />}
                  <span>{wantQr ? "Ẩn QR" : "Hiện QR"}</span>
                </button>
              </div>

              <details className="mt-3.5 border-t border-[#e6eef7] pt-2.5">
                <summary className="cursor-pointer text-xs font-semibold text-[#4e647b] hover:text-[#002855]">
                  Dữ liệu QR (dùng để kiểm thử)
                </summary>
                <div className="mt-2 space-y-2">
                  <textarea
                    rows={3}
                    readOnly
                    value={qrPayloadJson}
                    aria-label="Dữ liệu QR hiện tại"
                    className="w-full rounded-lg border border-[#c6d4e4] bg-[#f4f6f9] p-2 text-xs text-[#152a42]"
                  />
                  <button
                    type="button"
                    disabled={!qrState || countdownMs <= 0}
                    onClick={() => void handleCopyPayload()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#c6d4e4] bg-white px-3 py-1.5 text-xs font-semibold text-[#152a42] hover:bg-[#edf4fb] disabled:opacity-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Sao chép dữ liệu QR</span>
                  </button>
                </div>
              </details>
            </section>

            {/* Kết thúc buổi */}
            <section className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
              <button
                type="button"
                onClick={() => {
                  setCloseError("");
                  setCloseModalOpen(true);
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700"
              >
                <PowerOff className="h-4 w-4" />
                <span>Kết thúc điểm danh</span>
              </button>
            </section>
          </div>
        ) : null}

        {/* Roster Card */}
        <section className="min-w-0 rounded-2xl border border-[#dce5ee] bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="text-lg font-bold text-[#152a42]">Danh sách điểm danh</h2>

            <div className="flex flex-wrap gap-2">
              {isOpen ? (
                <button
                  type="button"
                  onClick={() => setExcelOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-xs font-semibold text-[#152a42] hover:bg-[#edf4fb]"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#0759a2]" />
                  <span>Thêm từ Excel</span>
                </button>
              ) : null}
              <button
                type="button"
                disabled={exporting || !roster}
                onClick={() => void handleExportExcel()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-xs font-semibold text-[#152a42] hover:bg-[#edf4fb] disabled:opacity-50"
              >
                <Download className="h-4 w-4 text-[#0759a2]" />
                <span>{exporting ? "Đang xuất..." : "Xuất Excel"}</span>
              </button>
            </div>
          </div>

          {/* Connection status */}
          <div className="my-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#dce5ee] bg-[#f4f7fb] px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold">
              {connStatus.tone === "error" ? (
                <WifiOff className="h-4 w-4 text-rose-600" />
              ) : (
                <Wifi
                  className={`h-4 w-4 ${
                    connStatus.tone === "success" ? "text-[#126344]" : "text-[#0759a2]"
                  }`}
                />
              )}
              <span
                className={
                  connStatus.tone === "error"
                    ? "text-rose-700"
                    : connStatus.tone === "success"
                    ? "text-[#126344]"
                    : "text-[#152a42]"
                }
              >
                {connStatus.text}
              </span>
            </div>

            <div className="flex gap-2">
              {isOpen && connStatus.tone === "error" ? (
                <button
                  type="button"
                  onClick={() => void connectSocket()}
                  className="rounded-lg bg-[#0759a2] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#064985]"
                >
                  Kết nối lại
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void loadRoster()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#c6d4e4] bg-white px-2.5 py-1 text-xs font-semibold text-[#152a42] hover:bg-[#edf4fb]"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Tải lại danh sách</span>
              </button>
            </div>
          </div>

          <div className="my-3 flex flex-wrap items-end justify-between gap-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
              <input
                type="search"
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                placeholder="Tìm MSSV, họ tên hoặc lớp..."
                className="min-h-[40px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
              />
            </div>

            <div className="inline-flex gap-1 rounded-xl border border-[#dce5ee] bg-[#f4f7fb] p-1">
              {[
                { value: "", label: "Tất cả" },
                { value: "PRESENT", label: "Có mặt" },
                { value: "MISSING", label: isClosed ? "Vắng" : "Chưa điểm danh" },
              ].map((opt) => {
                const active = rosterFilter === opt.value;
                return (
                  <button
                    key={opt.value || "ALL"}
                    type="button"
                    onClick={() => setRosterFilter(opt.value)}
                    className={`min-h-[34px] rounded-[8px] px-3 py-1 text-xs font-semibold transition ${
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

          <p className="mb-2 text-xs tabular-nums text-[#4e647b]">
            Hiển thị {filteredRoster.length} / {roster?.students?.length || 0}
          </p>

          <div className="overflow-x-auto rounded-xl border border-[#d6e0eb]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#dce5ee] bg-[#f4f6f9] text-xs font-bold text-[#304e6b]">
                <tr>
                  <th className="whitespace-nowrap px-3.5 py-3">MSSV</th>
                  <th className="whitespace-nowrap px-3.5 py-3">Họ tên</th>
                  <th className="whitespace-nowrap px-3.5 py-3">Lớp</th>
                  <th className="whitespace-nowrap px-3.5 py-3">Trạng thái</th>
                  <th className="whitespace-nowrap px-3.5 py-3">Ghi nhận</th>
                  <th className="whitespace-nowrap px-3.5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6eef7]">
                {filteredRoster.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#4e647b]">
                      {loading
                        ? "Đang tải danh sách…"
                        : roster?.students?.length
                        ? "Không có sinh viên phù hợp bộ lọc."
                        : "Lớp học phần chưa có sinh viên."}
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map((s) => {
                    const stMeta = STATUS_BADGE_META[s.status] || STATUS_BADGE_META.NOT_RECORDED;
                    const methodLabel =
                      s.method === "QR" ? "Quét QR" : s.method === "MANUAL" ? "Thủ công" : "";
                    return (
                      <tr key={s.studentId} className="hover:bg-[#f8fbff]">
                        <td className="whitespace-nowrap px-3.5 py-3 font-semibold tabular-nums text-[#002855]">
                          {s.studentCode}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 font-semibold text-[#152a42]">
                          {s.fullName}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-xs font-medium text-[#4e647b]">
                          {s.studentClassCode || "—"}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3">
                          <span
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-0.5 text-xs font-semibold ${stMeta.cls}`}
                          >
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                            {stMeta.label}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-xs text-[#4e647b]">
                          {s.attendedAt ? (
                            <div className="space-y-0.5">
                              <p className="whitespace-nowrap font-medium tabular-nums text-[#152a42]">
                                {formatRosterTime(s.attendedAt)}
                                {methodLabel ? ` · ${methodLabel}` : ""}
                              </p>
                              {s.note ? (
                                <p className="max-w-[220px] truncate text-[11.5px] text-[#4e647b]" title={s.note}>
                                  Lý do: {s.note}
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right">
                          {s.status === "PRESENT" ? (
                            <span className="text-xs font-semibold text-[#126344]">Đã có mặt</span>
                          ) : !s.isActive ? (
                            <span className="text-xs text-[#4e647b]">Tài khoản khóa</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setManualStudent(s);
                                setManualNote("");
                                setManualError("");
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#c6d4e4] bg-white px-2.5 py-1 text-xs font-semibold text-[#152a42] transition hover:border-[#0288d1] hover:bg-[#edf4fb] hover:text-[#002855]"
                            >
                              <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#0288d1]" />
                              <span>Bổ sung</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Modal Bổ sung có mặt thủ công */}
      <Modal
        open={Boolean(manualStudent)}
        onClose={() => {
          if (!manualSubmitting) setManualStudent(null);
        }}
        icon={UserCheck}
        title="Bổ sung có mặt"
        subtitle={
          manualStudent ? `${manualStudent.fullName} · ${manualStudent.studentCode}` : ""
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleManualSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="manual-note" className="block text-sm font-semibold text-[#152a42]">
              Lý do bổ sung
            </label>
            <div className="flex flex-wrap gap-2">
              {MANUAL_REASON_PRESETS.map((preset) => {
                const active = manualNote.trim() === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setManualNote(active ? "" : preset)}
                    className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-semibold transition ${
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
            <textarea
              id="manual-note"
              rows={3}
              maxLength={300}
              required
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Hoặc nhập lý do cụ thể..."
              className="w-full rounded-[9px] border border-[#c6d4e4] bg-white p-3 text-sm outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
            <p className="text-xs text-[#4e647b]">
              Lý do từ 1 đến 300 ký tự. Sinh viên đã có mặt sẽ được giữ nguyên kết quả trước đó.
            </p>
          </div>

          <Alert tone="error" message={manualError} onDismiss={() => setManualError("")} />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={manualSubmitting}
              onClick={() => setManualStudent(null)}
              className="min-h-[40px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={manualSubmitting}
              className="min-h-[40px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064985] disabled:opacity-60"
            >
              {manualSubmitting ? "Đang lưu..." : "Ghi nhận có mặt"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Kết thúc điểm danh */}
      <Modal
        open={closeModalOpen}
        onClose={() => {
          if (!closingSession) setCloseModalOpen(false);
        }}
        icon={PowerOff}
        title="Kết thúc điểm danh?"
        subtitle={session ? `${session.title} · ${course.subjectName} — ${course.name}` : ""}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#4e647b]">
            Sinh viên sẽ không thể quét QR cho buổi này nữa. Người chưa điểm danh sẽ hiển thị{" "}
            <strong className="text-[#9a303d]">Vắng</strong>.
          </p>
          <Alert tone="error" message={closeError} onDismiss={() => setCloseError("")} />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={closingSession}
              onClick={() => setCloseModalOpen(false)}
              className="min-h-[40px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42]"
            >
              Tiếp tục điểm danh
            </button>
            <button
              type="button"
              disabled={closingSession}
              onClick={() => void handleCloseSession()}
              className="min-h-[40px] rounded-[9px] bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {closingSession ? "Đang đóng..." : "Kết thúc buổi"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Trình chiếu QR lớn */}
      {presentationOpen ? (
        <div
          ref={presentationStageRef}
          role="dialog"
          aria-modal="true"
          aria-label="Trình chiếu mã QR"
          className="fixed inset-0 z-50 flex flex-col justify-between bg-[#002855] p-5 text-white sm:p-8"
        >
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold sm:text-3xl">
                {course.subjectName} — {course.name}
              </h2>
              <p className="mt-1 text-sm text-[#dceeff] sm:text-base">
                {sessionClasses} · {session?.title} · {formatDateTime(session?.openedAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPresentationOpen(false)}
              className="min-h-[42px] rounded-[9px] border border-[#7298bc] bg-[#153d68] px-4 py-2 text-sm font-semibold text-white hover:bg-[#22517e]"
            >
              Thoát trình chiếu
            </button>
          </header>

          <div className="my-4 flex flex-1 flex-col items-center justify-center gap-5">
            <div className="flex h-[min(60vh,460px)] w-[min(60vh,460px)] items-center justify-center rounded-2xl bg-white p-6 shadow-2xl ring-4 ring-white/15">
              {qrState && wantQr ? (
                <img
                  src={qrState.data.imageDataUrl}
                  alt="QR điểm danh trình chiếu"
                  className="h-full w-full object-contain"
                />
              ) : (
                <p className="text-center text-base font-semibold text-[#152a42]">{qrPlaceholder}</p>
              )}
            </div>

            <div className="w-full max-w-[360px] space-y-2 text-center">
              <p className="min-h-[28px] text-lg font-bold tabular-nums text-[#8bdcff] sm:text-2xl">
                {qrState && secondsLeft > 0 ? `Tự đổi mã sau ${secondsLeft} giây` : ""}
              </p>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#29b6f6] transition-all duration-200"
                  style={{
                    width: `${
                      qrState && countdownMs > 0
                        ? Math.min(100, Math.max(0, (countdownMs / 5000) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>

          <footer className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={toggleQrVisibility}
              className="min-h-[42px] rounded-[9px] border border-[#7298bc] bg-[#153d68] px-4 py-2 text-sm font-semibold text-white hover:bg-[#22517e]"
            >
              {wantQr ? "Ẩn QR" : "Hiển thị QR"}
            </button>
            {connStatus.tone === "error" ? (
              <button
                type="button"
                onClick={() => void connectSocket()}
                className="min-h-[42px] rounded-[9px] bg-[#8bdcff] px-4 py-2 text-sm font-bold text-[#002a51]"
              >
                Kết nối lại
              </button>
            ) : null}
          </footer>
        </div>
      ) : null}

      <ImportExcelModal
        open={excelOpen}
        onClose={() => setExcelOpen(false)}
        course={course}
        onSuccess={async (msg, tone) => {
          onNotify(msg, tone);
          await Promise.all([onReloadCourses(), loadRoster()]);
        }}
      />
    </div>
  );
}
