import { useEffect, useRef, useState } from "react";
import { Check, Copy, Eye, EyeOff, Lock, QrCode, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Alert } from "../components/ui/Alert";

const EMAIL_DOMAINS = [
  { role: "Sinh viên", domain: "@st.tvu.edu.vn" },
  { role: "Giảng viên", domain: "@tvu.edu.vn" },
];

export function LoginPage() {
  const { login, authNotice, clearAuthNotice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [copiedDomain, setCopiedDomain] = useState("");
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  async function handleCopyDomain(domain) {
    try {
      await navigator.clipboard.writeText(domain);
      setCopiedDomain(domain);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedDomain(""), 1800);
    } catch {
      // Fallback: ignore if clipboard is blocked
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err.message || "Đăng nhập thất bại.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#f4f6f9] px-4 py-8">
      <div className="w-full max-w-[430px] overflow-hidden rounded-xl border border-[#d6e0eb] bg-white shadow-[0_8px_28px_rgba(0,40,85,0.08)]">
        <div className="border-b-[3px] border-[#0288d1] bg-[#002855] px-6 py-5 text-white">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#0288d1]/20 text-[#29b6f6] ring-1 ring-[#29b6f6]/40">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11.5px] font-semibold tracking-wide text-[#b8dff7]">
                Trường Đại học Trà Vinh
              </p>
              <h1 className="text-lg font-bold tracking-tight text-white">
                Hệ thống điểm danh QR
              </h1>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
          <Alert tone="warning" message={authNotice} onDismiss={clearAuthNotice} />
          <Alert tone="error" message={error} onDismiss={() => setError("")} />

          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-sm font-semibold text-[#152a42]">
              Email đăng nhập
            </label>
            <div className="relative">
              <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="mssv@st.tvu.edu.vn"
                className="min-h-[46px] w-full rounded-lg border border-[#c6d4e4] bg-white py-2.5 pl-9 pr-3 text-base text-[#152a42] outline-none transition focus:border-[#0288d1] focus:ring-2 focus:ring-[#0288d1]/20 sm:min-h-[44px] sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold text-[#152a42]">
              Mật khẩu
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
              <input
                id="login-password"
                type={showPass ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                className="min-h-[46px] w-full rounded-lg border border-[#c6d4e4] bg-white py-2.5 pl-9 pr-11 text-base text-[#152a42] outline-none transition focus:border-[#0288d1] focus:ring-2 focus:ring-[#0288d1]/20 sm:min-h-[44px] sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-[#4e647b] hover:bg-slate-100 hover:text-[#152a42]"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[46px] w-full rounded-lg bg-[#0288d1] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#0277bd] active:scale-[0.99] disabled:opacity-60"
          >
            {submitting ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>

          <div className="divide-y divide-[#e6eef7] border-t border-[#e6eef7] pt-3">
            {EMAIL_DOMAINS.map(({ role, domain }) => {
              const copied = copiedDomain === domain;
              return (
                <div
                  key={domain}
                  className="flex items-center justify-between gap-2 py-2 first:pt-0.5 last:pb-0 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-semibold text-[#4e647b]">{role}:</span>
                    <code className="truncate font-semibold text-[#002855]">{domain}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyDomain(domain)}
                    aria-label={`Sao chép đuôi email ${role} ${domain}`}
                    className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
                      copied
                        ? "border-emerald-200 bg-emerald-50 text-[#126344]"
                        : "border-[#d6e0eb] bg-[#f8fafc] text-[#152a42] hover:bg-[#e9f2fc] hover:text-[#073f77]"
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Chép</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </form>
      </div>
    </div>
  );
}
