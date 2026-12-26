const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { requireAuth } = require("../middleware/auth");
const { requireRole } = require("../middleware/requireRole");
const { taoLopHocPhan, layHocPhanCuaToi, xemTruocXoaHocPhan, xoaLopHocPhan } = require("../controllers/lopHocPhanController");
const { themSinhVienTuLop, laySinhVienHocPhan, themSinhVienRiengLe, timKiemSinhVien } = require("../controllers/ghiDanhController");
const { xemTruocNhapHocPhan, xacNhanNhapHocPhan } = require("../controllers/nhapHocPhanExcelController");
const { MAX_FILE_BYTES } = require("../services/docExcelSinhVien");
const { moSessionDiemDanh, layDanhSachSessionDiemDanh, dongSessionDiemDanh } = require("../controllers/diemDanhSessionController");
const { layMaQrDiemDanh } = require("../controllers/maQrDiemDanhController");
const { layDanhSachDiemDanh } = require("../controllers/danhSachDiemDanhController");
const { ghiNhanDiemDanhThuCong } = require("../controllers/diemDanhThuCongController");
const { xuatDiemDanhExcel } = require("../controllers/xuatDiemDanhController");

const router = express.Router();

// Chỉ giảng viên đã đăng nhập được dùng các API bên dưới.
router.use(requireAuth, requireRole("LECTURER"));

// Lớp học phần.
router.post("/", taoLopHocPhan);
router.get("/", layHocPhanCuaToi);
router.get("/:courseSectionId/deletion-preview", xemTruocXoaHocPhan);
router.delete("/:courseSectionId", xoaLopHocPhan);

// Sinh viên trong lớp.
const excelLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req) => String(req.authUser._id),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Thử nhập Excel quá nhiều lần. Vui lòng thử lại sau một phút." },
});
const excelUpload = express.raw({
  type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  limit: MAX_FILE_BYTES,
});
router.post("/:courseSectionId/students/excel/preview", excelLimiter, excelUpload, xemTruocNhapHocPhan);
router.post("/:courseSectionId/students/excel/confirm", excelLimiter, xacNhanNhapHocPhan);
router.get("/:courseSectionId/students/search", timKiemSinhVien);
router.post("/:courseSectionId/students", themSinhVienRiengLe);
router.post("/:courseSectionId/students/import", themSinhVienTuLop);
router.get("/:courseSectionId/students", laySinhVienHocPhan);

// Phiên điểm danh & QR.
router.post("/:courseSectionId/attendance-sessions", moSessionDiemDanh);
router.get("/:courseSectionId/attendance-sessions", layDanhSachSessionDiemDanh);
router.patch("/:courseSectionId/attendance-sessions/:sessionId/close", dongSessionDiemDanh);
router.get("/:courseSectionId/attendance-sessions/:sessionId/qr", layMaQrDiemDanh);
router.get("/:courseSectionId/attendance-sessions/:sessionId/records", layDanhSachDiemDanh);
router.post("/:courseSectionId/attendance-sessions/:sessionId/records/manual", ghiNhanDiemDanhThuCong);
router.get("/:courseSectionId/attendance-sessions/:sessionId/export.xlsx", xuatDiemDanhExcel);

module.exports = router;
