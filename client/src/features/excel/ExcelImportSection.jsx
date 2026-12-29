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
        <h1 className="text-2xl font-bold leading-tight tracking-tight text-[#002855] sm:text-[1.75rem]">
          Nhập sinh viên từ Excel
        </h1>
        <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#0288d1] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0277bd]">
          <UploadCloud className="h-[18px] w-[18px]" />
          <span>Chọn file .xlsx</span>
          <input type="file" accept=".xlsx" onChange={handleFileChange} className="hidden" />
        </label>
      </div>

      <div className="rounded-xl border border-[#d6e0eb] bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#002855]">Tệp danh sách sinh viên (.xlsx, tối đa 2MB)</h2>
          </div>
          {file ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={handlePreview}
                className="min-h-[42px] whitespace-nowrap rounded-[9px] bg-[#002855] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#001b3a] disabled:opacity-50"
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
                className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[#0288d1] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0277bd] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Xác nhận nhập
              </button>
            </div>
          ) : null}
        </div>

        {file ? (
          <div className="mt-4 flex flex-wrap items-center gap-2.5 rounded-lg border border-[#bcd8f1] bg-[#f0f7fd] px-4 py-3 text-sm">
            <FileSpreadsheet className="h-5 w-5 shrink-0 text-[#0288d1]" />
            <span className="font-semibold text-[#152a42]">{file.name}</span>
            <span className="tabular-nums text-xs font-medium text-[#4e647b]">
              ({Math.round(file.size / 1024)} KB)
            </span>
          </div>
        ) : (
          <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#c6d4e4] bg-[#f8fbfe] px-4 py-8 text-center">
            <FileSpreadsheet className="h-8 w-8 text-[#0288d1]" />
            <p className="mt-2 text-sm font-semibold text-[#152a42]">Chưa chọn tệp Excel</p>
            <p className="mt-1 text-xs text-[#4e647b]">
              Hỗ trợ định dạng .xlsx (cột MSSV, Họ tên, Mã lớp).
            </p>
          </div>
        )}
      </div>

      <Alert
        tone={feedback.tone}
        message={feedback.message}
        onDismiss={() => setFeedback({ tone: "info", message: "" })}
      />

      {summary ? (
        <section
          className="grid grid-cols-2 overflow-hidden rounded-xl border border-[#d6e0eb] bg-white lg:grid-cols-4"
          aria-label="Tổng quan kết quả nhập Excel"
        >
          <div className="px-4 py-3 sm:px-5 sm:py-3.5">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#002855]" aria-hidden="true" />
              <span className="text-[13px] font-semibold text-[#4e647b]">Tổng dòng</span>
            </div>
            <strong className="mt-1 block text-[26px] font-bold leading-tight tabular-nums text-[#002855] sm:text-[30px]">
              {summary.total ?? rows.length}
            </strong>
          </div>

          <div className="border-l border-[#e6eef7] px-4 py-3 sm:px-5 sm:py-3.5">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#126344]" aria-hidden="true" />
              <span className="text-[13px] font-semibold text-[#4e647b]">Hợp lệ / Đã tạo</span>
            </div>
            <strong className="mt-1 block text-[26px] font-bold leading-tight tabular-nums text-[#126344] sm:text-[30px]">
              {summary.createdCount ?? summary.readyCount ?? 0}
            </strong>
          </div>

          <div className="border-t border-[#e6eef7] px-4 py-3 sm:px-5 sm:py-3.5 lg:border-l lg:border-t-0">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#8a4c13]" aria-hidden="true" />
              <span className="text-[13px] font-semibold text-[#4e647b]">Đã tồn tại / Bỏ qua</span>
            </div>
            <strong className="mt-1 block text-[26px] font-bold leading-tight tabular-nums text-[#8a4c13] sm:text-[30px]">
              {summary.skippedCount ?? 0}
            </strong>
          </div>

          <div className="border-l border-t border-[#e6eef7] px-4 py-3 sm:px-5 sm:py-3.5 lg:border-t-0">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#9a303d]" aria-hidden="true" />
              <span className="text-[13px] font-semibold text-[#4e647b]">Dòng lỗi</span>
            </div>
            <strong className="mt-1 block text-[26px] font-bold leading-tight tabular-nums text-[#9a303d] sm:text-[30px]">
              {summary.errorCount ?? 0}
            </strong>
          </div>
        </section>
      ) : null}

      {rows.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-[#d6e0eb] bg-white p-4 sm:p-6">
          <div className="max-h-[420px] overflow-auto rounded-[10px] border border-[#dce5ee]">
            <table className="w-full min-w-[760px] text-left text-[14px]">
              <thead className="sticky top-0 border-b border-[#dce5ee] bg-[#f0f5fb] text-[13.5px] font-bold text-[#304e6b]">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3">Dòng</th>
                  <th className="whitespace-nowrap px-4 py-3">MSSV</th>
                  <th className="whitespace-nowrap px-4 py-3">Họ tên</th>
                  <th className="whitespace-nowrap px-4 py-3">Email</th>
                  <th className="whitespace-nowrap px-4 py-3">Lớp</th>
                  <th className="whitespace-nowrap px-4 py-3">Kết quả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dce5ee]">
                {rows.map((r, idx) => {
                  const isError = r.status === "ERROR" || Boolean(r.error);
                  const isSkipped = r.status === "SKIPPED";
                  const badgeClass = isError
                    ? "bg-[#fcebef] text-[#9a303d]"
                    : isSkipped
                    ? "bg-[#fff1cf] text-[#765005]"
                    : "bg-[#e0f4ea] text-[#126344]";
                  return (
                    <tr key={r.rowNumber ?? idx} className="hover:bg-[#f7faff]">
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[#4e647b]">
                        {r.rowNumber ?? idx + 1}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums font-semibold text-[#152a42]">
                        {r.studentCode || "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-[#152a42]">
                        {r.fullName || "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[13px] text-[#4e647b]">
                        {r.email || "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#002855]">
                        {r.studentClassCode || r.classCode || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-[12.5px] font-semibold ${badgeClass}`}
                        >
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
