const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { requireAuth } = require("../middleware/auth");
const { requireRole } = require("../middleware/requireRole");
const controller = require("../controllers/adminController");
const catalog = require("../controllers/danhMucController");
const lifecycle = require("../controllers/ketThucLopController");
const transfer = require("../controllers/chuyenLopSinhVienController");
const {
  xemTruocNhapSinhVien,
  xacNhanNhapSinhVien,
} = require("../controllers/nhapSinhVienController");

const router = express.Router();
router.use(requireAuth, requireRole("ADMIN"));
router.use((req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

const writeLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 60,
  keyGenerator: (req) => req.authUser._id.toString(),
  standardHeaders: "draft-8", legacyHeaders: false,
  message: { message: "Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút." },
});

router.get("/student-classes", controller.layDanhSachLopSinhVien);
router.post("/student-classes", writeLimiter, controller.taoLopSinhVien);
router.patch("/student-classes/:classId", writeLimiter, controller.doiTenLopSinhVien);
router.get("/student-classes/:classId/transfer", transfer.laySinhVienChuyenLop);
router.post("/student-classes/:classId/transfer/preview", writeLimiter, transfer.xemTruocChuyenLop);
router.post("/student-classes/:classId/transfer/confirm", writeLimiter, transfer.xacNhanChuyenLop);
router.get("/student-classes/:classId/lifecycle", lifecycle.xemVongDoiLop);
router.post("/student-classes/:classId/lifecycle/close", writeLimiter, lifecycle.ketThucLop);
router.post("/student-classes/:classId/lifecycle/reopen", writeLimiter, lifecycle.moLaiLop);
router.post("/student-classes/:classId/lifecycle/resume", writeLimiter, lifecycle.tiepTucXuLyLop);
router.get("/subjects", catalog.layDanhMucQuanTri);
router.post("/subjects", writeLimiter, catalog.themMonHoc);
router.patch("/subjects/:subjectCode", writeLimiter, catalog.suaMonHoc);
router.post("/majors", writeLimiter, catalog.themNganh);
router.get("/users", controller.layDanhSachTaiKhoan);
router.post("/users", writeLimiter, controller.taoTaiKhoan);
router.delete("/users/:userId", writeLimiter, controller.xoaSinhVien);
router.post("/users/:userId/restore", writeLimiter, controller.khoiPhucSinhVien);
router.patch("/users/:userId", writeLimiter, controller.capNhatTaiKhoan);

router.patch(
  "/users/:userId/status",
  writeLimiter,
  controller.datTrangThaiTaiKhoan
);

router.post(
  "/users/:userId/reset-password",
  writeLimiter,
  controller.datLaiMatKhau
);

const excelUpload = express.raw({
  type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  limit: "2mb",
});

router.post(
  "/student-import/preview",
  writeLimiter,
  excelUpload,
  xemTruocNhapSinhVien
);

router.post(
  "/student-import/confirm",
  writeLimiter,
  excelUpload,
  xacNhanNhapSinhVien
);

module.exports = router;
