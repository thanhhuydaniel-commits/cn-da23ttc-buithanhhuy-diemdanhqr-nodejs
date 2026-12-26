const express = require("express");
const { rateLimit } = require("express-rate-limit");

const {
  login,
  getMe,
  logout,
  changePassword,
  claimPasswordReminder,
} = require("../controllers/authController");

const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Đăng nhập thất bại quá nhiều lần. Vui lòng thử lại sau.",
  },
});

const passwordChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    message: "Thử đổi mật khẩu quá nhiều lần. Vui lòng thử lại sau.",
  },
});

router.post("/login", loginLimiter, login);
router.get("/me", requireAuth, getMe);
router.post("/logout", requireAuth, logout);
router.post("/password-reminder/claim", requireAuth, claimPasswordReminder);

router.patch(
  "/password",
  requireAuth,
  passwordChangeLimiter,
  changePassword
);

module.exports = router;
