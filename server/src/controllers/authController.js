const bcrypt = require("bcryptjs");
const NguoiDung = require("../models/NguoiDung");
const { generateToken } = require("../config/csrf");
const { authenticateSession, destroyLoginSession, SESSION_REPLACED } = require("../middleware/auth");
const { docHoacCapCookieThietBi } = require("../services/thietBiDiemDanh");

const sessionOp = (session, method) => new Promise((resolve, reject) => {
  session[method]((error) => (error ? reject(error) : resolve()));
});

function accountAtLogin(user) {
  const version = user.authVersion ?? 0;
  return {
    _id: user._id,
    isActive: true,
    isDeleted: { $ne: true },
    passwordHash: user.passwordHash,
    authVersion: version === 0 ? { $in: [null, 0] } : version,
  };
}

async function login(req, res) {
  res.set("Cache-Control", "no-store");

  const { email, password } = req.body || {};

  // Kiểm tra dữ liệu trước khi truy vấn database.
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    password.length === 0 ||
    bcrypt.truncates(password)
  ) {
    return res.status(400).json({
      message: "Email hoặc mật khẩu không hợp lệ.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    return res.status(400).json({
      message: "Email không hợp lệ.",
    });
  }

  // passwordHash mặc định bị ẩn trong NguoiDung.js.
  // API đăng nhập cần lấy thêm trường này để kiểm tra mật khẩu.
  const nguoiDung = await NguoiDung.findOne({
    email: normalizedEmail,
  }).select("+passwordHash");

  if (!nguoiDung) {
  return res.status(401).json({
    message: "Email hoặc mật khẩu không đúng.",
  });
}

  const passwordMatches = await bcrypt.compare(
    password,
    nguoiDung.passwordHash
  );

  if (!passwordMatches) {
    return res.status(401).json({
      message: "Email hoặc mật khẩu không đúng.",
    });
  }

  if (!nguoiDung.isActive || nguoiDung.isDeleted === true) {
  return res.status(403).json({
    code: "ACCOUNT_LOCKED",
    message: nguoiDung.classClosureId && !nguoiDung.isDeleted
      ? "Tài khoản đã ngừng hoạt động khi lớp sinh viên kết thúc. Vui lòng liên hệ quản trị viên."
      : "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên để được hỗ trợ.",
  });
}

  // Tạo session mới sau khi đăng nhập thành công.
  await sessionOp(req.session, "regenerate");

  // Thời hạn tuyệt đối: ADMIN/giảng viên 60 phút, sinh viên 15 phút.
  const loginDurationMs = ["ADMIN", "LECTURER"].includes(nguoiDung.role) ? 60 * 60 * 1000 : 15 * 60 * 1000;

  req.session.userId = nguoiDung._id.toString();
  req.session.authVersion = nguoiDung.authVersion ?? 0;
  req.session.authExpiresAt = Date.now() + loginDurationMs;
  req.session.cookie.maxAge = loginDurationMs;
  req.session.initialPasswordReminderShown = false;

  const csrfToken = generateToken(req);

  // Lưu session xong mới trả thông báo thành công.
  await sessionOp(req.session, "save");

  // Chỉ thay thế phiên cũ sau khi đã lưu phiên mới. MongoDB ghi nguyên tử trên tài khoản.
  const result = await NguoiDung.updateOne(
    accountAtLogin(nguoiDung),
    { $set: { activeSessionId: req.sessionID } },
    { timestamps: false }
  );
  if (result.matchedCount !== 1) {
    await destroyLoginSession(req, res);
    return res.status(409).json({
      message: "Tài khoản vừa thay đổi. Vui lòng đăng nhập lại.",
    });
  }

  docHoacCapCookieThietBi(req, res);

  res.status(200).json({
    message: "Đăng nhập thành công.",
    user: {
      id: nguoiDung._id.toString(),
      fullName: nguoiDung.fullName,
      email: nguoiDung.email,
      role: nguoiDung.role,
      studentCode: nguoiDung.studentCode || null,
      usesInitialPassword: nguoiDung.usesInitialPassword === true,
    },
    csrfToken,
  });
}

