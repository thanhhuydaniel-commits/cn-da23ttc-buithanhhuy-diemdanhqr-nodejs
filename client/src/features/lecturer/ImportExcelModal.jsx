import { useEffect, useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { api } from "../../lib/api";
import { Modal } from "../../components/ui/Modal";
import { Alert } from "../../components/ui/Alert";
import { coursePath } from "./lecturerUtils";

export function ImportExcelModal({ open, onClose, course, onSuccess }) {
  const [file, setFile] = useState(null);
  const [plan, setPlan] = useState(null);
  const [includeInOpen, setIncludeInOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ tone: "", message: "" });

  useEffect(() => {
    if (!open) {
      setFile(null);
      setPlan(null);
      setIncludeInOpen(false);
      setBusy(false);
      setStatus({ tone: "", message: "" });
    }
  }, [open]);

  async function handlePreview() {
    if (!file || busy) return;
    if (!/\.xlsx$/i.test(file.name) || file.size > 2 * 1024 * 1024) {
      setStatus({ tone: "error", message: "Chọn file .xlsx tối đa 2 MB." });
      return;
    }

    setBusy(true);
    setPlan(null);
    setStatus({ tone: "info", message: "Đang kiểm tra file…" });

    try {
      const buffer = await file.arrayBuffer();
      const data = await api.uploadExcel(`${coursePath(course.id)}/students/excel/preview`, buffer);
      setPlan(data);
      const hasOpen = Boolean(data.openSession && data.summary?.openSessionCount > 0);
      setIncludeInOpen(hasOpen);
      setStatus({ tone: "info", message: "Kiểm tra danh sách và buổi áp dụng trước khi xác nhận." });
    } catch (err) {
      setStatus({ tone: "error", message: err.message || "Không đọc được file." });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    if (!plan || busy) return;
    setBusy(true);
    setStatus({ tone: "info", message: "Đang tạo lớp, tài khoản còn thiếu và ghi danh…" });

    try {
      const data = await api.post(`${coursePath(course.id)}/students/excel/confirm`, {
        previewId: plan.previewId,
        includeInOpenSession: includeInOpen,
      });
      const skipped =
        (plan.summary?.duplicateCount || 0) +
        (plan.summary?.unavailableCount || 0) +
        (plan.summary?.errorCount || 0);
      const failed = (data.failedRows || [])
        .map((row) => `dòng ${row.rowNumber} (${row.message})`)
        .join(", ");

      const msg =
        `Đã tạo ${data.createdClassesCount} lớp, ${data.createdAccountsCount} tài khoản và ghi danh ${data.addedCount} sinh viên. ` +
        `Đã có trong học phần: ${data.skippedCount}. Bỏ qua từ file: ${skipped}. ` +
        (data.appliedSessionId
          ? `Bổ sung ${data.openSessionAddedCount} sinh viên vào “${plan.openSession.title}”.`
          : "Sinh viên mới tham gia từ buổi sau.") +
        (failed ? ` Chưa xử lý: ${failed}.` : "");

      onSuccess(msg, failed ? "error" : "success");
      onClose();
    } catch (err) {
      setPlan(null);
      setStatus({
        tone: "error",
        message:
          err.status === 409 || err.status === 400
            ? err.message
            : "Chưa xác nhận được kết quả. Bấm Xem trước lại để kiểm tra danh sách.",
      });
    } finally {
      setBusy(false);
    }
  }

  const summary = plan?.summary;
  const canConfirm = Boolean(
    summary && (summary.readyCount > 0 || (includeInOpen && summary.openSessionCount > 0))
  );

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      icon={FileSpreadsheet}
      title="Nhập sinh viên từ Excel"
      subtitle={course ? `${course.subjectName} · ${course.name}` : ""}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        <p className="text-xs leading-relaxed text-[#4e647b]">
          Dùng file danh sách từ TTSV hoặc file có cột <strong>MSSV, Họ tên và Mã lớp</strong> (`.xlsx`, tối đa 2 MB). Khi xác nhận, hệ thống dùng tài khoản có sẵn và tạo lớp hoặc tài khoản còn thiếu.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-[9px] border border-[#c6d4e4] bg-white px-3.5 py-2 text-sm font-semibold text-[#152a42] hover:bg-[#edf4fb]">
            <Upload className="h-4 w-4 text-[#0759a2]" />
            <span>{file ? file.name : "Chọn file .xlsx"}</span>
            <input
              type="file"
              accept=".xlsx"
              disabled={busy}
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setPlan(null);
                setStatus({ tone: "", message: "" });
              }}
              className="hidden"
            />
          </label>

          <button
            type="button"
            disabled={busy || !file}
            onClick={() => void handlePreview()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-[9px] border border-[#0759a2] bg-white px-4 py-2 text-sm font-semibold text-[#0759a2] transition hover:bg-[#e9f2fc] disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Xem trước</span>
          </button>
        </div>

        <Alert
          tone={status.tone || "info"}
          message={status.message}
          onDismiss={() => setStatus({ tone: "", message: "" })}
        />

        {plan ? (
          <div className="space-y-3">
            <p className="rounded-xl border border-[#dce5ee] bg-[#f4f7fb] px-3.5 py-2.5 text-xs font-medium text-[#152a42]">
              {summary.total} dòng · Ghi danh mới: <strong>{summary.readyCount}</strong> · Đã ghi danh: {summary.enrolledCount} · Tạo tài khoản: {summary.missingCount} · Tạo lớp: {summary.classesToCreateCount} · Trùng: {summary.duplicateCount} · Khóa/xóa: {summary.unavailableCount} · Lỗi: {summary.errorCount}
            </p>

            <div className="max-h-60 overflow-auto rounded-xl border border-[#dce5ee]">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-[#f4f7fb] text-xs font-semibold text-[#4e647b]">
                  <tr>
                    <th className="px-3 py-2">Dòng</th>
                    <th className="px-3 py-2">MSSV</th>
                    <th className="px-3 py-2">Họ tên trong file</th>
                    <th className="px-3 py-2">Mã lớp</th>
                    <th className="px-3 py-2">Kết quả kiểm tra</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#dce5ee]">
                  {plan.rows.map((row) => (
                    <tr key={row.rowNumber}>
                      <td className="px-3 py-2 tabular-nums text-xs text-[#4e647b]">{row.rowNumber}</td>
                      <td className="px-3 py-2 font-medium tabular-nums">{row.studentCode}</td>
                      <td className="px-3 py-2">{row.fullName}</td>
                      <td className="px-3 py-2">{row.studentClassCode}</td>
                      <td className="px-3 py-2 text-xs text-[#4e647b]">{row.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {plan.openSession && summary.openSessionCount > 0 ? (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#dce5ee] bg-[#e9f2fc]/60 px-3.5 py-2.5 text-sm font-medium text-[#073f77]">
                <input
                  type="checkbox"
                  checked={includeInOpen}
                  disabled={busy}
                  onChange={(e) => setIncludeInOpen(e.target.checked)}
                />
                <span>
                  Bổ sung {summary.openSessionCount} sinh viên vào buổi đang mở: {plan.openSession.title}
                </span>
              </label>
            ) : null}
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[40px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] hover:bg-slate-50"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={busy || !canConfirm}
            onClick={() => void handleConfirm()}
            className="min-h-[40px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#064985] disabled:opacity-50"
          >
            {busy ? "Đang xử lý..." : "Xác nhận ghi danh"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
