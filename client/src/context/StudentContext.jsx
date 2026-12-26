import { createContext, use, useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "./AuthContext";

const StudentContext = createContext(null);

export function StudentProvider({ children }) {
  const { user, logout, claimInitialPasswordReminder } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [activeView, setActiveView] = useState("home");
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [historyCourseId, setHistoryCourseId] = useState("");
  const [highlightedSessionId, setHighlightedSessionId] = useState(null);
  const [latestReceipt, setLatestReceipt] = useState(null);
  const [showInitialPasswordReminder, setShowInitialPasswordReminder] = useState(false);

  const inFlightRef = useRef(false);
  const hasOverviewRef = useRef(false);

  const loadOverview = useCallback(
    async ({ silent = false } = {}) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      if (!silent) {
        if (hasOverviewRef.current) setRefreshing(true);
        else setLoading(true);
      }

      try {
        const result = await api.get("/api/student/overview");
        setOverview(result);
        hasOverviewRef.current = true;
        setError("");
      } catch (err) {
        if (err.status === 401) {
          return;
        }
        if (err.status === 403) {
          await logout();
          return;
        }
        setError(
          hasOverviewRef.current
            ? silent
              ? "Chưa cập nhật được dữ liệu mới. Kiểm tra kết nối hoặc bấm Tải lại."
              : err.message || "Chưa cập nhật được dữ liệu điểm danh."
            : "Chưa tải được dữ liệu điểm danh. Hãy kiểm tra kết nối rồi chọn Thử lại."
        );
      } finally {
        inFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [logout]
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!user?.usesInitialPassword) return;
    let cancelled = false;
    claimInitialPasswordReminder().then((shouldShow) => {
      if (!cancelled && shouldShow) {
        setShowInitialPasswordReminder(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [claimInitialPasswordReminder, user?.usesInitialPassword]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (!document.hidden && hasOverviewRef.current) {
        loadOverview({ silent: true });
      }
    }, 15000);

    const onVisibility = () => {
      if (!document.hidden && hasOverviewRef.current) {
        loadOverview({ silent: true });
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadOverview]);

  const openScan = useCallback((sessionId = null) => {
    setSelectedSessionId(sessionId);
    setLatestReceipt(null);
    setActiveView("scan");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openCourseHistory = useCallback((courseId = "") => {
    setHighlightedSessionId(null);
    setHistoryCourseId(courseId);
    setActiveView("history");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openSessionHistory = useCallback((sessionId) => {
    setHighlightedSessionId(sessionId);
    setHistoryCourseId("");
    setActiveView("history");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const navigateTab = useCallback((tab) => {
    if (tab === "scan") {
      setSelectedSessionId(null);
      setLatestReceipt(null);
    }
    if (tab === "history") {
      setHighlightedSessionId(null);
    }
    setActiveView(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const recordAttendanceSuccess = useCallback(
    async (receipt) => {
      setLatestReceipt(receipt);
      await loadOverview({ silent: true });
    },
    [loadOverview]
  );

  return (
    <StudentContext
      value={{
        overview,
        loading,
        refreshing,
        error,
        activeView,
        selectedSessionId,
        historyCourseId,
        highlightedSessionId,
        latestReceipt,
        showInitialPasswordReminder,
        setShowInitialPasswordReminder,
        setHistoryCourseId,
        setHighlightedSessionId,
        loadOverview,
        openScan,
        openCourseHistory,
        openSessionHistory,
        navigateTab,
        recordAttendanceSuccess,
      }}
    >
      {children}
    </StudentContext>
  );
}

export function useStudent() {
  const ctx = use(StudentContext);
  if (!ctx) throw new Error("useStudent phải nằm trong StudentProvider.");
  return ctx;
}