function getMe(req, res) {
  const nguoiDung = req.authUser;

  res.json({
    user: {
      id: nguoiDung._id.toString(),
      fullName: nguoiDung.fullName,
      email: nguoiDung.email,
      role: nguoiDung.role,
      studentCode: nguoiDung.studentCode || null,
      usesInitialPassword: nguoiDung.usesInitialPassword === true,
    },
  });
}

// Ghi nhận trên session trước khi trình duyệt hiện lời nhắc. Không chặn nghiệp vụ.
// Tuần tự hóa các tab cùng đăng nhập trong tiến trình Node hiện tại.
const reminderClaims = new Map();

async function claimPasswordReminder(req, res) {
  const sessionId = req.sessionID;
  const previous = reminderClaims.get(sessionId) || Promise.resolve();
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  reminderClaims.set(sessionId, pending);
  await previous;

  try {
    const reloaded = await new Promise((resolve) => {
      req.session.reload((error) => resolve(!error));
    });
    if (!reloaded) {
      return res.status(401).json({ message: "Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại." });
    }
    const auth = await authenticateSession(req, res);
    if (!auth.user) return res.status(401).json(auth);
    const show = auth.user.usesInitialPassword === true &&
      req.session.initialPasswordReminderShown !== true;

    if (show) {
      req.session.initialPasswordReminderShown = true;
      await sessionOp(req.session, "save");
    }
    res.json({ show });
  } finally {
    release();
    if (reminderClaims.get(sessionId) === pending) reminderClaims.delete(sessionId);
  }
}

async function logout(req, res) {
  await destroyLoginSession(req, res);

  res.status(200).json({
    message: "Đăng xuất thành công.",
  });
}

async function changePassword(req, res) {
  const {
    currentPassword,
    newPassword,
    confirmPassword,
  } = req.body || {};

  if (
    typeof currentPassword !== "string" ||
    typeof newPassword !== "string" ||
    typeof confirmPassword !== "string" ||
    currentPassword.length === 0 ||
    bcrypt.truncates(currentPassword)
  ) {
    return res.status(400).json({
      message: "Thông tin đổi mật khẩu không hợp lệ.",
    });
  }

  if (newPassword.length < 8 || bcrypt.truncates(newPassword)) {
    return res.status(400).json({
      message: "Mật khẩu mới phải có ít nhất 8 ký tự và tối đa 72 byte.",
    });
  }

  if (newPassword !== confirmPassword) {
    return res.status(400).json({
      message: "Xác nhận mật khẩu không khớp.",
    });
  }

  if (newPassword === currentPassword) {
    return res.status(400).json({
      message: "Mật khẩu mới phải khác mật khẩu hiện tại.",
    });
  }

  const nguoiDung = await NguoiDung.findById(
    req.authUser._id
  ).select("+passwordHash");

  if (
    !nguoiDung ||
    !nguoiDung.isActive ||
    nguoiDung.isDeleted === true ||
    (nguoiDung.authVersion ?? 0) !== (req.session.authVersion ?? 0)
  ) {
    await destroyLoginSession(req, res);

    return res.status(401).json({
      message: "Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.",
    });
  }

  const passwordMatches = await bcrypt.compare(
    currentPassword,
    nguoiDung.passwordHash
  );

  if (!passwordMatches) {
    return res.status(401).json({
      message: "Mật khẩu hiện tại không đúng.",
    });
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 12);

  const result = await NguoiDung.updateOne(
    {
      ...accountAtLogin(nguoiDung),
      activeSessionId: req.sessionID,
    },
    {
      $set: { passwordHash: newPasswordHash, usesInitialPassword: false },
      $inc: { authVersion: 1 },
    },
    { runValidators: true }
  );

  if (result.matchedCount !== 1) {
    const auth = await authenticateSession(req, res);
    if (auth === SESSION_REPLACED) return res.status(401).json(auth);
    if (auth.user) await destroyLoginSession(req, res);

    return res.status(409).json({
      message: "Tài khoản vừa thay đổi. Vui lòng đăng nhập lại.",
    });
  }

  await destroyLoginSession(req, res);

  res.status(200).json({
    message: "Đổi mật khẩu thành công. Vui lòng đăng nhập lại.",
  });
}

module.exports = {
  login,
  getMe,
  logout,
  changePassword,
  claimPasswordReminder,
};
