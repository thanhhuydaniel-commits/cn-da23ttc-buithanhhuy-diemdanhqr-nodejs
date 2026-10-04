const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { generateToken } = require("../config/csrf");
const { destroyLoginSession } = require("../middleware/auth");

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

  // passwordHash mặc định bị ẩn trong User.js.
  // API đăng nhập cần lấy thêm trường này để kiểm tra mật khẩu.
  const user = await User.findOne({
    email: normalizedEmail,
  }).select("+passwordHash");

  if (!user || !user.isActive) {
    return res.status(401).json({
      message: "Email hoặc mật khẩu không đúng.",
    });
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.passwordHash
  );

  if (!passwordMatches) {
    return res.status(401).json({
      message: "Email hoặc mật khẩu không đúng.",
    });
  }

  // Tạo session mới sau khi đăng nhập thành công.
  await new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      resolve();
    });
  });

  // Thời hạn tính từ lúc đăng nhập:
// giảng viên 60 phút, sinh viên 15 phút.
const loginDurationMs =
  user.role === "LECTURER"
    ? 60 * 60 * 1000
    : 15 * 60 * 1000;

req.session.userId = user._id.toString();
req.session.authVersion = user.authVersion ?? 0;
req.session.authExpiresAt = Date.now() + loginDurationMs;
req.session.cookie.maxAge = loginDurationMs;

  const csrfToken = generateToken(req);

  // Lưu session xong mới trả thông báo thành công.
  await new Promise((resolve, reject) => {
    req.session.save((error) => {
      if (error) return reject(error);
      resolve();
    });
  });

  res.status(200).json({
    message: "Đăng nhập thành công.",
    user: {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      studentCode: user.studentCode || null,
    },
    csrfToken,
  });
}

function getMe(req, res) {
  const user = req.authUser;

  res.json({
    user: {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      studentCode: user.studentCode || null,
    },
  });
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

  const user = await User.findById(
    req.authUser._id
  ).select("+passwordHash");

  if (
    !user ||
    !user.isActive ||
    (user.authVersion ?? 0) !== (req.session.authVersion ?? 0)
  ) {
    await destroyLoginSession(req, res);

    return res.status(401).json({
      message: "Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.",
    });
  }

  const passwordMatches = await bcrypt.compare(
    currentPassword,
    user.passwordHash
  );

  if (!passwordMatches) {
    return res.status(401).json({
      message: "Mật khẩu hiện tại không đúng.",
    });
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 12);

  const result = await User.updateOne(
    {
      _id: user._id,
      isActive: true,
      passwordHash: user.passwordHash,
    },
    {
      $set: { passwordHash: newPasswordHash },
      $inc: { authVersion: 1 },
    },
    { runValidators: true }
  );

  if (result.matchedCount !== 1) {
    await destroyLoginSession(req, res);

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
};