import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { api } from "../../lib/api";
import { Modal } from "../../components/ui/Modal";
import { Alert } from "../../components/ui/Alert";
import { coursePath, summarizeCourseClasses } from "./lecturerUtils";

export function DeleteCourseModal({ course, onClose, onDeleted }) {
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!course) {
      setPreview(null);
      setConfirmText("");
      setError("");
      return;
    }

    let cancelled = false;
    setLoadingPreview(true);
    setError("");
    setConfirmText("");
    setPreview(null);

    api
      .get(`${coursePath(course.id)}/deletion-preview`)
      .then((data) => {
        if (!cancelled) {
          setPreview(data);
          if (data.hasOpenSession) {
            setError("Học phần còn buổi đang mở. Hãy kết thúc buổi rồi bấm Xóa lại.");
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Chưa lấy được thông tin dữ liệu sẽ xóa.");
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });

    return () => {
      cancelled = true;
    };
  }, [course]);

  if (!course) return null;

  const isConfirmed = confirmText.trim().normalize("NFC") === "XÓA";
  const canSubmit = Boolean(preview?.counts) && !preview.hasOpenSession && isConfirmed && !submitting;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError("");

    try {
      const data = await api.del(coursePath(course.id), {
        confirmationText: "XÓA",
        expectedCounts: preview.counts,
      });
      onDeleted(
        `${data.message} Đã xóa ${data.deletedCounts.sessions} buổi, ${data.deletedCounts.records} kết quả và ${data.deletedCounts.enrollments} ghi danh.`
      );
      onClose();
    } catch (err) {
      setError(err.message || "Không thể xóa học phần.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(course)}
      onClose={() => {
        if (!submitting) onClose();
      }}
      icon={Trash2}
      title="Xóa vĩnh viễn học phần?"
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-[#dce5ee] bg-[#f4f7fb] p-3.5 text-sm space-y-1">
          <p>
            <span className="text-[#4e647b]">Môn học:</span>{" "}
            <strong className="text-[#152a42]">{preview?.courseSection?.subjectName || course.subjectName}</strong>
          </p>
          <p>
            <span className="text-[#4e647b]">Mã môn:</span>{" "}
            <span className="font-medium">{preview?.courseSection?.subjectCode || course.subjectCode || "Chưa có"}</span>
          </p>
          <p>
            <span className="text-[#4e647b]">Nhóm học phần:</span>{" "}
            <span className="font-medium">{preview?.courseSection?.name || course.name}</span>
          </p>
          <p>
            <span className="text-[#4e647b]">Học kỳ:</span>{" "}
            <span className="font-medium">{preview?.courseSection?.semester || course.semester}</span>
          </p>
          <p>
            <span className="text-[#4e647b]">Lớp sinh viên:</span>{" "}
            <span className="font-medium">{summarizeCourseClasses(course)}</span>
          </p>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-sm text-rose-950">
          {loadingPreview ? (
            <p className="text-rose-800">Đang kiểm tra dữ liệu của học phần…</p>
          ) : preview?.counts ? (
            <ul className="space-y-1 font-medium">
              <li>• {preview.counts.sessions} buổi điểm danh</li>
              <li>• {preview.counts.records} kết quả điểm danh</li>
              <li>• {preview.counts.enrollments} ghi danh vào học phần</li>
            </ul>
          ) : (
            <p>Chưa lấy được thông tin dữ liệu sẽ xóa.</p>
          )}
          <p className="mt-2 text-xs text-rose-800">
            Học phần, ghi danh, các buổi và kết quả thuộc học phần này sẽ bị xóa vĩnh viễn. Tài khoản sinh viên, giảng viên và lớp sinh viên gốc vẫn được giữ nguyên.
          </p>
        </div>

        <Alert tone="error" message={error} onDismiss={() => setError("")} />

        <div>
          <label htmlFor="delete-course-confirm" className="mb-1.5 block text-sm font-semibold text-[#152a42]">
            Nhập đúng chữ <strong>XÓA</strong> để xác nhận
          </label>
          <input
            id="delete-course-confirm"
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="XÓA"
            autoComplete="off"
            spellCheck={false}
            maxLength={20}
            required
            className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-2 text-sm text-[#152a42] outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[40px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] hover:bg-slate-50 disabled:opacity-60"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="min-h-[40px] rounded-[9px] bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
          >
            {submitting ? "Đang xóa..." : "Xóa vĩnh viễn"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
