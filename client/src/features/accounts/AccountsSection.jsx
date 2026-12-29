import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Eye,
  EyeOff,
  Filter,
  Hash,
  KeyRound,
  Lock,
  Mail,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Unlock,
  User,
  UserPlus,
} from "lucide-react";
import { api } from "../../lib/api";
import { Alert } from "../../components/ui/Alert";
import { Modal } from "../../components/ui/Modal";
import { SearchableSelect } from "../../components/ui/SearchableSelect";

const ROLE_TABS = [
  { id: "", label: "Tất cả tài khoản" },
  { id: "STUDENT", label: "Sinh viên" },
  { id: "LECTURER", label: "Giảng viên" },
];

const EMAIL_DOMAIN_BY_ROLE = {
  STUDENT: "@st.tvu.edu.vn",
  LECTURER: "@tvu.edu.vn",
};

function extractEmailPrefix(rawEmail, requiredDomain) {
  const trimmed = String(rawEmail || "").trim().toLowerCase();
  if (!trimmed) return "";
  if (requiredDomain && trimmed.endsWith(requiredDomain)) {
    return trimmed.slice(0, -requiredDomain.length);
  }
  const atIndex = trimmed.indexOf("@");
  return atIndex === -1 ? trimmed : trimmed.slice(0, atIndex);
}

function buildRoleEmail(rawPrefix, role) {
  const requiredDomain = EMAIL_DOMAIN_BY_ROLE[role];
  const roleLabel = role === "STUDENT" ? "sinh viên" : "giảng viên";
  const trimmed = String(rawPrefix || "").trim().toLowerCase();

  if (!trimmed) {
    return { error: "Vui lòng nhập tên email trước ký tự @." };
  }

  let localPart = trimmed;
  if (trimmed.includes("@")) {
    if (!trimmed.endsWith(requiredDomain)) {
      return { error: `Email ${roleLabel} chỉ được dùng đuôi ${requiredDomain}.` };
    }
    localPart = trimmed.slice(0, -requiredDomain.length);
  }

  if (!localPart || /\s/.test(localPart) || localPart.includes("@")) {
    return { error: "Phần tên email không hợp lệ (không chứa khoảng trắng hoặc nhiều ký tự @)." };
  }

  return { email: `${localPart}${requiredDomain}` };
}

function previewRoleEmail(rawPrefix, role, fallbackPrefix) {
  const requiredDomain = EMAIL_DOMAIN_BY_ROLE[role] || "@st.tvu.edu.vn";
  const trimmed = String(rawPrefix || "").trim().toLowerCase();
  if (!trimmed) return `${fallbackPrefix}${requiredDomain}`;
  if (trimmed.endsWith(requiredDomain)) return trimmed;
  return `${trimmed}${requiredDomain}`;
}

