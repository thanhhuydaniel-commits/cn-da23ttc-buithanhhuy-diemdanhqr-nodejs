const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { requireRole } = require("../middleware/requireRole");
const {
  createCourseSection,
  getMyCourseSections,
} = require("../controllers/courseSectionController");

const router = express.Router();

router.use(requireAuth, requireRole("LECTURER"));

router.post("/", createCourseSection);
router.get("/", getMyCourseSections);

module.exports = router;