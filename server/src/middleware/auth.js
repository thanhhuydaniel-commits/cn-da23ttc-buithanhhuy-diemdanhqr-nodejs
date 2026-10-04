const User = require("../models/User");

async function destroyLoginSession(req, res) {
  await new Promise((resolve, reject) => {
    req.session.destroy((error) => {
      if (error) return reject(error);
      resolve();
    });
  });

  res.clearCookie("qr_attendance.sid", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

async function requireAuth(req, res, next) {
  res.set("Cache-Control", "no-store");

  if (!req.session || !req.session.userId) {
    return res.status(401).json({
      message: "Bạn chưa đăng nhập.",
    });
  }

  const expiresAt = req.session.authExpiresAt;

  if (!Number.isFinite(expiresAt) || Date.now() >= expiresAt) {
    await destroyLoginSession(req, res);

    return res.status(401).json({
      message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    });
  }

  // Kiểm tra tài khoản còn tồn tại và đang hoạt động.
  const user = await User.findById(req.session.userId);

  if (!user || !user.isActive) {
    await destroyLoginSession(req, res);

    return res.status(401).json({
      message: "Tài khoản không khả dụng. Vui lòng đăng nhập lại.",
    });
  }

  const sessionVersion = req.session.authVersion ?? 0;
const accountVersion = user.authVersion ?? 0;

if (sessionVersion !== accountVersion) {
  await destroyLoginSession(req, res);

  return res.status(401).json({
    message: "Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.",
  });
}

// Chuyển tài khoản đã xác minh cho controller phía sau.
req.authUser = user;

next();
}

module.exports = {
  requireAuth,
  destroyLoginSession,
};