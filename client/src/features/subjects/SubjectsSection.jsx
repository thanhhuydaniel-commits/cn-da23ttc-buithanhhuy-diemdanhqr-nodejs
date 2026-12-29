import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Check, Hash, Layers, Pencil, Plus, Search } from "lucide-react";
import { api } from "../../lib/api";
import { Alert } from "../../components/ui/Alert";
import { Modal } from "../../components/ui/Modal";
import { SearchableSelect } from "../../components/ui/SearchableSelect";

export function SubjectsSection() {
  const PAGE_SIZE = 15;
  const [majors, setMajors] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [majorFilter, setMajorFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [feedback, setFeedback] = useState({ tone: "info", message: "" });

  const [majorOpen, setMajorOpen] = useState(false);
  const [subjectOpen, setSubjectOpen] = useState(false);
  const [editSubject, setEditSubject] = useState(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get("/api/admin/subjects");
      setMajors(data.majors || []);
      setSubjects(data.subjects || []);
    } catch (err) {
      setFeedback({ tone: "error", message: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const majorMap = useMemo(() => new Map(majors.map((m) => [m.id, m.name])), [majors]);

  const filteredSubjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return subjects.filter((s) => {
      if (majorFilter && !(s.majorIds || []).includes(majorFilter)) return false;
      if (statusFilter === "active" && !s.isActive) return false;
      if (statusFilter === "inactive" && s.isActive) return false;
      if (!q) return true;
      return s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
    });
  }, [subjects, majorFilter, statusFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filteredSubjects.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedSubjects = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredSubjects.slice(start, start + PAGE_SIZE);
  }, [filteredSubjects, safePage]);

  return (
    <div className="space-y-5">
      <div className="flex min-h-[46px] flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold leading-tight tracking-tight text-[#002855] sm:text-[1.75rem]">
          Quản lý môn học &amp; ngành
        </h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMajorOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#c6d4e4] bg-white px-3.5 py-2 text-sm font-semibold text-[#152a42] hover:bg-[#edf4fb]"
          >
            <Plus className="h-[18px] w-[18px]" />
            Thêm ngành
          </button>
          <button
            type="button"
            onClick={() => setSubjectOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#0288d1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0277bd]"
          >
            <Plus className="h-[18px] w-[18px]" />
            Thêm môn học
          </button>
        </div>
      </div>

      <Alert
        tone={feedback.tone}
        message={feedback.message}
        onDismiss={() => setFeedback({ tone: "info", message: "" })}
      />

      <div className="rounded-xl border border-[#d6e0eb] bg-white p-4 sm:p-6">
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm mã môn hoặc tên môn..."
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] py-2 pl-9 pr-3 text-[14.5px] outline-none focus:border-[#0759a2]"
            />
          </div>
          <SearchableSelect
            value={majorFilter}
            placeholder="Tất cả ngành đào tạo"
            searchable
            searchPlaceholder="Tìm tên hoặc mã ngành..."
            options={majors.map((m) => ({
              value: m.id,
              label: `${m.name} (${m.id})`,
            }))}
            onChange={(val) => {
              setMajorFilter(val);
              setPage(1);
            }}
          />
          <SearchableSelect
            value={statusFilter}
            placeholder="Tất cả trạng thái"
            searchable={false}
            options={[
              { value: "active", label: "Đang mở" },
              { value: "inactive", label: "Ngừng chọn" },
            ]}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
          />
        </div>

        <div className="overflow-x-auto rounded-[10px] border border-[#dce5ee]">
          <table className="w-full min-w-[740px] text-left text-[14px]">
            <thead className="border-b border-[#dce5ee] bg-[#f0f5fb] text-[13.5px] font-bold text-[#304e6b]">
              <tr>
                <th className="whitespace-nowrap px-4 py-3">Mã môn</th>
                <th className="whitespace-nowrap px-4 py-3">Tên môn học</th>
                <th className="whitespace-nowrap px-4 py-3 text-center">Tín chỉ</th>
                <th className="whitespace-nowrap px-4 py-3">Ngành áp dụng</th>
                <th className="whitespace-nowrap px-4 py-3">Trạng thái</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce5ee]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#4e647b]">
                    Đang tải danh mục...
                  </td>
                </tr>
              ) : filteredSubjects.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#4e647b]">
                    Không có môn học nào khớp điều kiện lọc.
                  </td>
                </tr>
              ) : (
                pagedSubjects.map((s) => (
                  <tr key={s.code} className="hover:bg-[#f7faff]">
                    <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-[#002855]">
                      {s.code}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-[#152a42]">
                      {s.name}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-center tabular-nums text-[#4e647b]">
                      {s.credits ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {(s.majorIds || []).map((id) => (
                          <span
                            key={id}
                            className="whitespace-nowrap rounded-md bg-[#edf2f7] px-2 py-0.5 text-[12.5px] font-medium text-[#3a536b]"
                          >
                            {majorMap.get(id) || id}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold ${
                          s.isActive
                            ? "bg-[#e0f4ea] text-[#126344]"
                            : "bg-[#edf2f7] text-[#3a536b]"
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {s.isActive ? "Đang mở" : "Ngừng chọn"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setEditSubject(s)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#4e647b]" />
                        Sửa
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between text-sm text-[#4e647b]">
          <span className="tabular-nums font-medium">
            Trang {safePage} / {totalPages} ({filteredSubjects.length} môn học)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[38px] rounded-[9px] border border-[#c6d4e4] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#152a42] hover:bg-[#edf4fb] disabled:opacity-40"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[38px] rounded-[9px] border border-[#c6d4e4] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#152a42] hover:bg-[#edf4fb] disabled:opacity-40"
            >
              Sau
            </button>
          </div>
        </div>
      </div>

      <AddMajorModal
        open={majorOpen}
        onClose={() => setMajorOpen(false)}
        onDone={(msg) => {
          setFeedback({ tone: "success", message: msg });
          loadCatalog();
        }}
      />

      <SubjectFormModal
        open={subjectOpen}
        majors={majors}
        onClose={() => setSubjectOpen(false)}
        onDone={(msg) => {
          setFeedback({ tone: "success", message: msg });
          loadCatalog();
        }}
      />

      <SubjectFormModal
        open={Boolean(editSubject)}
        subject={editSubject}
        majors={majors}
        onClose={() => setEditSubject(null)}
        onDone={(msg) => {
          setFeedback({ tone: "success", message: msg });
          loadCatalog();
        }}
      />
    </div>
  );
}

function AddMajorModal({ open, onClose, onDone }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = await api.post("/api/admin/majors", { code, name });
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
    <Modal open={open} onClose={onClose} icon={Layers} title="Thêm ngành đào tạo">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Alert tone="error" message={error} onDismiss={() => setError("")} />
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Mã ngành (chữ thường, gạch ngang)</label>
          <div className="relative">
            <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="cong-nghe-thong-tin"
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Tên ngành</label>
          <div className="relative">
            <Layers className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Công nghệ thông tin"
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
            {submitting ? "Đang thêm..." : "Thêm ngành"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function SubjectFormModal({ open, subject, majors, onClose, onDone }) {
  const isEdit = Boolean(subject);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [credits, setCredits] = useState("");
  const [majorIds, setMajorIds] = useState([]);
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (subject) {
      setCode(subject.code || "");
      setName(subject.name || "");
      setCredits(subject.credits ?? "");
      setMajorIds(subject.majorIds || []);
      setIsActive(subject.isActive !== false);
    } else if (open) {
      setCode("");
      setName("");
      setCredits("");
      setMajorIds([]);
      setIsActive(true);
    }
    setError("");
  }, [subject, open]);

  function toggleMajor(id) {
    setMajorIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const parsedCredits = credits === "" ? null : Number(credits);
      let data;
      if (isEdit) {
        data = await api.patch(`/api/admin/subjects/${subject.code}`, {
          name,
          majorIds,
          credits: parsedCredits,
          isActive,
          expectedRevision: subject.revision,
        });
      } else {
        data = await api.post("/api/admin/subjects", {
          code,
          name,
          majorIds,
          credits: parsedCredits,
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

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={isEdit ? Pencil : BookOpen}
      title={isEdit ? `Sửa môn ${subject?.code}` : "Thêm môn học mới"}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Alert tone="error" message={error} onDismiss={() => setError("")} />
        {!isEdit ? (
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">
              Mã môn (6 số hoặc dạng 191.00)
            </label>
            <div className="relative">
              <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="220078"
                className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm tabular-nums text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
              />
            </div>
          </div>
        ) : null}

        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Tên môn học</label>
          <div className="relative">
            <BookOpen className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Phát triển ứng dụng Web"
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-semibold text-[#152a42]">Số tín chỉ</label>
          <input
            type="number"
            min={0}
            max={100}
            step="0.5"
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            placeholder="3"
            className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-2 text-sm tabular-nums text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
          />
        </div>

        <div>
          <span className="mb-2 block text-sm font-semibold text-[#152a42]">Ngành áp dụng</span>
          <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-xl border border-[#dce5ee] bg-[#f4f7fb] p-2.5">
            {majors.map((m) => {
              const selected = majorIds.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleMajor(m.id)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    selected
                      ? "border-[#0759a2] bg-[#e9f2fc] text-[#073f77]"
                      : "border-[#c6d4e4] bg-white text-[#4e647b] hover:border-[#9fb6cf] hover:text-[#152a42]"
                  }`}
                >
                  {selected ? <Check className="h-3.5 w-3.5 text-[#0759a2]" /> : null}
                  <span>{m.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {isEdit ? (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#dce5ee] bg-[#f4f7fb] px-3 py-2.5 text-sm font-medium text-[#152a42]">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <span>Cho phép giảng viên chọn khi tạo lớp học phần</span>
          </label>
        ) : null}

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
            disabled={submitting || majorIds.length === 0}
            className="min-h-[42px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#064985] disabled:opacity-50"
          >
            {submitting ? "Đang lưu..." : isEdit ? "Lưu cập nhật" : "Thêm môn"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
