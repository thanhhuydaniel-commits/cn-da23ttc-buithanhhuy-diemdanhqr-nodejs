const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { requireRole } = require("../middleware/requireRole");

const {
  createCourseSection,
  getMyCourseSections,
} = require("../controllers/courseSectionController");

const {
  importStudentsFromClass,
  getCourseSectionStudents,
} = require("../controllers/enrollmentController");

const router = express.Router();

// Các API bên dưới yêu cầu đăng nhập tài khoản giảng viên.
router.use(requireAuth, requireRole("LECTURER"));

// Tạo và xem lớp học phần.
router.post("/", createCourseSection);
router.get("/", getMyCourseSections);

// Thêm sinh viên từ lớp sinh viên và xem danh sách.
router.post(
  "/:courseSectionId/students/import",
  importStudentsFromClass
);

router.get(
  "/:courseSectionId/students",
  getCourseSectionStudents
);

module.exports = router;