import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, QrCode, Send, X } from "lucide-react";
import { api } from "../../lib/api";
import { useStudent } from "../../context/StudentContext";
import { Alert } from "../../components/ui/Alert";
import { formatDateTime, lookupSessionInOverview, parseQrPayload } from "./studentUtils";

function AttendanceReceipt({ receipt, onViewHistory }) {
  if (!receipt) return null;
  const { sessionId, found, record, alreadyRecorded } = receipt;

  return (
    <section
      aria-live="polite"
      className="rounded-2xl border border-[#a9d8bf] bg-[#f0fbf5] p-5 sm:p-6"
    >
      <div
        className="mb-2.5 grid h-9 w-9 place-items-center rounded-full bg-[#cef0de] text-[#126344]"
        aria-hidden="true"
      >
        <Check className="h-5 w-5 stroke-[2.5]" />
      </div>
      <h2 className="text-lg font-bold text-[#152a42] sm:text-xl">
        {alreadyRecorded ? "Bạn đã điểm danh buổi này" : "Điểm danh thành công"}
      </h2>

      <dl className="my-4 space-y-2 text-sm">
        <div>
          <dt className="text-xs text-[#4e647b]">Môn / nhóm</dt>
          <dd className="font-semibold text-[#152a42]">
            {found ? `${found.course.subjectName} · ${found.course.name}` : "Xem môn và nhóm trong lịch sử"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#4e647b]">Buổi học</dt>
          <dd className="font-semibold text-[#152a42]">{found?.session.title || sessionId}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#4e647b]">Thời gian ghi nhận</dt>
          <dd className="font-semibold text-[#152a42]">{formatDateTime(record.attendedAt)}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#4e647b]">Hình thức</dt>
          <dd className="font-semibold text-[#152a42]">
            {record.method === "MANUAL" ? "Giảng viên ghi nhận" : "Quét QR"}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={() => onViewHistory(sessionId)}
        className="inline-flex min-h-[44px] items-center justify-center rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#064985]"
      >
        Xem lịch sử của tôi
      </button>
    </section>
  );
}

export function StudentScanView() {
  const {
    overview,
    selectedSessionId,
    latestReceipt,
    navigateTab,
    openSessionHistory,
    recordAttendanceSuccess,
  } = useStudent();

  const [cameraOverlayOpen, setCameraOverlayOpen] = useState(false);
  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scanUnavailable, setScanUnavailable] = useState(false);
  const [unavailableMessage, setUnavailableMessage] = useState("");
  const [status, setStatus] = useState({ tone: "", message: "" });
  const [manualQrText, setManualQrText] = useState("");

  const readerRef = useRef(null);
  const scannerRef = useRef(null);
  const runningRef = useRef(false);
  const startingRef = useRef(false);
  const stoppingPromiseRef = useRef(null);
  const cameraEpochRef = useRef(0);
  const submittingRef = useRef(false);
  const lastAttemptRef = useRef({ text: "", time: 0 });
  const mountedRef = useRef(true);

  const selectedContext = useMemo(
    () => lookupSessionInOverview(overview, selectedSessionId),
    [overview, selectedSessionId]
  );

  const stopCamera = useCallback(async () => {
    cameraEpochRef.current += 1;
    if (stoppingPromiseRef.current) return stoppingPromiseRef.current;

    stoppingPromiseRef.current = (async () => {
      if (runningRef.current && scannerRef.current) {
        try {
          await scannerRef.current.stop();
          scannerRef.current.clear();
        } catch {
          const readerEl = readerRef.current;
          const stream = readerEl?.querySelector("video")?.srcObject;
          if (stream && typeof stream.getTracks === "function") {
            stream.getTracks().forEach((track) => track.stop());
          }
          readerEl?.replaceChildren();
        }
        scannerRef.current = null;
        runningRef.current = false;
      } else {
        scannerRef.current = null;
      }
      if (mountedRef.current) {
        setCameraRunning(false);
        setCameraOverlayOpen(false);
      }
    })();

    try {
      await stoppingPromiseRef.current;
    } finally {
      stoppingPromiseRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!selectedSessionId || !overview) {
      setScanUnavailable(false);
      setUnavailableMessage("");
      return;
    }

    if (selectedContext?.session.status !== "OPEN") {
      const msg = selectedContext
        ? "Buổi đã đóng. Hãy chọn buổi điểm danh khác."
        : "Bạn không còn trong danh sách của buổi này. Hãy chọn buổi điểm danh khác.";
      setScanUnavailable(true);
      setUnavailableMessage(msg);
      setStatus({ tone: "error", message: msg });
      void stopCamera();
    } else {
      setScanUnavailable(false);
      setUnavailableMessage("");
    }
  }, [overview, selectedContext, selectedSessionId, stopCamera]);

  const submitQrText = useCallback(
    async (rawText) => {
      if (!overview || scanUnavailable || submittingRef.current || document.hidden) return;
      const now = Date.now();
      if (rawText === lastAttemptRef.current.text && now - lastAttemptRef.current.time < 2200) {
        return;
      }
      lastAttemptRef.current = { text: rawText, time: now };

      let qr;
      try {
        qr = parseQrPayload(rawText, selectedSessionId);
      } catch (err) {
        setStatus({ tone: "error", message: err.message });
        return;
      }

      submittingRef.current = true;
      setSubmitting(true);
      setStatus({ tone: "info", message: "Đang chờ máy chủ xác nhận…" });

      try {
        const result = await api.post(`/api/attendance-sessions/${qr.attendanceSessionId}/records`, {
          token: qr.token,
        });
        if (!mountedRef.current) return;

        await stopCamera();
        if (!mountedRef.current) return;

        const found = lookupSessionInOverview(overview, qr.attendanceSessionId);
        setManualQrText("");
        setStatus({ tone: "success", message: result.message || "Điểm danh thành công." });
        await recordAttendanceSuccess({
          sessionId: qr.attendanceSessionId,
          found,
          record: result.attendanceRecord,
          alreadyRecorded: Boolean(result.alreadyRecorded),
        });
      } catch (err) {
        if (!mountedRef.current) return;
        if (err.status === 401) return;

        if (qr.attendanceSessionId === selectedSessionId && (err.status === 409 || err.status === 404)) {
          const msg = `${err.message} Hãy chọn buổi điểm danh khác.`;
          setScanUnavailable(true);
          setUnavailableMessage(msg);
          setStatus({ tone: "error", message: msg });
          await stopCamera();
        } else {
          if (err.code !== "EXPIRED_TOKEN" && err.status) {
            await stopCamera();
          }
          const msg = err.status
            ? err.message
            : "Chưa nhận được xác nhận từ máy chủ. Kiểm tra lịch sử hoặc quét lại; hệ thống chỉ ghi nhận một lần cho mỗi buổi.";
          setStatus({ tone: "error", message: msg });
        }
      } finally {
        submittingRef.current = false;
        if (mountedRef.current) setSubmitting(false);
      }
    },
    [overview, recordAttendanceSuccess, scanUnavailable, selectedSessionId, stopCamera]
  );

  const startCamera = useCallback(async () => {
    if (
      !overview ||
      scanUnavailable ||
      runningRef.current ||
      startingRef.current ||
      submittingRef.current ||
      document.hidden
    ) {
      return;
    }

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setStatus({
        tone: "error",
        message: "Camera cần đường dẫn HTTPS trên điện thoại. Hãy mở đường dẫn HTTPS của hệ thống.",
      });
      return;
    }

    startingRef.current = true;
    setCameraStarting(true);
    setCameraOverlayOpen(true);
    setStatus({
      tone: "info",
      message: "Đang mở camera… Hãy cho phép sử dụng camera nếu trình duyệt hỏi.",
    });

    const currentEpoch = cameraEpochRef.current;

    try {
      // Đợi overlay toàn màn hình gắn #student-qr-reader vào DOM
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      );

      if (currentEpoch !== cameraEpochRef.current || scanUnavailable || document.hidden || !mountedRef.current) {
        return;
      }

      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      if (currentEpoch !== cameraEpochRef.current || !mountedRef.current || !readerRef.current) {
        return;
      }

      scannerRef.current = new Html5Qrcode("student-qr-reader", {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });

      const readerEl = readerRef.current;
      const originalAppend = readerEl.append;
      readerEl.append = (...children) => {
        const video = children.find((child) => child instanceof HTMLVideoElement);
        if (video) {
          const originalPlay = video.play.bind(video);
          video.play = () => {
            const playback = originalPlay();
            void playback.catch(() => {
              if (currentEpoch !== cameraEpochRef.current) return;
              void stopCamera();
              if (mountedRef.current) {
                setStatus({
                  tone: "error",
                  message: "Không hiển thị được video camera. Hãy bật camera lại.",
                });
              }
            });
            return playback;
          };
        }
        originalAppend.apply(readerEl, children);
      };

      try {
        await scannerRef.current.start(
          { facingMode: "environment" },
          { fps: 10 },
          (decodedText) => {
            if (currentEpoch === cameraEpochRef.current) {
              void submitQrText(decodedText);
            }
          },
          () => {}
        );
      } finally {
        delete readerEl.append;
      }

      runningRef.current = true;
      if (currentEpoch !== cameraEpochRef.current || scanUnavailable || document.hidden || !mountedRef.current) {
        await stopCamera();
        return;
      }

      setCameraRunning(true);
      setStatus({
        tone: "info",
        message: "Hướng camera vào mã QR đang chiếu trong lớp.",
      });
    } catch (err) {
      if (currentEpoch === cameraEpochRef.current && mountedRef.current) {
        setCameraOverlayOpen(false);
        scannerRef.current = null;
        const msg = /NotAllowed|Permission|denied/i.test(String(err))
          ? "Chưa được phép sử dụng camera. Mở quyền camera trong trình duyệt rồi thử lại."
          : "Không mở được camera. Kiểm tra camera có đang được ứng dụng khác sử dụng rồi thử lại.";
        setStatus({ tone: "error", message: msg });
      }
    } finally {
      startingRef.current = false;
      if (mountedRef.current) setCameraStarting(false);
    }
  }, [overview, scanUnavailable, stopCamera, submitQrText]);

  useEffect(() => {
    mountedRef.current = true;

    const handleVisibility = () => {
      if (document.hidden && (runningRef.current || startingRef.current)) {
        void stopCamera();
        if (!scanUnavailable && mountedRef.current) {
          setStatus({
            tone: "info",
            message: "Camera đã dừng khi rời trang. Bấm Bật camera để tiếp tục.",
          });
        }
      }
    };

    const handlePageHide = () => {
      void stopCamera();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      mountedRef.current = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
      void stopCamera();
    };
  }, [scanUnavailable, stopCamera]);

  return (
    <>
      <div
        className={`grid items-start gap-5 ${
          latestReceipt
            ? "grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
            : "mx-auto max-w-[640px] grid-cols-1"
        }`}
      >
        <section
          aria-labelledby="scan-title"
          className="rounded-xl border border-[#d6e0eb] bg-white p-4 sm:p-6"
        >
          <h2 id="scan-title" className="text-base font-bold tracking-tight text-[#002855] sm:text-lg">
            Mã QR của giảng viên
          </h2>
          {selectedContext ? (
            <p className="mt-1 text-sm font-medium text-[#4e647b]">
              {selectedContext.course.subjectName} — {selectedContext.course.name} ({selectedContext.session.title})
            </p>
          ) : null}

          {scanUnavailable ? (
            <div className="mt-4 space-y-3">
              <Alert tone="error" message={unavailableMessage || status.message} />
              <button
                type="button"
                onClick={() => navigateTab("home")}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#0288d1] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0277bd] sm:w-auto"
              >
                Chọn buổi khác
              </button>
            </div>
          ) : (
            <>
              <div className="my-4">
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  disabled={cameraRunning || cameraStarting || submitting}
                  className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-lg bg-[#0288d1] px-5 py-3 text-[15px] font-bold text-white transition hover:bg-[#0277bd] active:scale-[0.98] disabled:opacity-60 sm:min-h-[46px] sm:w-auto"
                >
                  <Camera className="h-5 w-5" />
                  <span>{cameraStarting ? "Đang mở camera..." : "Bật camera quét QR"}</span>
                </button>
              </div>

              {status.message && !cameraOverlayOpen ? (
                <div className="mb-4">
                  <Alert tone={status.tone || "info"} message={status.message} />
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => void startCamera()}
                disabled={cameraRunning || cameraStarting || submitting}
                className="flex min-h-[200px] w-full flex-col items-center justify-center gap-3 rounded-xl border border-[#0e3968] bg-[#002855] px-4 py-7 text-center text-[#d7eeff] transition hover:bg-[#063266] disabled:opacity-60"
              >
                <div className="relative grid h-24 w-24 place-items-center text-[#29b6f6]">
                  <span className="absolute left-0 top-0 h-5 w-5 rounded-tl-lg border-l-[3px] border-t-[3px] border-[#29b6f6]" />
                  <span className="absolute right-0 top-0 h-5 w-5 rounded-tr-lg border-r-[3px] border-t-[3px] border-[#29b6f6]" />
                  <span className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-lg border-b-[3px] border-l-[3px] border-[#29b6f6]" />
                  <span className="absolute bottom-0 right-0 h-5 w-5 rounded-br-lg border-b-[3px] border-r-[3px] border-[#29b6f6]" />
                  <QrCode className="h-10 w-10" />
                </div>
                <span className="text-sm font-semibold text-white">
                  Chạm để mở camera quét mã QR
                </span>
              </button>

              <details className="mt-4 border-t border-[#dce5ee] pt-2.5">
                <summary className="flex min-h-[40px] cursor-pointer items-center text-sm font-semibold text-[#002855]">
                  Thử bằng dữ liệu QR
                </summary>
                <div className="mt-2 space-y-2.5">
                  <label htmlFor="manual-qr-text" className="block text-sm font-semibold text-[#152a42]">
                    Dữ liệu QR
                  </label>
                  <textarea
                    id="manual-qr-text"
                    rows={3}
                    maxLength={1000}
                    value={manualQrText}
                    onChange={(e) => setManualQrText(e.target.value)}
                    placeholder='{"type":"attendance","version":1,...}'
                    className="w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-2 text-base text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20 sm:text-sm"
                  />
                  <button
                    type="button"
                    disabled={submitting || !manualQrText.trim()}
                    onClick={() => void submitQrText(manualQrText.trim())}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb] disabled:opacity-60 sm:w-auto"
                  >
                    <Send className="h-4 w-4" />
                    <span>Gửi điểm danh</span>
                  </button>
                </div>
              </details>
            </>
          )}
        </section>

        {latestReceipt ? (
          <AttendanceReceipt receipt={latestReceipt} onViewHistory={openSessionHistory} />
        ) : null}
      </div>

      {/* Fullscreen Camera Overlay giống ứng dụng camera điện thoại */}
      {cameraOverlayOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Camera quét mã QR toàn màn hình"
          className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-black text-white"
        >
          {/* Video Camera Feed: bọc ngoài bằng lớp absolute vì html5-qrcode tự gán inline position:relative lên #student-qr-reader */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
              id="student-qr-reader"
              ref={readerRef}
              className="h-full w-full [&>div]:!h-full [&>div]:!w-full [&_video]:!block [&_video]:!h-full [&_video]:!w-full [&_video]:!max-w-none [&_video]:!object-cover"
            />
          </div>

          {/* Top Floating Bar */}
          <header className="relative z-10 flex shrink-0 items-center justify-between gap-3 bg-gradient-to-b from-black/80 via-black/45 to-transparent px-4 pb-6 pt-[max(16px,env(safe-area-inset-top))] sm:px-6">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#8bdcff]">Quét QR điểm danh</p>
              <p className="truncate text-sm font-bold text-white">
                {selectedContext
                  ? `${selectedContext.course.subjectName} · ${selectedContext.course.name}`
                  : "Hướng vào mã QR của giảng viên"}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                void stopCamera();
                setStatus({ tone: "info", message: "Đã dừng camera." });
              }}
              aria-label="Đóng camera"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-white/25 bg-black/55 px-4 py-2 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-black/75"
            >
              <X className="h-4 w-4" />
              <span>Đóng</span>
            </button>
          </header>

          {/* Center QR Viewfinder */}
          <div className="pointer-events-none relative z-10 flex min-h-0 flex-1 items-center justify-center px-6">
            <div className="relative h-64 w-64 sm:h-72 sm:w-72">
              <span className="absolute left-0 top-0 h-10 w-10 rounded-tl-2xl border-l-4 border-t-4 border-[#8bdcff]" />
              <span className="absolute right-0 top-0 h-10 w-10 rounded-tr-2xl border-r-4 border-t-4 border-[#8bdcff]" />
              <span className="absolute bottom-0 left-0 h-10 w-10 rounded-bl-2xl border-b-4 border-l-4 border-[#8bdcff]" />
              <span className="absolute bottom-0 right-0 h-10 w-10 rounded-br-2xl border-b-4 border-r-4 border-[#8bdcff]" />
            </div>
          </div>

          {/* Bottom Floating Status Bar */}
          <footer className="relative z-10 flex shrink-0 flex-col items-center gap-2 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-8 text-center">
            <div
              role={status.tone === "error" ? "alert" : "status"}
              className={`max-w-md rounded-full px-4 py-2.5 text-xs font-semibold backdrop-blur-md sm:text-sm ${
                status.tone === "error"
                  ? "border border-rose-400/50 bg-rose-950/85 text-rose-100"
                  : status.tone === "success"
                  ? "border border-emerald-400/50 bg-emerald-950/85 text-emerald-100"
                  : "border border-white/20 bg-black/65 text-white"
              }`}
            >
              {status.message || "Hướng camera vào mã QR đang chiếu."}
            </div>
          </footer>
        </div>
      ) : null}
    </>
  );
}
