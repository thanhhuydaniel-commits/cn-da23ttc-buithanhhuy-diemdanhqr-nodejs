import { useEffect, useState } from "react";
import { BookOpen, KeyRound, LogOut } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { ChangePasswordModal } from "../../components/ChangePasswordModal";
import { Modal } from "../../components/ui/Modal";

export function LecturerLayout({ isHome, onGoHome, children }) {
  const { user, logout, claimInitialPasswordReminder } = useAuth();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);

  useEffect(() => {
    if (!user?.usesInitialPassword) return;
    let cancelled = false;
    claimInitialPasswordReminder().then((shouldShow) => {
      if (!cancelled && shouldShow) {
        setReminderOpen(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [claimInitialPasswordReminder, user?.usesInitialPassword]);

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-[#152a42]">
      <header className="border-b-[3px] border-[#0288d1] bg-[#002855] text-white">
        <div className="mx-auto flex min-h-[64px] max-w-[1240px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[18.5px] font-bold tracking-tight text-white">Điểm danh QR</span>
            <span className="rounded-md bg-[#0288d1]/25 px-2 py-0.5 text-xs font-semibold text-[#c5e8ff] ring-1 ring-[#29b6f6]/35">
              Giảng viên
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-[14px]">
            <span className="hidden font-semibold text-[#e3eeff] sm:inline">{user?.fullName}</span>
            <button
              type="button"
              onClick={() => setPasswordOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[13.5px] font-semibold text-white transition hover:bg-white/15"
            >
              <KeyRound className="h-4 w-4" />
              <span>Đổi mật khẩu</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[13.5px] font-semibold text-white transition hover:bg-white/15"
            >
              <LogOut className="h-4 w-4" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <nav className="border-b border-[#dce5ee] bg-white" aria-label="Điều hướng giảng viên">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-1 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onGoHome}
            aria-current={isHome ? "page" : undefined}
            className={`inline-flex min-h-[48px] items-center gap-2 border-b-[2.5px] px-4 py-2.5 text-[14.5px] font-semibold transition ${
              isHome
                ? "border-[#0288d1] text-[#002855]"
                : "border-transparent text-[#4e647b] hover:border-[#b8d0e8] hover:text-[#152a42]"
            }`}
          >
            <BookOpen className={`h-[18px] w-[18px] shrink-0 ${isHome ? "text-[#0288d1]" : ""}`} />
            <span>Lớp học phần</span>
          </button>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-[1240px] px-4 py-4 sm:px-6 sm:py-5 lg:px-8">
        {children}
      </main>

      <ChangePasswordModal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        title="Đổi mật khẩu giảng viên"
      />

      <Modal
        open={reminderOpen}
        onClose={() => setReminderOpen(false)}
        title="Bảo vệ tài khoản"
        maxWidth="max-w-md"
      >
        <p className="text-sm leading-relaxed text-[#4e647b]">
          Bạn đang sử dụng mật khẩu ban đầu. Hãy đổi mật khẩu để bảo vệ tài khoản giảng viên.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setReminderOpen(false)}
            className="min-h-[40px] rounded-[9px] border border-[#c6d4e4] px-4 py-2 text-sm font-semibold text-[#152a42] hover:bg-slate-50"
          >
            Để sau
          </button>
          <button
            type="button"
            onClick={() => {
              setReminderOpen(false);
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
