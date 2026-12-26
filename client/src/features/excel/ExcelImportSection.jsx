import { useState } from "react";
import { CheckCircle2, FileSpreadsheet, UploadCloud } from "lucide-react";
import { api } from "../../lib/api";
import { Alert } from "../../components/ui/Alert";

export function ExcelImportSection() {
  const [file, setFile] = useState(null);
  const [buffer, setBuffer] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState({ tone: "info", message: "" });

  async function handleFileChange(e) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    setPreview(null);
    setResult(null);
    setFeedback({ tone: "info", message: "" });
    if (!picked) {
      setFile(null);
      setBuffer(null);
      return;
    }
    if (picked.size > 2 * 1024 * 1024) {
      setFeedback({ tone: "error", message: "File vượt quá giới hạn 2MB." });
      return;
    }
    const ab = await picked.arrayBuffer();
    setFile(picked);
    setBuffer(ab);
  }

  async function handlePreview() {
    if (!buffer) return;
    setLoading(true);
    setResult(null);
    setFeedback({ tone: "info", message: "" });
    try {
      const data = await api.uploadExcel("/api/admin/student-import/preview", buffer);
      setPreview(data);
      setFeedback({ tone: "info", message: data.message });
    } catch (err) {
      setFeedback({ tone: "error", message: err.message });
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    if (!buffer || !preview?.previewId) return;
    setLoading(true);
    setFeedback({ tone: "info", message: "" });
    try {
      const data = await api.uploadExcel("/api/admin/student-import/confirm", buffer, {
        "x-import-preview-id": preview.previewId,
      });
      setResult(data);
      setPreview(null);
      setFeedback({ tone: "success", message: data.message });
    } catch (err) {
      setFeedback({ tone: "error", message: err.message });
    } finally {
      setLoading(false);
    }
  }

  const rows = result?.rows || preview?.rows || [];
  const summary = result?.summary || preview?.summary;

  return (
    <div className="space-y-5">
      <div className="flex min-h-[46px] flex-wrap items-center justify-between gap-3">
        <h1 className="text-[clamp(1.65rem,3vw,2.2rem)] font-bold leading-tight tracking-tight text-[#152a42]">
          Nhập sinh viên từ Excel
        </h1>
      </div>
      <div className="rounded-2xl border border-[#dce5ee] bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold text-[#152a42]">Tải lên danh sách sinh viên (.xlsx)</h2>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
            <UploadCloud className="h-4 w-4 text-[#0288d1]" />
            <span>Chọn file .xlsx</span>
            <input type="file" accept=".xlsx" onChange={handleFileChange} className="hidden" />
          </label>
        </div>

        {file ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50/70 px-4 py-3">
            <div className="flex items-center gap-2.5 text-sm">
              <FileSpreadsheet className="h-5 w-5 text-[#0288d1]" />
              <span className="font-medium text-slate-900">{file.name}</span>
              <span className="text-xs text-slate-500">({Math.round(file.size / 1024)} KB)</span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={handlePreview}
                className="rounded-lg bg-[#002855] px-4 py-2 text-sm font-medium text-white hover:bg-[#001b3a] disabled:opacity-50"
              >
                {loading ? "Đang kiểm tra..." : "Xem trước dữ liệu"}
              </button>
              <button
                type="button"
                disabled={
                  loading ||
                  !preview?.previewId ||
                  (preview?.summary?.errorCount ?? 1) > 0 ||
                  (preview?.summary?.readyCount ?? 0) === 0
                }
                onClick={handleConfirm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0288d1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0277bd] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Xác nhận nhập
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <Alert
        tone={feedback.tone}
        message={feedback.message}
        onDismiss={() => setFeedback({ tone: "info", message: "" })}
      />

      {summary ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-[#dce5ee] bg-white px-5 py-3.5">
            <p className="text-[13.5px] font-semibold text-[#4e647b]">Tổng dòng</p>
            <p className="mt-1 text-[clamp(1.45rem,2.6vw,1.85rem)] font-bold leading-tight tabular-nums text-[#002855]">
              {summary.total ?? rows.length}
            </p>
          </div>
          <div className="rounded-xl border border-[#dce5ee] bg-white px-5 py-3.5">
            <p className="text-[13.5px] font-semibold text-[#4e647b]">Hợp lệ / Đã tạo</p>
            <p className="mt-1 text-[clamp(1.45rem,2.6vw,1.85rem)] font-bold leading-tight tabular-nums text-[#126344]">
              {summary.createdCount ?? summary.readyCount ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-[#dce5ee] bg-white px-5 py-3.5">
            <p className="text-[13.5px] font-semibold text-[#4e647b]">Đã tồn tại / Bỏ qua</p>
            <p className="mt-1 text-[clamp(1.45rem,2.6vw,1.85rem)] font-bold leading-tight tabular-nums text-[#8a4c13]">
              {summary.skippedCount ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-[#dce5ee] bg-white px-5 py-3.5">
            <p className="text-[13.5px] font-semibold text-[#4e647b]">Dòng lỗi</p>
            <p className="mt-1 text-[clamp(1.45rem,2.6vw,1.85rem)] font-bold leading-tight tabular-nums text-[#9a303d]">
              {summary.errorCount ?? 0}
            </p>
          </div>
        </div>
      ) : null}

      {rows.length > 0 ? (
        <div className="overflow-hidden rounded-2xl border border-[#dce5ee] bg-white p-4 sm:p-6">
          <div className="max-h-[400px] overflow-auto rounded-[10px] border border-[#dce5ee]">
            <table className="w-full min-w-[650px] text-left text-[14.5px]">
              <thead className="sticky top-0 border-b border-[#dce5ee] bg-[#f0f5fb] text-[14px] font-bold text-[#304e6b]">
                <tr>
                  <th className="px-3.5 py-3">Dòng</th>
                  <th className="px-3.5 py-3">MSSV</th>
                  <th className="px-3.5 py-3">Họ tên</th>
                  <th className="px-3.5 py-3">Email</th>
                  <th className="px-3.5 py-3">Lớp</th>
                  <th className="px-3.5 py-3">Kết quả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dce5ee]">
                {rows.map((r, idx) => {
                  const statusColor =
                    r.status === "ERROR" || r.error
                      ? "text-[#9a303d]"
                      : r.status === "SKIPPED"
                      ? "text-[#8a4c13]"
                      : "text-[#126344]";
                  return (
                    <tr key={r.rowNumber ?? idx} className="hover:bg-[#f7faff]">
                      <td className="px-3.5 py-3 tabular-nums text-[#4e647b]">{r.rowNumber ?? idx + 1}</td>
                      <td className="px-3.5 py-3 tabular-nums font-semibold text-[#152a42]">
                        {r.studentCode || "—"}
                      </td>
                      <td className="px-3.5 py-3 text-[#152a42]">{r.fullName || "—"}</td>
                      <td className="px-3.5 py-3 text-[13.5px] text-[#4e647b]">{r.email || "—"}</td>
                      <td className="px-3.5 py-3 font-medium text-[#152a42]">
                        {r.studentClassCode || r.classCode || "—"}
                      </td>
                      <td className="px-3.5 py-3">
                        <span className={`text-[13.5px] font-semibold ${statusColor}`}>
                          {r.message || r.error || r.status || "Hợp lệ"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
