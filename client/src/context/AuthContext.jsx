import { createContext, use, useCallback, useEffect, useRef, useState } from "react";
import { api, setCsrfToken, setUnauthorizedHandler } from "../lib/api";

const AuthContext = createContext(null);

const SESSION_REPLACED_MESSAGE =
  "Tài khoản của bạn vừa được đăng nhập ở nơi khác. Vui lòng đăng nhập lại.";
const SESSION_EXPIRED_MESSAGE =
  "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";

// Chống gọi trùng API claim nhắc mật khẩu khi React StrictMode mount hai lần.
let reminderClaimCache = { key: "", promise: null };

function readInitialAuthNotice() {
  if (typeof window === "undefined") return "";
  const params = new URLSearchParams(window.location.search);
  if (params.get("phienBiThayThe") === "1") return SESSION_REPLACED_MESSAGE;
  if (params.get("phienHetHan") === "1") return SESSION_EXPIRED_MESSAGE;
  return "";
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState(readInitialAuthNotice);
  const hadUserRef = useRef(false);

  const handleUnauthorized = useCallback((info = {}) => {
    const isInitialMe = info.url === "/api/auth/me" && !hadUserRef.current;
    const isReplaced = info.code === "SESSION_REPLACED";

    if (isReplaced) {
      setAuthNotice(info.message || SESSION_REPLACED_MESSAGE);
    } else if (!isInitialMe && hadUserRef.current) {
      setAuthNotice(info.message || SESSION_EXPIRED_MESSAGE);
    }

    hadUserRef.current = false;
    reminderClaimCache = { key: "", promise: null };
    setUser(null);
    setCsrfToken("");
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api.get("/api/auth/me");
      const nextUser = data.user || null;
      hadUserRef.current = Boolean(nextUser);
      setUser(nextUser);
      return nextUser;
    } catch {
      hadUserRef.current = false;
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized);
    void refreshUser();
    return () => setUnauthorizedHandler(null);
  }, [handleUnauthorized, refreshUser]);

  // Kiểm tra định kỳ mỗi 15 giây hoặc khi quay lại tab để phát hiện SESSION_REPLACED ở mọi vai trò.
  useEffect(() => {
    if (!user) return;

    const checkSession = () => {
      if (document.hidden) return;
      void api.get("/api/auth/me").catch(() => {});
    };

    const intervalId = window.setInterval(checkSession, 15000);
    const onPageShow = (event) => {
      if (event.persisted) checkSession();
    };

    document.addEventListener("visibilitychange", checkSession);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", checkSession);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [user]);

  const login = useCallback(async (email, password) => {
    reminderClaimCache = { key: "", promise: null };
    const data = await api.post("/api/auth/login", { email, password });
    if (data.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    const nextUser = data.user || null;
    hadUserRef.current = Boolean(nextUser);
    setAuthNotice("");
    setUser(nextUser);
    return nextUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/api/auth/logout");
    } finally {
      hadUserRef.current = false;
      reminderClaimCache = { key: "", promise: null };
      setAuthNotice("");
      setUser(null);
      setCsrfToken("");
    }
  }, []);

  const claimInitialPasswordReminder = useCallback(async () => {
    if (!user?.usesInitialPassword) return false;
    const key = `${user.id || user._id || ""}:${user.email || ""}`;
    if (reminderClaimCache.key !== key || !reminderClaimCache.promise) {
      reminderClaimCache = {
        key,
        promise: api
          .post("/api/auth/password-reminder/claim", {})
          .then((res) => Boolean(res?.show))
          .catch(() => false),
      };
    }
    return reminderClaimCache.promise;
  }, [user]);

  const clearAuthNotice = useCallback(() => setAuthNotice(""), []);

  return (
    <AuthContext
      value={{
        user,
        loading,
        authNotice,
        clearAuthNotice,
        login,
        logout,
        refreshUser,
        claimInitialPasswordReminder,
      }}
    >
      {children}
    </AuthContext>
  );
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error("useAuth phải nằm trong AuthProvider.");
  return ctx;
}
