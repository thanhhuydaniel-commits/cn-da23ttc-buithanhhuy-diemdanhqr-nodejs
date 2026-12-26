const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { requireAuth } = require("../middleware/auth");
const { requireRole } = require("../middleware/requireRole");
const {
  guiDiemDanh,
} = require("../controllers/ketQuaDiemDanhController");

const router = express.Router();

router.use(requireAuth, requireRole("STUDENT"));

const attendanceLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  keyGenerator: (req) => req.authUser._id.toString(),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message:
      "Bạn gửi điểm danh quá nhiều lần. Vui lòng thử lại sau.",
  },
});

router.post(
  "/:sessionId/records",
  attendanceLimiter,
  guiDiemDanh
);

module.exports = router;