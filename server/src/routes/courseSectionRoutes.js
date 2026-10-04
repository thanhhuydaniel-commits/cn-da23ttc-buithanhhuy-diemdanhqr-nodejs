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

const {
  openAttendanceSession,
  getAttendanceSessions,
  closeAttendanceSession,
} = require("../controllers/attendanceSessionController");

const router = express.Router();

// Các API bên dưới chỉ dành cho giảng viên đã đăng nhập.
router.use(requireAuth, requireRole("LECTURER"));

// Lớp học phần.
router.post("/", createCourseSection);
router.get("/", getMyCourseSections);

// Danh sách sinh viên.
router.post(
  "/:courseSectionId/students/import",
  importStudentsFromClass
);

router.get(
  "/:courseSectionId/students",
  getCourseSectionStudents
);

// Phiên điểm danh.
router.post(
  "/:courseSectionId/attendance-sessions",
  openAttendanceSession
);

router.get(
  "/:courseSectionId/attendance-sessions",
  getAttendanceSessions
);

router.patch(
  "/:courseSectionId/attendance-sessions/:sessionId/close",
  closeAttendanceSession
);

module.exports = router;