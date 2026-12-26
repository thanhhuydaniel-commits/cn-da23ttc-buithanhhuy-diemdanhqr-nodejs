const NguoiDung = require("../models/NguoiDung");

const SESSION_REPLACED = {
  code: "SESSION_REPLACED",
  message: "Tài khoản của bạn vừa được đăng nhập ở nơi khác. Vui lòng đăng nhập lại.",
};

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

async function checkLoginSession(session, sessionId) {
  if (!session?.userId) return { message: "Bạn chưa đăng nhập." };

  const expiresAt = session.authExpiresAt;
  if (!Number.isFinite(expiresAt) || Date.now() >= expiresAt) {
    return { message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
  }

  const user = await NguoiDung.findById(session.userId).select("+activeSessionId");
  if (!user || !user.isActive || user.isDeleted === true) {
    return { message: "Tài khoản không khả dụng. Vui lòng đăng nhập lại." };
  }

  if ((session.authVersion ?? 0) !== (user.authVersion ?? 0) || !user.activeSessionId) {
    return { message: "Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại." };
  }

  if (sessionId !== user.activeSessionId) return SESSION_REPLACED;
  return { user };
}

async function authenticateSession(req, res) {
  const result = await checkLoginSession(req.session, req.sessionID);
  // Giữ phiên đã bị thay thế đến khi hết hạn để các tab cũ nhận cùng lý do.
  if (!result.user && req.session?.userId && result !== SESSION_REPLACED) {
    await destroyLoginSession(req, res);
  }
  return result;
}

async function requireAuth(req, res, next) {
  res.set("Cache-Control", "no-store");
  const result = await authenticateSession(req, res);
  if (!result.user) return res.status(401).json(result);

  req.authUser = result.user;
  next();
}


module.exports = {
  authenticateSession,
  checkLoginSession,
  requireAuth,
  destroyLoginSession,
  SESSION_REPLACED,
};
