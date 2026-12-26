import { lazy, Suspense, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LoginPage } from "./pages/LoginPage";
import { AdminLayout } from "./components/layout/AdminLayout";
import { AccountsSection } from "./features/accounts/AccountsSection";
import { StudentClassesSection } from "./features/classes/StudentClassesSection";
import { ExcelImportSection } from "./features/excel/ExcelImportSection";
import { SubjectsSection } from "./features/subjects/SubjectsSection";

const StudentPortal = lazy(() =>
  import("./features/student/StudentPortal").then((mod) => ({ default: mod.StudentPortal }))
);

const LecturerPortal = lazy(() =>
  import("./features/lecturer/LecturerPortal").then((mod) => ({ default: mod.LecturerPortal }))
);

function AdminShell() {
  const [activeTab, setActiveTab] = useState("accounts");

  return (
    <AdminLayout activeTab={activeTab} onTabChange={setActiveTab}>
      {activeTab === "accounts" ? (
        <AccountsSection />
      ) : activeTab === "classes" ? (
        <StudentClassesSection />
      ) : activeTab === "excel" ? (
        <ExcelImportSection />
      ) : (
        <SubjectsSection />
      )}
    </AdminLayout>
  );
}

function AppRouter() {
  const { user, loading, logout } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] text-sm text-slate-600">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  if (user.role === "ADMIN") {
    return <AdminShell />;
  }

  if (user.role === "STUDENT") {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#f4f7fb] text-sm text-[#4e647b]">
            Đang tải cổng sinh viên...
          </div>
        }
      >
        <StudentPortal />
      </Suspense>
    );
  }

  if (user.role === "LECTURER") {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#f4f7fb] text-sm text-[#4e647b]">
            Đang tải cổng giảng viên...
          </div>
        }
      >
        <LecturerPortal />
      </Suspense>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-semibold text-slate-900">Vai trò chưa được hỗ trợ trên giao diện này</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Bạn đang đăng nhập với vai trò <strong>{user.role}</strong> ({user.email}). Vui lòng đăng xuất để đổi tài khoản Quản trị hoặc Sinh viên.
        </p>
        <button
          type="button"
          onClick={logout}
          className="mt-5 w-full rounded-lg bg-[#002855] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#001b3a]"
        >
          Đăng xuất để đổi tài khoản
        </button>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
