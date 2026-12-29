import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, GraduationCap, Hash, Pencil, Plus, Power, Search } from "lucide-react";
import { api } from "../../lib/api";
import { Alert } from "../../components/ui/Alert";
import { Modal } from "../../components/ui/Modal";
import { SearchableSelect } from "../../components/ui/SearchableSelect";

const PHASE_BADGE = {
  ACTIVE: "bg-[#e0f4ea] text-[#126344]",
  CLOSED: "bg-[#edf2f7] text-[#3a536b]",
  CLOSING: "bg-[#fff1cf] text-[#765005]",
  REOPENING: "bg-[#e9f2fc] text-[#073f77]",
};

const PHASE_LABEL = {
  ACTIVE: "Đang hoạt động",
  CLOSED: "Đã kết thúc",
  CLOSING: "Đang kết thúc...",
  REOPENING: "Đang mở lại...",
};

export function StudentClassesSection() {
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [phaseFilter, setPhaseFilter] = useState("");
  const [feedback, setFeedback] = useState({ tone: "info", message: "" });

  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [transferTarget, setTransferTarget] = useState(null);
  const [lifecycleTarget, setLifecycleTarget] = useState(null);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get("/api/admin/student-classes?includeClosed=1");
      setClasses(data.classes || []);
    } catch (err) {
      setFeedback({ tone: "error", message: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  const filteredClasses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return classes.filter((cls) => {
      if (phaseFilter && cls.phase !== phaseFilter) return false;
      if (!q) return true;
      return cls.code.toLowerCase().includes(q) || cls.name.toLowerCase().includes(q);
    });
  }, [classes, query, phaseFilter]);

  return (
    <div className="space-y-5">
      <div className="flex min-h-[46px] flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold leading-tight tracking-tight text-[#002855] sm:text-[1.75rem]">
          Quản lý lớp sinh viên
        </h1>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0288d1] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0277bd]"
        >
          <Plus className="h-[18px] w-[18px]" />
          Tạo lớp sinh viên
        </button>
      </div>

      <Alert
        tone={feedback.tone}
        message={feedback.message}
        onDismiss={() => setFeedback({ tone: "info", message: "" })}
      />

      <div className="overflow-hidden rounded-xl border border-[#d6e0eb] bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#dce5ee] pb-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "", label: `Tất cả (${classes.length})` },
              { id: "ACTIVE", label: "Đang hoạt động" },
              { id: "CLOSED", label: "Đã kết thúc" },
            ].map((tab) => {
              const active = phaseFilter === tab.id;
              return (
                <button
                  key={tab.id || "all"}
                  type="button"
                  onClick={() => setPhaseFilter(tab.id)}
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

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã lớp hoặc tên lớp..."
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-[10px] border border-[#dce5ee]">
          <table className="w-full min-w-[740px] text-left text-[14px]">
            <thead className="border-b border-[#dce5ee] bg-[#f0f5fb] text-[13.5px] font-bold text-[#304e6b]">
              <tr>
                <th className="whitespace-nowrap px-4 py-3">Mã lớp</th>
                <th className="whitespace-nowrap px-4 py-3">Tên lớp</th>
                <th className="whitespace-nowrap px-4 py-3">Trạng thái</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce5ee]">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-[#4e647b]">
                    Đang tải danh sách lớp...
                  </td>
                </tr>
              ) : filteredClasses.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-[#4e647b]">
                    Không tìm thấy lớp sinh viên nào phù hợp.
                  </td>
                </tr>
              ) : (
                filteredClasses.map((cls) => (
                  <tr key={cls.id} className="hover:bg-[#f7faff]">
                    <td className="whitespace-nowrap px-4 py-3.5 font-bold tabular-nums text-[#002855]">
                      {cls.code}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-medium text-[#152a42]">
                      {cls.name}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold ${
                          PHASE_BADGE[cls.phase] || PHASE_BADGE.CLOSED
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {PHASE_LABEL[cls.phase] || cls.phase}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setRenameTarget(cls)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
                        >
                          <Pencil className="h-3.5 w-3.5 text-[#4e647b]" />
                          Đổi tên
                        </button>
                        <button
                          type="button"
                          onClick={() => setTransferTarget(cls)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#0759a2] transition hover:border-[#a4c8e8] hover:bg-[#e9f2fc]"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                          Chuyển lớp
                        </button>
                        <button
                          type="button"
                          onClick={() => setLifecycleTarget(cls)}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[8px] border px-3 py-1.5 text-[13px] font-semibold transition ${
                            cls.phase === "ACTIVE"
                              ? "border-[#c6d4e4] bg-white text-[#8a4c13] hover:border-amber-300 hover:bg-[#fff8eb]"
                              : "border-[#c6d4e4] bg-white text-[#126344] hover:border-emerald-300 hover:bg-[#e0f4ea]"
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {cls.phase === "ACTIVE"
                            ? "Kết thúc lớp"
                            : cls.phase === "CLOSED"
                            ? "Mở lại lớp"
                            : "Tiếp tục xử lý"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CreateClassModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onDone={(msg) => {
          setFeedback({ tone: "success", message: msg });
          loadClasses();
        }}
      />

      <RenameClassModal
        cls={renameTarget}
        onClose={() => setRenameTarget(null)}
        onDone={(msg) => {
          setFeedback({ tone: "success", message: msg });
          loadClasses();
        }}
      />

      <TransferClassModal
        cls={transferTarget}
        classes={classes}
        onClose={() => setTransferTarget(null)}
        onDone={(msg) => {
          setFeedback({ tone: "success", message: msg });
          loadClasses();
        }}
      />

      <LifecycleModal
        cls={lifecycleTarget}
        onClose={() => setLifecycleTarget(null)}
        onDone={(msg) => {
          setFeedback({ tone: "success", message: msg });
          loadClasses();
        }}
      />
    </div>
  );
}

function CreateClassModal({ open, onClose, onDone }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = await api.post("/api/admin/student-classes", { code, name });
      setCode("");
      setName("");
      onClose();
      onDone(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} icon={GraduationCap} title="Tạo lớp sinh viên">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Alert tone="error" message={error} onDismiss={() => setError("")} />
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Mã lớp (VD: DA23TTC)</label>
          <div className="relative">
            <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="DA23TTC"
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm uppercase text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Tên lớp</label>
          <div className="relative">
            <GraduationCap className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Đại học Công nghệ thông tin 23C"
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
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
            {submitting ? "Đang tạo..." : "Tạo lớp"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RenameClassModal({ cls, onClose, onDone }) {
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (cls) {
      setName(cls.name || "");
      setError("");
    }
  }, [cls]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!cls) return;
    setError("");
    setSubmitting(true);
    try {
      const data = await api.patch(`/api/admin/student-classes/${cls.id}`, { name });
      onClose();
      onDone(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={Boolean(cls)} onClose={onClose} icon={Pencil} title={`Đổi tên lớp ${cls?.code || ""}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Alert tone="error" message={error} onDismiss={() => setError("")} />
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Tên lớp mới</label>
          <div className="relative">
            <GraduationCap className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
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
            {submitting ? "Đang lưu..." : "Lưu tên lớp"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TransferClassModal({ cls, classes, onClose, onDone }) {
  const [students, setStudents] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [targetClassId, setTargetClassId] = useState("");
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!cls) return;
    setLoading(true);
    setError("");
    setPreview(null);
    setSelectedIds([]);
    setTargetClassId("");
    api
      .get(`/api/admin/student-classes/${cls.id}/transfer`)
      .then((data) => setStudents(data.students || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [cls]);

  const targetOptions = classes.filter((c) => c.id !== cls?.id && c.isActive);
  const selectableStudents = students.filter((s) => !s.stoppedByClassClosure);
  const allSelected =
    selectableStudents.length > 0 && selectedIds.length === selectableStudents.length;

  function toggleSelectAll() {
    setPreview(null);
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableStudents.map((s) => s.id));
    }
  }

  function toggleStudent(id) {
    setPreview(null);
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  async function handlePreview() {
    setError("");
    setSubmitting(true);
    try {
      const data = await api.post(`/api/admin/student-classes/${cls.id}/transfer/preview`, {
        targetClassId,
        studentIds: selectedIds,
      });
      setPreview(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirm() {
    if (!preview) return;
    setError("");
    setSubmitting(true);
    try {
      const data = await api.post(`/api/admin/student-classes/${cls.id}/transfer/confirm`, {
        targetClassId,
        studentIds: selectedIds,
        revision: preview.revision,
      });
      onClose();
      onDone(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(cls)}
      onClose={onClose}
      icon={ArrowRightLeft}
      maxWidth="max-w-2xl"
      title={`Chuyển sinh viên từ lớp ${cls?.code || ""}`}
    >
      <div className="space-y-4">
        <Alert tone="error" message={error} onDismiss={() => setError("")} />

        <SearchableSelect
          label="Lớp đích (đang hoạt động)"
          labelClassName="mb-1 block text-sm font-medium text-slate-700"
          value={targetClassId}
          placeholder="-- Chọn lớp đích --"
          searchable
          searchPlaceholder="Tìm mã hoặc tên lớp đích..."
          options={targetOptions.map((c) => ({
            value: c.id,
            label: `${c.code} — ${c.name}`,
          }))}
          onChange={(val) => {
            setTargetClassId(val);
            setPreview(null);
          }}
        />

        <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200">
          {loading ? (
            <p className="p-4 text-center text-sm text-slate-500">Đang tải danh sách sinh viên...</p>
          ) : students.length === 0 ? (
            <p className="p-4 text-center text-sm text-slate-500">Lớp nguồn không có sinh viên.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-3 py-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        disabled={selectableStudents.length === 0}
                        checked={allSelected}
                        onChange={toggleSelectAll}
                      />
                      <span>Chọn tất cả ({selectedIds.length}/{selectableStudents.length})</span>
                    </label>
                  </th>
                  <th className="px-3 py-2">MSSV</th>
                  <th className="px-3 py-2">Họ tên</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        disabled={s.stoppedByClassClosure}
                        checked={selectedIds.includes(s.id)}
                        onChange={() => toggleStudent(s.id)}
                      />
                    </td>
                    <td className="px-3 py-2 tabular-nums font-medium">{s.studentCode}</td>
                    <td className="px-3 py-2">
                      {s.fullName}
                      {s.stoppedByClassClosure ? (
                        <span className="ml-2 text-xs text-amber-700">(Ngừng theo lớp)</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {preview ? (
          <Alert
            tone="info"
            message={`Xem trước: Chuyển ${preview.students.length} sinh viên từ ${preview.source.code} sang ${preview.target.code} (còn lại ${preview.remainingCount} sinh viên).`}
          />
        ) : null}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={submitting || !targetClassId || selectedIds.length === 0}
            onClick={handlePreview}
            className="min-h-[42px] rounded-[9px] border border-[#0288d1] bg-white px-4 py-2 text-sm font-semibold text-[#0288d1] transition hover:bg-[#e9f5fc] disabled:opacity-50"
          >
            Xem trước
          </button>
          <button
            type="button"
            disabled={submitting || !preview}
            onClick={handleConfirm}
            className="min-h-[42px] rounded-[9px] bg-[#0288d1] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0277bd] disabled:opacity-50"
          >
            {submitting ? "Đang chuyển..." : "Xác nhận chuyển"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function LifecycleModal({ cls, onClose, onDone }) {
  const [info, setInfo] = useState(null);
  const [keepIds, setKeepIds] = useState([]);
  const [confirmationText, setConfirmationText] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!cls) return;
    setLoading(true);
    setError("");
    setKeepIds([]);
    setConfirmationText("");
    api
      .get(`/api/admin/student-classes/${cls.id}/lifecycle`)
      .then((data) => setInfo(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [cls]);

  async function handleAction() {
    if (!info || !cls) return;
    setError("");
    setSubmitting(true);
    try {
      let data;
      if (info.phase === "ACTIVE") {
        data = await api.post(`/api/admin/student-classes/${cls.id}/lifecycle/close`, {
          revision: info.revision,
          keepIds,
          confirmationText,
        });
      } else if (info.phase === "CLOSED") {
        data = await api.post(`/api/admin/student-classes/${cls.id}/lifecycle/reopen`, {
          operationId: info.operationId,
          confirmationText,
        });
      } else {
        data = await api.post(`/api/admin/student-classes/${cls.id}/lifecycle/resume`, {
          operationId: info.operationId,
          phase: info.phase,
          confirmationText,
        });
      }
      onClose();
      onDone(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const modalTitle = {
    ACTIVE: "Kết thúc lớp",
    CLOSED: "Mở lại lớp",
    CLOSING: "Tiếp tục kết thúc lớp",
    REOPENING: "Tiếp tục mở lại lớp",
  }[info?.phase || cls?.phase] || "Cập nhật trạng thái lớp";

  return (
    <Modal
      open={Boolean(cls)}
      onClose={onClose}
      maxWidth="max-w-xl"
      title={`${modalTitle} ${cls?.code || ""}`}
    >
      <div className="space-y-4">
        <Alert tone="error" message={error} onDismiss={() => setError("")} />
        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500">Đang kiểm tra trạng thái lớp...</p>
        ) : info ? (
          <>
            <p className="text-sm text-slate-600">
              Trạng thái hiện tại: <strong>{PHASE_LABEL[info.phase] || info.phase}</strong>
            </p>

            {info.phase === "ACTIVE" ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-500">
                  Chọn sinh viên cần <strong>giữ hoạt động</strong> (ngoại lệ, ví dụ đang học lại) trước khi kết thúc lớp:
                </p>
                <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                  {info.students?.length ? (
                    info.students.map((s) => (
                      <label key={s.id} className="flex items-center gap-2.5 px-3 py-2 text-sm hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={keepIds.includes(s.id)}
                          onChange={() =>
                            setKeepIds((prev) =>
                              prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                            )
                          }
                        />
                        <span className="tabular-nums font-medium">{s.studentCode}</span>
                        <span className="flex-1">{s.fullName}</span>
                        {s.openSessionCount > 0 ? (
                          <span className="text-xs text-amber-700">{s.openSessionCount} phiên mở</span>
                        ) : null}
                      </label>
                    ))
                  ) : (
                    <p className="p-3 text-center text-xs text-slate-500">Không có sinh viên đang hoạt động.</p>
                  )}
                </div>
              </div>
            ) : info.phase === "CLOSED" ? (
              <Alert
                tone="info"
                message={`Có ${info.canRestoreCount || 0} tài khoản ngừng hoạt động theo đợt kết thúc lớp có thể khôi phục khi mở lại.`}
              />
            ) : null}

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">
                Nhập đúng mã lớp <code className="rounded bg-[#edf2f7] px-1.5 py-0.5 text-[#002855]">{info.code}</code> để xác nhận
              </label>
              <input
                value={confirmationText}
                onChange={(e) => setConfirmationText(e.target.value)}
                placeholder={info.code}
                className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-2 text-sm text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={submitting || confirmationText !== info.code}
                onClick={handleAction}
                className="min-h-[42px] rounded-[9px] bg-[#002855] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#001b3a] disabled:opacity-50"
              >
                {submitting
                  ? "Đang xử lý..."
                  : info.phase === "ACTIVE"
                  ? "Kết thúc lớp"
                  : info.phase === "CLOSED"
                  ? "Mở lại lớp"
                  : "Tiếp tục xử lý"}
              </button>
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
