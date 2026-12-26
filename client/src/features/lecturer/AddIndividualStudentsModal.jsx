import { useEffect, useMemo, useState } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { api } from "../../lib/api";
import { Modal } from "../../components/ui/Modal";
import { Alert } from "../../components/ui/Alert";
import { coursePath } from "./lecturerUtils";

export function AddIndividualStudentsModal({
  open,
  onClose,
  course,
  enrolledStudents,
  openSession,
  onSuccess,
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [selectedMap, setSelectedMap] = useState(() => new Map());
  const [includeInOpen, setIncludeInOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setQuery("");
      setResults([]);
      setSelectedMap(new Map());
      setIncludeInOpen(false);
      setSummary("");
      setError("");
    } else {
      setSummary("Có thể tìm không dấu. Chọn nhiều sinh viên qua các lượt tìm rồi xác nhận một lần.");
    }
  }, [open]);

  const enrolledSet = useMemo(
    () => new Set(enrolledStudents.map((s) => s.studentId)),
    [enrolledStudents]
  );
  const inOpenSet = useMemo(
    () => new Set(openSession?.studentIds || []),
    [openSession]
  );

  function getRowStatus(student) {
    const enrolled = student.alreadyEnrolled || enrolledSet.has(student.id);
    if (inOpenSet.has(student.id)) {
      return { canSelect: false, text: "Đã có trong buổi đang mở" };
    }
    if (enrolled && !includeInOpen) {
      return {
        canSelect: false,
        text: `Đã có trong học phần${openSession ? " · có thể bổ sung vào buổi đang mở" : ""}`,
      };
    }
    return {
      canSelect: true,
      text: includeInOpen && openSession ? "Bổ sung vào buổi đang mở" : "Tham gia từ buổi sau",
    };
  }

  async function handleSearch() {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError("Nhập ít nhất 2 ký tự MSSV hoặc họ tên.");
      return;
    }
    setError("");
    setSearching(true);
    setSummary("Đang tìm sinh viên…");

    try {
      const data = await api.get(
        `${coursePath(course.id)}/students/search?q=${encodeURIComponent(trimmed)}`
      );
      const list = data.students || [];
      setResults(list);
      setSummary(
        list.length === 0
          ? "Không tìm thấy sinh viên đang hoạt động. Hãy kiểm tra MSSV/họ tên; tài khoản cần được Admin tạo trước."
          : data.hasMore
          ? "Hiện 20 kết quả đầu. Nhập thêm MSSV hoặc họ tên để tìm chính xác hơn."
          : `Có ${list.length} sinh viên phù hợp.`
      );
    } catch (err) {
      setResults([]);
      setSummary("Chưa tìm được sinh viên.");
      setError(err.message || "Không tìm được sinh viên.");
    } finally {
      setSearching(false);
    }
  }

  function toggleStudent(student) {
    setError("");
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(student.id)) {
        next.delete(student.id);
      } else {
        if (next.size >= 50) {
          setError("Mỗi lượt chọn tối đa 50 sinh viên.");
          return prev;
        }
        next.set(student.id, student);
      }
      return next;
    });
  }

  function handleToggleIncludeInOpen(checked) {
    setIncludeInOpen(checked);
    setSelectedMap((prev) => {
      const next = new Map();
      for (const [id, student] of prev) {
        const enrolled = student.alreadyEnrolled || enrolledSet.has(student.id);
        if (!inOpenSet.has(id) && (checked || !enrolled)) {
          next.set(id, student);
        }
      }
      return next;
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (selectedMap.size === 0 || submitting) return;
    setSubmitting(true);
    setError("");

    try {
      const data = await api.post(`${coursePath(course.id)}/students`, {
        studentIds: [...selectedMap.keys()],
        ...(includeInOpen && openSession
          ? { includeInOpenSession: true, openSessionId: openSession.id }
          : {}),
      });
      const msg =
        `Đã thêm ${data.addedCount} sinh viên mới vào học phần; ${data.skippedCount} người đã có được giữ nguyên. ` +
        (data.appliedSessionId
          ? `Bổ sung ${data.openSessionAddedCount} sinh viên vào buổi đang mở. Các buổi đã đóng giữ nguyên.`
          : "Sinh viên mới tham gia từ buổi sau; danh sách các buổi đã mở giữ nguyên.");
      onSuccess(msg);
      onClose();
    } catch (err) {
      setError(err.message || "Không thể thêm sinh viên đã chọn.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      icon={UserPlus}
      title="Thêm từng sinh viên"
      subtitle={course ? `${course.subjectName} — ${course.name}` : ""}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
            <input
              type="search"
              maxLength={120}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setResults([]);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleSearch();
                }
              }}
              placeholder="Ví dụ: 110123104 hoặc Thanh Huy"
              className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-3 text-sm text-[#152a42] outline-none focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
            />
          </div>
          <button
            type="button"
            disabled={searching || submitting}
            onClick={() => void handleSearch()}
            className="min-h-[42px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] hover:bg-[#edf4fb] disabled:opacity-60"
          >
            {searching ? "Đang tìm..." : "Tìm sinh viên"}
          </button>
        </div>

        {openSession ? (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#dce5ee] bg-[#f4f7fb] px-3.5 py-2.5 text-sm font-medium text-[#152a42]">
            <input
              type="checkbox"
              checked={includeInOpen}
              disabled={submitting}
              onChange={(e) => handleToggleIncludeInOpen(e.target.checked)}
            />
            <span>Thêm cả vào buổi đang mở: {openSession.title}</span>
          </label>
        ) : null}

        <p className="text-xs text-[#4e647b]">{summary}</p>

        <div className="max-h-56 overflow-auto rounded-xl border border-[#dce5ee]">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-[#f4f7fb] text-xs font-semibold text-[#4e647b]">
              <tr>
                <th className="px-3 py-2">Chọn</th>
                <th className="px-3 py-2">MSSV</th>
                <th className="px-3 py-2">Họ tên</th>
                <th className="px-3 py-2">Lớp</th>
                <th className="px-3 py-2">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce5ee]">
              {results.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-xs text-[#4e647b]">
                    Chưa có kết quả. Nhập MSSV hoặc họ tên rồi bấm Tìm sinh viên.
                  </td>
                </tr>
              ) : (
                results.map((s) => {
                  const rowStatus = getRowStatus(s);
                  return (
                    <tr key={s.id}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selectedMap.has(s.id)}
                          disabled={!rowStatus.canSelect || submitting}
                          onChange={() => toggleStudent(s)}
                          aria-label={`Chọn ${s.studentCode} · ${s.fullName}`}
                        />
                      </td>
                      <td className="px-3 py-2 font-medium tabular-nums">{s.studentCode}</td>
                      <td className="px-3 py-2">{s.fullName}</td>
                      <td className="px-3 py-2">{s.studentClassCode || "Chưa có lớp"}</td>
                      <td className="px-3 py-2 text-xs text-[#4e647b]">{rowStatus.text}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#152a42]">
            Đã chọn: {selectedMap.size} / 50
          </p>
          {selectedMap.size > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {[...selectedMap.values()].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleStudent(s)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#e9f2fc] px-2.5 py-1 text-xs font-semibold text-[#073f77] hover:bg-[#d7e7f9]"
                >
                  <span>
                    {s.studentCode} · {s.fullName}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <Alert tone="error" message={error} onDismiss={() => setError("")} />

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[40px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting || selectedMap.size === 0}
            className="min-h-[40px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#064985] disabled:opacity-50"
          >
            {submitting ? "Đang thêm..." : "Thêm sinh viên đã chọn"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
