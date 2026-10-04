const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { requireRole } = require("../middleware/requireRole");
const {
  getStudentClasses,
  getClassStudents,
} = require("../controllers/studentClassController");

const router = express.Router();

router.use(requireAuth, requireRole("LECTURER"));

router.get("/", getStudentClasses);
router.get("/:classId/students", getClassStudents);

module.exports = router;