function StatusBadge({ account }) {
  let cls = "bg-[#fff1cf] text-[#765005]";
  let label = "Đã khóa";
  if (account.isDeleted) {
    cls = "bg-[#fcebef] text-[#9a303d]";
    label = "Đã xóa";
  } else if (account.isActive) {
    cls = "bg-[#e0f4ea] text-[#126344]";
    label = "Đang hoạt động";
  } else if (account.stoppedByClassClosure) {
    cls = "bg-[#edf2f7] text-[#3a536b]";
    label = "Ngừng theo lớp";
  }

  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

function RowActionDropdown({ account, onEdit, onResetPassword, onToggleStatus, onDelete }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, right: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        btnRef.current &&
        !btnRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    }
    function handleKey(e) {
      if (e.key === "Escape") setOpen(false);
    }
    function handleScroll() {
      setOpen(false);
    }
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open]);

  function toggleMenu() {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom;
      const top = spaceBelow < 210 ? Math.max(8, rect.top - 190) : rect.bottom + 6;
      setCoords({ top, right: Math.max(8, window.innerWidth - rect.right) });
    }
    setOpen(true);
  }

  return (
    <div className="inline-block text-left">
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        onClick={toggleMenu}
        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[9px] border px-3 py-1.5 text-[13.5px] font-semibold transition ${
          open
            ? "border-[#a4c8e8] bg-[#e9f2fc] text-[#073f77]"
            : "border-[#c6d4e4] bg-white text-[#152a42] hover:bg-[#edf4fb]"
        }`}
      >
        Thao tác
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div
          ref={menuRef}
          style={{ top: coords.top, right: coords.right }}
          className="fixed z-40 grid w-[215px] gap-0.5 rounded-[10px] border border-[#bed0e2] bg-white p-1.5 shadow-[0_8px_25px_rgba(0,40,85,0.12)]"
        >
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onEdit(account);
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] font-semibold text-[#152a42] hover:bg-[#edf4fb]"
          >
            <Pencil className="h-4 w-4 text-[#4e647b]" />
            Sửa thông tin
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onResetPassword(account);
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] font-semibold text-[#152a42] hover:bg-[#edf4fb]"
          >
            <KeyRound className="h-4 w-4 text-[#4e647b]" />
            Đặt lại mật khẩu
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onToggleStatus(account);
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] font-semibold text-[#152a42] hover:bg-[#edf4fb]"
          >
            {account.isActive ? (
              <Lock className="h-4 w-4 text-[#8a4c13]" />
            ) : (
              <Unlock className="h-4 w-4 text-[#126344]" />
            )}
            {account.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}
          </button>
          {account.role === "STUDENT" ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onDelete(account);
              }}
              className="flex min-h-[40px] w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13.5px] font-semibold text-[#9a303d] hover:bg-[#fcebef]"
            >
              <Trash2 className="h-4 w-4" />
              Xóa vào thùng rác
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function AccountsSection() {
  const [users, setUsers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [kpi, setKpi] = useState({
    totalAccounts: null,
    activeStudents: null,
    lecturers: null,
    attention: null,
  });
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [roleFilter, setRoleFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [feedback, setFeedback] = useState({ tone: "info", message: "" });

  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [resetUser, setResetUser] = useState(null);
  const [deleteUser, setDeleteUser] = useState(null);

  const loadMetadataAndKpi = useCallback(async () => {
    try {
      const [clsRes, allRes, activeStuRes, lecRes, lockedRes, endedRes, deletedRes] =
        await Promise.all([
          api.get("/api/admin/student-classes"),
          api.get("/api/admin/users?page=1&pageSize=1"),
          api.get("/api/admin/users?page=1&pageSize=1&role=STUDENT&status=active"),
          api.get("/api/admin/users?page=1&pageSize=1&role=LECTURER"),
          api.get("/api/admin/users?page=1&pageSize=1&status=locked"),
          api.get("/api/admin/users?page=1&pageSize=1&status=ended"),
          api.get("/api/admin/users?page=1&pageSize=1&status=deleted"),
        ]);

      setClasses(clsRes.classes || []);
      setKpi({
        totalAccounts: allRes.total ?? 0,
        activeStudents: activeStuRes.total ?? 0,
        lecturers: lecRes.total ?? 0,
        attention: (lockedRes.total ?? 0) + (endedRes.total ?? 0) + (deletedRes.total ?? 0),
      });
    } catch {
      // handled when loading users
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "15",
      });
      if (roleFilter) params.set("role", roleFilter);
      if (classFilter && roleFilter !== "LECTURER") params.set("studentClassId", classFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (searchQuery) params.set("q", searchQuery);

      const data = await api.get(`/api/admin/users?${params.toString()}`);
      setUsers(data.users || []);
      setTotalPages(Math.max(1, data.totalPages || 1));
    } catch (err) {
      setFeedback({ tone: "error", message: err.message || "Không tải được danh sách tài khoản." });
    } finally {
      setLoading(false);
    }
  }, [page, roleFilter, classFilter, statusFilter, searchQuery]);

  useEffect(() => {
    loadMetadataAndKpi();
  }, [loadMetadataAndKpi]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  function refreshAll() {
    loadMetadataAndKpi();
    loadUsers();
  }

  async function handleToggleStatus(account) {
    setFeedback({ tone: "info", message: "" });
    try {
      const data = await api.patch(`/api/admin/users/${account.id}/status`, {
        isActive: !account.isActive,
      });
      setFeedback({ tone: "success", message: data.message });
      refreshAll();
    } catch (err) {
      setFeedback({ tone: "error", message: err.message });
    }
  }

  async function handleRestore(account) {
    setFeedback({ tone: "info", message: "" });
    try {
      const data = await api.post(`/api/admin/users/${account.id}/restore`, {});
      setFeedback({ tone: "success", message: data.message });
      refreshAll();
    } catch (err) {
      setFeedback({ tone: "error", message: err.message });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex min-h-[46px] flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold leading-tight tracking-tight text-[#002855] sm:text-[1.75rem]">
          Quản lý tài khoản
        </h1>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0288d1] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0277bd]"
        >
          <Plus className="h-[18px] w-[18px]" />
          Tạo tài khoản
        </button>
      </div>

      <section
        className="grid grid-cols-2 overflow-hidden rounded-xl border border-[#d6e0eb] bg-white lg:grid-cols-4"
        aria-label="Tổng quan tài khoản"
      >
        <div className="px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#002855]" aria-hidden="true" />
            <span className="text-[13px] font-semibold text-[#4e647b]">Tổng tài khoản</span>
          </div>
          <strong className="mt-1 block text-[26px] font-bold leading-tight tabular-nums text-[#002855] sm:text-[30px]">
            {kpi.totalAccounts ?? "—"}
          </strong>
        </div>

        <div className="border-l border-[#e6eef7] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#0288d1]" aria-hidden="true" />
            <span className="text-[13px] font-semibold text-[#4e647b]">Sinh viên hoạt động</span>
          </div>
          <strong className="mt-1 block text-[26px] font-bold leading-tight tabular-nums text-[#0288d1] sm:text-[30px]">
            {kpi.activeStudents ?? "—"}
          </strong>
        </div>

        <div className="border-t border-[#e6eef7] px-4 py-3 sm:px-5 sm:py-3.5 lg:border-l lg:border-t-0">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#126344]" aria-hidden="true" />
            <span className="text-[13px] font-semibold text-[#4e647b]">Giảng viên</span>
          </div>
          <strong className="mt-1 block text-[26px] font-bold leading-tight tabular-nums text-[#126344] sm:text-[30px]">
            {kpi.lecturers ?? "—"}
          </strong>
        </div>

        <div className="border-l border-t border-[#e6eef7] px-4 py-3 sm:px-5 sm:py-3.5 lg:border-t-0">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#8a4c13]" aria-hidden="true" />
            <span className="text-[13px] font-semibold text-[#4e647b]">Đã khóa hoặc xóa</span>
          </div>
          <strong className="mt-1 block text-[26px] font-bold leading-tight tabular-nums text-[#8a4c13] sm:text-[30px]">
            {kpi.attention ?? "—"}
          </strong>
        </div>
      </section>

      <Alert
        tone={feedback.tone}
        message={feedback.message}
        onDismiss={() => setFeedback({ tone: "info", message: "" })}
      />

      <div className="rounded-xl border border-[#d6e0eb] bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap gap-1.5 border-b border-[#dce5ee] pb-3.5" role="group" aria-label="Lọc theo vai trò">
          {ROLE_TABS.map((tab) => {
            const active = roleFilter === tab.id;
            return (
              <button
                key={tab.id || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setRoleFilter(tab.id);
                  if (tab.id === "LECTURER") setClassFilter("");
                  setPage(1);
                }}
                className={`min-h-[40px] whitespace-nowrap rounded-[9px] border px-3.5 py-1.5 text-sm font-semibold transition ${
                  active
                    ? "border-[#bcd8f1] bg-[#e9f2fc] text-[#073f77]"
                    : "border-transparent text-[#4e647b] hover:bg-[#edf4fb] hover:text-[#152a42]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearchQuery(searchInput.trim());
            setPage(1);
          }}
          className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-12"
        >
          <div className="lg:col-span-3">
            <label htmlFor="acc-search" className="mb-1 block text-sm font-semibold text-[#152a42]">
              Tìm tài khoản
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
              <input
                id="acc-search"
                type="search"
                value={searchInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchInput(val);
                  if (val === "" && searchQuery !== "") {
                    setSearchQuery("");
                    setPage(1);
                  }
                }}
                placeholder="Họ tên, email hoặc MSSV"
                className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
              />
            </div>
          </div>

          <div className="lg:col-span-3">
            <SearchableSelect
              label="Lớp sinh viên"
              labelClassName="mb-1 block text-sm font-semibold text-[#152a42]"
              value={classFilter}
              disabled={roleFilter === "LECTURER"}
              placeholder="Tất cả các lớp"
              searchable
              searchPlaceholder="Tìm mã hoặc tên lớp..."
              options={classes.map((c) => ({
                value: c.id,
                label: `${c.code} — ${c.name}`,
              }))}
              onChange={(val) => {
                setClassFilter(val);
                if (val && roleFilter !== "STUDENT") setRoleFilter("STUDENT");
                setPage(1);
              }}
            />
          </div>

          <div className="lg:col-span-3">
            <SearchableSelect
              label="Trạng thái"
              labelClassName="mb-1 block text-sm font-semibold text-[#152a42]"
              value={statusFilter}
              placeholder="Tất cả (chưa xóa)"
              searchable={false}
              options={[
                { value: "active", label: "Đang hoạt động" },
                { value: "locked", label: "Đã khóa" },
                { value: "ended", label: "Ngừng do kết thúc lớp" },
                { value: "deleted", label: "Đã xóa vào thùng rác" },
              ]}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
            />
          </div>

          <div className="flex items-end gap-2 lg:col-span-3">
            <button
              type="submit"
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#0759a2] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#064985]"
            >
              <Filter className="h-3.5 w-3.5 shrink-0" />
              Tìm kiếm
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setSearchQuery("");
                setRoleFilter("");
                setClassFilter("");
                setStatusFilter("");
                setPage(1);
              }}
              className="min-h-[42px] whitespace-nowrap rounded-[9px] border border-[#c6d4e4] bg-white px-3.5 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
            >
              Bỏ lọc
            </button>
          </div>
        </form>

        <div className="overflow-x-auto rounded-[10px] border border-[#dce5ee]">
          <table className="w-full min-w-[780px] text-left text-[14px]">
            <thead className="border-b border-[#dce5ee] bg-[#f0f5fb] text-[13.5px] font-bold text-[#304e6b]">
              <tr>
                <th className="whitespace-nowrap px-4 py-3">Họ tên / Email</th>
                <th className="whitespace-nowrap px-4 py-3">Vai trò</th>
                <th className="whitespace-nowrap px-4 py-3">MSSV / Lớp</th>
                <th className="whitespace-nowrap px-4 py-3">Trạng thái</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce5ee]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[#4e647b]">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[#4e647b]">
                    Không tìm thấy tài khoản nào phù hợp.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#f7faff]">
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-semibold text-[#152a42]">{u.fullName}</p>
                      <p className="text-[13px] text-[#4e647b]">{u.email}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold ${
                          u.role === "STUDENT"
                            ? "bg-[#e9f2fc] text-[#164c7e]"
                            : "bg-[#f1edf7] text-[#553c78]"
                        }`}
                      >
                        {u.role === "STUDENT" ? "Sinh viên" : "Giảng viên"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                      {u.role === "STUDENT" ? (
                        <div>
                          <p className="font-semibold text-[#152a42]">{u.studentCode || "—"}</p>
                          <p className="text-[13px] text-[#4e647b]">{u.studentClass?.code || "Chưa gán lớp"}</p>
                          {u.lastClassTransfer ? (
                            <p className="text-[12px] text-[#4e647b]">
                              Chuyển: {u.lastClassTransfer.fromClassCode} → {u.lastClassTransfer.toClassCode}
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-[#4e647b]">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge account={u} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {u.isDeleted ? (
                        <button
                          type="button"
                          onClick={() => handleRestore(u)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[13.5px] font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Khôi phục
                        </button>
                      ) : (
                        <RowActionDropdown
                          account={u}
                          onEdit={setEditUser}
                          onResetPassword={setResetUser}
                          onToggleStatus={handleToggleStatus}
                          onDelete={setDeleteUser}
                        />
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between text-sm text-[#4e647b]">
          <span className="tabular-nums font-medium">
            Trang {page} / {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[38px] rounded-[9px] border border-[#c6d4e4] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#152a42] hover:bg-[#edf4fb] disabled:opacity-40"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[38px] rounded-[9px] border border-[#c6d4e4] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#152a42] hover:bg-[#edf4fb] disabled:opacity-40"
            >
              Sau
            </button>
          </div>
        </div>
      </div>

      <CreateUserModal
        open={createOpen}
        classes={classes}
        onClose={() => setCreateOpen(false)}
        onCreated={(msg) => {
          setFeedback({ tone: "success", message: msg });
          refreshAll();
        }}
      />

      <EditUserModal
        user={editUser}
        onClose={() => setEditUser(null)}
        onSaved={(msg) => {
          setFeedback({ tone: "success", message: msg });
          refreshAll();
        }}
      />

      <ResetPasswordModal
        user={resetUser}
        onClose={() => setResetUser(null)}
        onReset={(msg) => {
          setFeedback({ tone: "success", message: msg });
          refreshAll();
        }}
      />

      <DeleteStudentModal
        user={deleteUser}
        onClose={() => setDeleteUser(null)}
        onDeleted={(msg) => {
          setFeedback({ tone: "success", message: msg });
          refreshAll();
        }}
      />
    </div>
  );
}

function CreateUserModal({ open, classes, onClose, onCreated }) {
  const [role, setRole] = useState("STUDENT");
  const [fullName, setFullName] = useState("");
  const [emailPrefix, setEmailPrefix] = useState("");
  const [studentCode, setStudentCode] = useState("");
  const [studentClassId, setStudentClassId] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const studentDomain = EMAIL_DOMAIN_BY_ROLE.STUDENT;
  const studentEmailPreview = `${studentCode.trim() || "mssv"}${studentDomain}`;
  const lecturerDomain = EMAIL_DOMAIN_BY_ROLE.LECTURER;
  const lecturerExamplePrefix = "khacquoc";

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    let resolvedEmail = "";
    let cleanStudentCode = "";

    if (role === "STUDENT") {
      cleanStudentCode = studentCode.trim();
      if (!cleanStudentCode || !/^\d+$/.test(cleanStudentCode)) {
        setError("MSSV chỉ được gồm chữ số.");
        return;
      }
      if (!studentClassId) {
        setError("Vui lòng chọn lớp sinh viên.");
        return;
      }
      resolvedEmail = `${cleanStudentCode}${EMAIL_DOMAIN_BY_ROLE.STUDENT}`;
    } else {
      const emailCheck = buildRoleEmail(emailPrefix, "LECTURER");
      if (emailCheck.error) {
        setError(emailCheck.error);
        return;
      }
      resolvedEmail = emailCheck.email;
    }

    setSubmitting(true);
    try {
      const payload = { fullName, email: resolvedEmail, role, password };
      if (role === "STUDENT") {
        payload.studentCode = cleanStudentCode;
        payload.studentClassId = studentClassId;
      }
      const data = await api.post("/api/admin/users", payload);
      setFullName("");
      setEmailPrefix("");
      setStudentCode("");
      setStudentClassId("");
      setPassword("");
      setRole("STUDENT");
      onClose();
      onCreated(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} icon={UserPlus} title="Tạo tài khoản mới">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Alert tone="error" message={error} onDismiss={() => setError("")} />
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-[#152a42]">Vai trò</span>
          <div
            role="group"
            aria-label="Vai trò tài khoản"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#dce5ee] bg-[#f4f7fb] p-1"
          >
            {[
              { value: "STUDENT", label: "Sinh viên" },
              { value: "LECTURER", label: "Giảng viên" },
            ].map((opt) => {
              const active = role === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRole(opt.value)}
                  className={`min-h-[38px] rounded-[8px] px-3 py-1.5 text-sm font-semibold transition ${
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
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Họ và tên</label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nguyễn Văn A"
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
          </div>
        </div>
        {role === "STUDENT" ? (
          <>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">MSSV</label>
              <div className="flex min-h-[42px] overflow-hidden rounded-[9px] border border-[#c6d4e4] bg-white focus-within:border-[#0759a2] focus-within:ring-2 focus-within:ring-[#0759a2]/20">
                <div className="relative flex-1 min-w-0">
                  <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
                  <input
                    required
                    autoComplete="off"
                    inputMode="numeric"
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    placeholder="Nhập MSSV"
                    className="h-full min-h-[40px] w-full border-0 bg-transparent py-2 pl-9 pr-3 text-sm tabular-nums text-[#152a42] outline-none"
                  />
                </div>
                <span className="inline-flex shrink-0 items-center border-l border-[#c6d4e4] bg-[#eef4fb] px-3 text-sm font-semibold text-[#073f77]">
                  {studentDomain}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#4e647b]">
                Email tự động tạo: <strong className="text-[#152a42]">{studentEmailPreview}</strong>
              </p>
            </div>
            <SearchableSelect
              label="Lớp sinh viên"
              labelClassName="mb-1.5 block text-sm font-semibold text-[#152a42]"
              value={studentClassId}
              placeholder="-- Chọn lớp --"
              searchable
              searchPlaceholder="Tìm mã hoặc tên lớp..."
              options={classes.map((c) => ({
                value: c.id,
                label: `${c.code} — ${c.name}`,
              }))}
              onChange={setStudentClassId}
            />
          </>
        ) : (
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Email</label>
            <div className="flex min-h-[42px] overflow-hidden rounded-[9px] border border-[#c6d4e4] bg-white focus-within:border-[#0759a2] focus-within:ring-2 focus-within:ring-[#0759a2]/20">
              <div className="relative flex-1 min-w-0">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
                <input
                  type="text"
                  required
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={emailPrefix}
                  onChange={(e) => setEmailPrefix(e.target.value)}
                  placeholder={lecturerExamplePrefix}
                  className="h-full min-h-[40px] w-full border-0 bg-transparent py-2 pl-9 pr-3 text-sm text-[#152a42] outline-none"
                />
              </div>
              <span className="inline-flex shrink-0 items-center border-l border-[#c6d4e4] bg-[#eef4fb] px-3 text-sm font-semibold text-[#073f77]">
                {lecturerDomain}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#4e647b]">
              Email sẽ được tạo: <strong className="text-[#152a42]">{previewRoleEmail(emailPrefix, "LECTURER", lecturerExamplePrefix)}</strong>
            </p>
          </div>
        )}
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Mật khẩu ban đầu (tối thiểu 8 ký tự)</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              type={showPass ? "text" : "password"}
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-10 text-sm text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              aria-label={showPass ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[#4e647b] transition hover:bg-slate-100 hover:text-[#152a42]"
            >
              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#064985] disabled:opacity-60"
          >
            {submitting ? "Đang tạo..." : "Tạo tài khoản"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditUserModal({ user, onClose, onSaved }) {
  const [fullName, setFullName] = useState("");
  const [emailPrefix, setEmailPrefix] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const requiredDomain = EMAIL_DOMAIN_BY_ROLE[user?.role] || "@st.tvu.edu.vn";
  const hasOldDomain = Boolean(user?.email && !user.email.toLowerCase().endsWith(requiredDomain));

  useEffect(() => {
    if (user) {
      const domain = EMAIL_DOMAIN_BY_ROLE[user.role] || "@st.tvu.edu.vn";
      setFullName(user.fullName || "");
      setEmailPrefix(extractEmailPrefix(user.email, domain));
      setError("");
    }
  }, [user]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) return;
    setError("");
    const emailCheck = buildRoleEmail(emailPrefix, user.role);
    if (emailCheck.error) {
      setError(emailCheck.error);
      return;
    }
    setSubmitting(true);
    try {
      const data = await api.patch(`/api/admin/users/${user.id}`, {
        fullName,
        email: emailCheck.email,
      });
      onClose();
      onSaved(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={Boolean(user)} onClose={onClose} icon={Pencil} title="Cập nhật thông tin tài khoản">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Alert tone="error" message={error} onDismiss={() => setError("")} />
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Họ và tên</label>
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-2 text-sm text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Email</label>
          <div className="flex min-h-[42px] overflow-hidden rounded-[9px] border border-[#c6d4e4] bg-white focus-within:border-[#0759a2] focus-within:ring-2 focus-within:ring-[#0759a2]/20">
            <div className="relative flex-1 min-w-0">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
              <input
                type="text"
                required
                autoCapitalize="none"
                spellCheck={false}
                value={emailPrefix}
                onChange={(e) => setEmailPrefix(e.target.value)}
                className="h-full min-h-[40px] w-full border-0 bg-transparent py-2 pl-9 pr-3 text-sm text-[#152a42] outline-none"
              />
            </div>
            <span className="inline-flex shrink-0 items-center border-l border-[#c6d4e4] bg-[#eef4fb] px-3 text-sm font-semibold text-[#073f77]">
              {requiredDomain}
            </span>
          </div>
          {hasOldDomain ? (
            <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
              Email hiện tại là <strong>{user.email}</strong>. Khi lưu sẽ chuẩn hóa sang đuôi <strong>{requiredDomain}</strong>.
            </p>
          ) : null}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#064985] disabled:opacity-60"
          >
            {submitting ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose, onReset }) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) {
      setNewPassword("");
      setConfirmPassword("");
      setError("");
    }
  }, [user]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) return;
    setError("");
    setSubmitting(true);
    try {
      const data = await api.post(`/api/admin/users/${user.id}/reset-password`, {
        newPassword,
        confirmPassword,
      });
      onClose();
      onReset(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(user)}
      onClose={onClose}
      icon={KeyRound}
      title="Đặt lại mật khẩu"
      subtitle={user ? `${user.fullName} (${user.email})` : ""}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Alert tone="error" message={error} onDismiss={() => setError("")} />
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Mật khẩu mới (tối thiểu 8 ký tự)</label>
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-2 text-sm text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Xác nhận mật khẩu mới</label>
          <input
            type="password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-2 text-sm text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#064985] disabled:opacity-60"
          >
            {submitting ? "Đang xử lý..." : "Đặt lại mật khẩu"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteStudentModal({ user, onClose, onDeleted }) {
  const [confirmationText, setConfirmationText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) {
      setConfirmationText("");
      setError("");
    }
  }, [user]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) return;
    setError("");
    setSubmitting(true);
    try {
      const data = await api.del(`/api/admin/users/${user.id}`, { confirmationText });
      onClose();
      onDeleted(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(user)}
      onClose={onClose}
      icon={Trash2}
      title="Xóa sinh viên vào thùng rác"
      subtitle={user ? `${user.fullName} — MSSV ${user.studentCode}` : ""}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Alert tone="error" message={error} onDismiss={() => setError("")} />
        <p className="text-sm text-[#4e647b]">
          Lịch sử điểm danh vẫn được giữ nguyên và có thể khôi phục từ bộ lọc <strong>Đã xóa vào thùng rác</strong>. Nhập đúng{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-rose-700">XÓA</code> để xác nhận.
        </p>
        <input
          required
          value={confirmationText}
          onChange={(e) => setConfirmationText(e.target.value)}
          placeholder="Nhập XÓA"
          className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-2 text-sm text-[#152a42] outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
        />
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting || confirmationText !== "XÓA"}
            className="min-h-[42px] rounded-[9px] bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
          >
            {submitting ? "Đang xóa..." : "Xác nhận xóa"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
