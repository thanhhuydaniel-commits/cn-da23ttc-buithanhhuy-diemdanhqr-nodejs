const { randomBytes } = require("node:crypto");
const NguoiDung = require("../models/NguoiDung");
const GhiDanh = require("../models/GhiDanh");
const DiemDanhSession = require("../models/DiemDanhSession");
const { chuanBiNhapSinhVien, lapKeHoachNhapSinhVien, bamMatKhauNhapSinhVien, taoSinhVien, loiDuLieuNhap } = require("../services/nhapSinhVienService");
const { layThanhVienSession } = require("../services/thanhVienSession");
const { timHocPhanCuaToi, ghiDanhSinhVien } = require("./ghiDanhController");

const PREVIEW_DURATION_MS = 10 * 60 * 1000;
const PREVIEW_VERSION = 2;
const PREVIEW_EXPIRED = "Bản xem trước không còn hợp lệ. Hãy bấm Xem trước lại.";

function luuSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => error ? reject(error) : resolve());
  });
}

async function xemTruocNhapHocPhan(req, res) {
  const hocPhan = await timHocPhanCuaToi(req, res);
  if (!hocPhan) return;

  let plan;
  try {
    plan = await chuanBiNhapSinhVien(req.body);
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ message: error.message });
    throw error;
  }

  const [enrollments, open] = await Promise.all([
    GhiDanh.find({ courseSectionId: hocPhan._id }).select("studentId").lean(),
    DiemDanhSession.findOne({ courseSectionId: hocPhan._id, status: "OPEN" }).lean(),
  ]);
  const enrolledIds = new Set(enrollments.map((item) => String(item.studentId)));
  const roster = open ? await layThanhVienSession(open) : [];
  const participantIds = new Set(roster.map((item) => String(item.studentId)));
  const openSession = open ? { id: String(open._id), title: open.title } : null;

  const approved = [];
  const summary = {
    total: plan.rows.length, readyCount: 0, enrolledCount: 0, missingCount: 0,
    unavailableCount: 0, duplicateCount: 0, errorCount: 0, openSessionCount: 0,
    classesToCreateCount: plan.summary.classesToCreateCount,
  };
  const rows = plan.rows.map(({ account, studentClassId, email, status, duplicate, message, ...row }) => {
    if (status === "ERROR") {
      summary.errorCount++;
      return { ...row, message };
    }
    if (duplicate) {
      summary.duplicateCount++;
      return { ...row, message };
    }
    if (status === "READY") {
      approved.push(row);
      summary.missingCount++;
      summary.readyCount++;
      if (openSession) summary.openSessionCount++;
      return { ...row, message: message + ", sau đó ghi danh" };
    }
    if (!account.isActive || account.isDeleted === true) {
      summary.unavailableCount++;
      return { ...row, message: "Tài khoản đã khóa hoặc đã xóa" };
    }

    const id = String(account._id);
    approved.push({ ...row, accountId: id });
    const canJoinOpen = openSession && !participantIds.has(id);
    if (canJoinOpen) summary.openSessionCount++;
    if (enrolledIds.has(id)) {
      summary.enrolledCount++;
      return { ...row, message: canJoinOpen ? "Đã ghi danh, chưa có trong buổi đang mở" : "Đã ghi danh" };
    }
    summary.readyCount++;
    return { ...row, message: "Đã có tài khoản, có thể ghi danh" };
  });

  const previewId = randomBytes(24).toString("hex");
  req.session.courseExcelPreview = {
    version: PREVIEW_VERSION,
    id: previewId,
    courseId: String(hocPhan._id),
    expiresAt: Date.now() + PREVIEW_DURATION_MS,
    openSessionId: openSession?.id ?? null,
    approved,
  };
  await luuSession(req);
  res.json({ previewId, rows, summary, openSession });
}

async function xacNhanNhapHocPhan(req, res) {
  const hocPhan = await timHocPhanCuaToi(req, res);
  if (!hocPhan) return;

  const { previewId, includeInOpenSession = false } = req.body || {};
  const preview = req.session.courseExcelPreview;
  if (typeof includeInOpenSession !== "boolean") {
    return res.status(400).json({ message: "Lựa chọn thêm vào buổi đang mở không hợp lệ." });
  }
  if (preview?.version !== PREVIEW_VERSION || preview.id !== previewId || preview.courseId !== String(hocPhan._id) ||
      preview.expiresAt <= Date.now() || (includeInOpenSession && !preview.openSessionId)) {
    return res.status(409).json({ message: PREVIEW_EXPIRED });
  }
  if (!preview.approved?.length) {
    return res.status(400).json({ message: "File chưa có dòng sinh viên hợp lệ để ghi danh." });
  }

  try {
    // Băm mật khẩu trước khi giữ khóa buổi để lượt quét QR khác tiếp tục được xử lý.
    const excelRows = preview.approved.map((row) => ({ ...row, errors: [] }));
    const initial = await lapKeHoachNhapSinhVien(excelRows);
    const hashes = await bamMatKhauNhapSinhVien(initial.rows);
    const responseFields = {};
    return await ghiDanhSinhVien(req, res, hocPhan, {
      includeInOpenSession,
      openSessionId: preview.openSessionId,
      responseFields,
      getStudents: async () => {
        const plan = await lapKeHoachNhapSinhVien(excelRows);
        if (plan.summary.errorCount || plan.rows.some(({ accountId, account }) => (
          (accountId && String(account?._id) !== accountId) ||
          (account && (!account.isActive || account.isDeleted))))) {
          throw loiDuLieuNhap("Dữ liệu sinh viên hoặc lớp vừa thay đổi. Hãy bấm Xem trước lại.", 409);
        }
        const result = await taoSinhVien(plan.rows, hashes);
        const eligible = result.rows.filter(({ status }) => status === "CREATED" || status === "SKIPPED");
        const students = await NguoiDung.find({
          studentCode: { $in: eligible.map((row) => row.studentCode) },
          role: "STUDENT",
          isActive: true,
          isDeleted: { $ne: true },
        }).select("fullName studentCode studentClassId").lean();
        const available = new Set(students.map((row) => row.studentCode));
        const failedRows = result.rows.filter(({ studentCode }) => !available.has(studentCode))
          .map(({ rowNumber, studentCode, status, message }) => ({
            rowNumber, studentCode, message: status === "ERROR" ? message : "Tài khoản vừa thay đổi; chưa ghi danh.",
          }));
        Object.assign(responseFields, {
          createdAccountsCount: result.summary.createdCount,
          createdClassesCount: result.summary.classesCreatedCount,
          failedRows,
        });
        return students;
      },
      message: "Đã xử lý danh sách ghi danh từ Excel.",
    });
  } catch (error) {
    if (error.status === 409) return res.status(409).json({ message: error.message });
    throw error;
  }
}

module.exports = { xemTruocNhapHocPhan, xacNhanNhapHocPhan };
