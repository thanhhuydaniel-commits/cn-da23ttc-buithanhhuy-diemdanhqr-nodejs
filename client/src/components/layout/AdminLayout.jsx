import { useState } from "react";
import { BookOpen, FileSpreadsheet, GraduationCap, KeyRound, LogOut, Users } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { ChangePasswordModal } from "../ChangePasswordModal";

export const ADMIN_TABS = [
  { id: "accounts", label: "Tài khoản", Icon: Users },
  { id: "classes", label: "Lớp sinh viên", Icon: GraduationCap },
  { id: "excel", label: "Nhập Excel", Icon: FileSpreadsheet },
  { id: "subjects", label: "Môn học", Icon: BookOpen },
];

export function AdminLayout({ activeTab, onTabChange, children }) {
  const { user, logout } = useAuth();
  const [passwordOpen, setPasswordOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-[#152a42]">
      <header className="border-b-[3px] border-[#0288d1] bg-[#002855] text-white">
        <div className="mx-auto flex min-h-[64px] max-w-[1240px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[18.5px] font-bold tracking-tight text-white">Điểm danh QR</span>
            <span className="rounded-md bg-[#0288d1]/25 px-2 py-0.5 text-xs font-semibold text-[#c5e8ff] ring-1 ring-[#29b6f6]/35">
              Quản trị viên
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[14px]">
            <span className="truncate font-semibold text-[#e3eeff]">{user?.fullName}</span>
            <button
              type="button"
              onClick={() => setPasswordOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[13.5px] font-semibold text-white transition hover:bg-white/15"
            >
              <KeyRound className="h-4 w-4 shrink-0" />
              Đổi mật khẩu
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[13.5px] font-semibold text-white transition hover:bg-white/15"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      <nav className="border-b border-[#dce5ee] bg-white" aria-label="Chức năng quản trị">
        <div className="mx-auto flex max-w-[1240px] flex-nowrap gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
          {ADMIN_TABS.map(({ id, label, Icon }) => {
            const active = id === activeTab;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap border-b-[2.5px] px-4 py-2.5 text-[14.5px] font-semibold transition ${
                  active
                    ? "border-[#0288d1] text-[#002855]"
                    : "border-transparent text-[#4e647b] hover:border-[#b8d0e8] hover:text-[#152a42]"
                }`}
              >
                <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-[#0288d1]" : ""}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <main className="mx-auto w-full max-w-[1240px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
        {children}
      </main>

      <ChangePasswordModal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        title="Đổi mật khẩu quản trị"
      />
    </div>
  );
}
