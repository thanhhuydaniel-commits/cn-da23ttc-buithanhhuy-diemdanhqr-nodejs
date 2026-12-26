import { useEffect, useMemo, useState } from "react";
import { Users } from "lucide-react";
import { api } from "../../lib/api";
import { Modal } from "../../components/ui/Modal";
import { Alert } from "../../components/ui/Alert";
import { SearchableSelect } from "../../components/ui/SearchableSelect";
import { coursePath } from "./lecturerUtils";

export function ImportClassModal({
  open,
  onClose,
  course,
  classes,
  enrolledStudents,
  openSession,
  onSuccess,
}) {
  const [classId, setClassId] = useState("");
  const [sourceStudents, setSourceStudents] = useState([]);
  const [loadingSource, setLoadingSource] = useState(false);
  const [includeInOpen, setIncludeInOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setClassId("");
      setSourceStudents([]);
      setIncludeInOpen(false);
      setError("");
    }
  }, [open]);

  useEffect(() => {
    if (!open || !classId) {
      setSourceStudents([]);
      return;
    }

    let cancelled = false;
    setLoadingSource(true);
    setError("");
    api
      .get(`/api/student-classes/${encodeURIComponent(classId)}/students`)
      .then((data) => {
        if (!cancelled) setSourceStudents(data.students || []);
      })
      .catch((err) => {
        if (!cancelled) {
          setSourceStudents([]);
          setError(err.message || "Chưa tải được lớp nguồn.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSource(false);
      });

    return () => {
      cancelled = true;
    };
  }, [classId, open]);

  const enrolledSet = useMemo(
    () => new Set(enrolledStudents.map((s) => s.studentId)),
    [enrolledStudents]
  );
  const inOpenSet = useMemo(
    () => new Set(openSession?.studentIds || []),
    [openSession]
  );

  const newCount = sourceStudents.filter((s) => !enrolledSet.has(s.id)).length;
  const currentOpenCount = sourceStudents.filter((s) => !inOpenSet.has(s.id)).length;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!classId || sourceStudents.length === 0 || submitting) return;
    setSubmitting(true);
    setError("");

    try {
      const data = await api.post(`${coursePath(course.id)}/students/import`, {
        studentClassId: classId,
        ...(includeInOpen && openSession
          ? { includeInOpenSession: true, openSessionId: openSession.id }
          : {}),
      });
      const msg =
        `Lớp ${data.studentClassCode}: đã ghi danh ${data.addedCount} sinh viên mới, giữ ${data.skippedCount} người đã ghi danh. ` +
        (data.appliedSessionId
          ? `Đã bổ sung ${data.openSessionAddedCount} sinh viên vào buổi đang mở; các buổi cũ giữ nguyên.`
          : "Sinh viên mới tham gia từ buổi sau. Danh sách các buổi đã mở giữ nguyên.");
      onSuccess(msg);
      onClose();
    } catch (err) {
      setError(err.message || "Không thể thêm sinh viên từ lớp.");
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
      icon={Users}
      title="Thêm sinh viên từ lớp"
      subtitle={course ? `${course.subjectName} — ${course.name}` : ""}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-3">
          <SearchableSelect
            label="Lớp sinh viên"
            labelClassName="mb-1.5 block text-sm font-semibold text-[#152a42]"
            value={classId}
            disabled={submitting}
            placeholder="Chọn lớp sinh viên"
            searchable
            searchPlaceholder="Tìm mã hoặc tên lớp sinh viên..."
            options={classes.map((c) => ({
              value: c.id,
              label: `${c.code} · ${c.name}`,
            }))}
            onChange={setClassId}
          />

          {openSession ? (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#dce5ee] bg-[#f4f7fb] px-3.5 py-2.5 text-sm font-medium text-[#152a42]">
              <input
                type="checkbox"
                checked={includeInOpen}
                disabled={submitting}
                onChange={(e) => setIncludeInOpen(e.target.checked)}
              />
              <span>Thêm cả vào buổi đang mở: {openSession.title}</span>
            </label>
          ) : null}
        </div>

        <p className="text-xs text-[#4e647b]">
          {!classId
            ? classes.length
              ? "Chọn một lớp để xem danh sách trước khi thêm."
              : "Chưa có lớp sinh viên. Nhờ ADMIN tạo lớp và cấp tài khoản trước."
            : loadingSource
            ? "Đang tải sinh viên của lớp nguồn…"
            : `${sourceStudents.length} sinh viên đang hoạt động · ${newCount} chưa ghi danh${
                includeInOpen && openSession
                  ? ` · ${currentOpenCount} sẽ được bổ sung vào buổi đang mở`
                  : " · Ghi danh mới áp dụng từ buổi sau"
              }`}
        </p>

        {classId && !loadingSource ? (
          <div className="max-h-60 overflow-auto rounded-xl border border-[#dce5ee]">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-[#f4f7fb] text-xs font-semibold text-[#4e647b]">
                <tr>
                  <th className="px-3 py-2.5">MSSV</th>
                  <th className="px-3 py-2.5">Họ tên</th>
                  <th className="px-3 py-2.5">Áp dụng điểm danh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dce5ee]">
                {sourceStudents.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-6 text-center text-xs text-[#4e647b]">
                      Lớp nguồn chưa có tài khoản sinh viên đang hoạt động.
                    </td>
                  </tr>
                ) : (
                  sourceStudents.map((s) => {
                    const statusText = inOpenSet.has(s.id)
                      ? "Đã có trong buổi đang mở"
                      : includeInOpen && openSession
                      ? "Bổ sung vào buổi đang mở"
                      : enrolledSet.has(s.id)
                      ? `Đã ghi danh${openSession ? " · từ buổi sau" : ""}`
                      : "Ghi danh mới · từ buổi sau";
                    return (
                      <tr key={s.id}>
                        <td className="px-3 py-2 font-medium tabular-nums">{s.studentCode}</td>
                        <td className="px-3 py-2">{s.fullName}</td>
                        <td className="px-3 py-2 text-xs text-[#4e647b]">{statusText}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : null}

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
            disabled={submitting || !classId || sourceStudents.length === 0}
            className="min-h-[40px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#064985] disabled:opacity-50"
          >
            {submitting ? "Đang thêm..." : "Thêm sinh viên của lớp này"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
