import { useState } from "react";
import { BookOpen, History, KeyRound, LogOut, QrCode, RefreshCw } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useStudent } from "../../context/StudentContext";
import { ChangePasswordModal } from "../../components/ChangePasswordModal";
import { Modal } from "../../components/ui/Modal";
import { Alert } from "../../components/ui/Alert";

const STUDENT_TABS = [
  { id: "home", label: "Học phần", Icon: BookOpen },
  { id: "scan", label: "Quét QR", Icon: QrCode },
  { id: "history", label: "Lịch sử", Icon: History },
];

const VIEW_TITLES = {
  home: "Tổng quan điểm danh",
  scan: "Quét QR điểm danh",
  history: "Lịch sử điểm danh",
};

function getInitials(fullName) {
  if (!fullName) return "SV";
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function StudentLayout({ children }) {
  const { user, logout } = useAuth();
  const {
    overview,
    loading,
    refreshing,
    error,
    activeView,
    navigateTab,
    loadOverview,
    showInitialPasswordReminder,
    setShowInitialPasswordReminder,
  } = useStudent();

  const [passwordOpen, setPasswordOpen] = useState(false);

  const student = overview?.student;
  const displayName = student?.fullName || user?.fullName || "Sinh viên";
  const studentCode = student?.studentCode || user?.studentCode || "";
  const classCode = student?.studentClass?.code || "";

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-[#152a42] pb-[calc(80px+env(safe-area-inset-bottom))] md:pb-0">
      <header className="border-b-[3px] border-[#0288d1] bg-[#002855] text-white">
        <div className="mx-auto flex min-h-[60px] max-w-[1140px] items-center justify-between gap-2 px-4 py-2 sm:min-h-[64px] sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0288d1]/25 text-xs font-bold text-[#8bdcff] ring-1 ring-[#29b6f6]/40 sm:hidden"
              aria-hidden="true"
            >
              {getInitials(displayName)}
            </span>
            <div className="min-w-0 sm:flex sm:items-center sm:gap-2.5">
              <span className="block truncate text-[16px] font-bold tracking-tight text-white sm:text-[18.5px]">
                <span className="sm:hidden">{displayName}</span>
                <span className="hidden sm:inline">Điểm danh QR</span>
              </span>
              <span className="block truncate text-[12px] font-medium text-[#b8dff7] sm:hidden">
                {studentCode || "Sinh viên"}
                {classCode ? ` · ${classCode}` : ""}
              </span>
              <span className="hidden rounded-md bg-[#0288d1]/25 px-2 py-0.5 text-xs font-semibold text-[#c5e8ff] ring-1 ring-[#29b6f6]/35 sm:inline-flex">
                Sinh viên
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <div className="hidden items-center gap-2.5 sm:flex">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0288d1]/25 text-xs font-bold text-[#8bdcff] ring-1 ring-[#29b6f6]/40"
                aria-hidden="true"
              >
                {getInitials(displayName)}
              </span>
              <span className="text-sm font-semibold text-[#e3eeff]">
                {displayName}
                {studentCode ? ` - ${studentCode}` : ""}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPasswordOpen(true)}
              aria-label="Đổi mật khẩu"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[13px] font-semibold text-white transition hover:bg-white/15 sm:min-h-[40px] sm:min-w-0 sm:px-3 sm:text-[13.5px]"
            >
              <KeyRound className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Đổi mật khẩu</span>
            </button>

            <button
              type="button"
              onClick={logout}
              aria-label="Đăng xuất"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[13px] font-semibold text-white transition hover:bg-white/15 sm:min-h-[40px] sm:min-w-0 sm:px-3 sm:text-[13.5px]"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      {/* Desktop / Tablet Top Nav + Mobile Fixed Bottom Nav */}
      <nav
        aria-label="Điều hướng sinh viên"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#d6e0eb] bg-white/95 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-0 shadow-[0_-4px_18px_rgba(0,40,85,0.08)] backdrop-blur-sm md:static md:border-b md:border-t-0 md:bg-white md:px-0 md:py-0 md:shadow-none"
      >
        <div className="mx-auto flex max-w-[1140px] justify-around gap-1 md:justify-start md:px-6 lg:px-8">
          {STUDENT_TABS.map(({ id, label, Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigateTab(id)}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-[54px] flex-1 flex-col items-center justify-center gap-1 border-t-[2.5px] px-2 pt-1.5 pb-1 text-[12px] font-semibold transition active:scale-[0.97] md:min-h-[48px] md:flex-initial md:flex-row md:gap-2 md:border-b-[2.5px] md:border-t-0 md:px-4 md:py-2.5 md:text-[14px] ${
                  active
                    ? "border-[#0288d1] text-[#002855]"
                    : "border-transparent text-[#4e647b] hover:text-[#152a42] md:hover:border-[#b8d0e8]"
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 md:h-[18px] md:w-[18px] ${active ? "text-[#0288d1]" : ""}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <main className="mx-auto w-full max-w-[1140px] px-3.5 py-3.5 sm:px-6 sm:py-5 lg:px-8">
        {error ? (
          <div className="mb-4 space-y-3">
            <Alert tone="error" message={error} />
            {!overview ? (
              <button
                type="button"
                onClick={() => loadOverview()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0288d1] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0277bd]"
              >
                Thử lại
              </button>
            ) : null}
          </div>
        ) : null}

        {loading && !overview ? (
          <div className="space-y-4">
            <div className="h-32 animate-pulse rounded-xl bg-slate-200/70" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="h-20 animate-pulse rounded-xl bg-slate-200/70" />
              ))}
            </div>
            <div className="h-60 animate-pulse rounded-xl bg-slate-200/70" />
          </div>
        ) : overview ? (
          <>
            <header className="mb-3.5 flex items-center justify-between gap-2.5 sm:mb-4">
              <div className="min-w-0">
                <h1 className="truncate text-[19px] font-bold tracking-tight text-[#002855] sm:text-2xl">
                  {VIEW_TITLES[activeView]}
                </h1>
                <p className="mt-0.5 hidden text-sm text-[#4e647b] sm:block">
                  {displayName}
                  {studentCode ? ` · MSSV ${studentCode}` : ""}
                  {classCode ? ` · ${classCode}` : ""}
                </p>
              </div>

              <button
                type="button"
                onClick={() => loadOverview()}
                disabled={refreshing}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-[#c6d4e4] bg-white px-3 py-2 text-xs font-semibold text-[#152a42] transition hover:bg-[#edf4fb] disabled:opacity-60 sm:min-h-[40px] sm:px-3.5 sm:text-sm"
              >
                <RefreshCw className={`h-4 w-4 text-[#0288d1] ${refreshing ? "animate-spin" : ""}`} />
                <span>{refreshing ? "Đang tải..." : "Tải lại"}</span>
              </button>
            </header>

            {children}
          </>
        ) : null}
      </main>

      <ChangePasswordModal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        title="Đổi mật khẩu sinh viên"
      />

      <Modal
        open={showInitialPasswordReminder}
        onClose={() => setShowInitialPasswordReminder(false)}
        title="Bảo vệ tài khoản"
        maxWidth="max-w-md"
      >
        <p className="text-sm leading-relaxed text-[#4e647b]">
          Bạn đang sử dụng mật khẩu ban đầu. Hãy đổi mật khẩu để bảo vệ tài khoản điểm danh của bạn.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowInitialPasswordReminder(false)}
            className="min-h-[40px] rounded-[9px] border border-[#c6d4e4] px-4 py-2 text-sm font-semibold text-[#152a42] hover:bg-slate-50"
          >
            Để sau
          </button>
          <button
            type="button"
            onClick={() => {
              setShowInitialPasswordReminder(false);
              setPasswordOpen(true);
            }}
            className="min-h-[40px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064985]"
          >
            Đổi mật khẩu
          </button>
        </div>
      </Modal>
    </div>
  );
}
