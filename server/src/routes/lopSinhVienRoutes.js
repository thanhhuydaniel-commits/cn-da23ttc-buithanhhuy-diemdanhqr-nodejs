const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { requireRole } = require("../middleware/requireRole");
const {
  layDanhSachLopSinhVien,
  laySinhVienTrongLop,
} = require("../controllers/lopSinhVienController");

const router = express.Router();

router.use(requireAuth, requireRole("LECTURER"));

router.get("/", layDanhSachLopSinhVien);
router.get("/:classId/students", laySinhVienTrongLop);

module.exports = router;