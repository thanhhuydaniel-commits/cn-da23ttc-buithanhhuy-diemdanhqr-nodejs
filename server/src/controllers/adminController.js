const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const NguoiDung = require("../models/NguoiDung");
const LopSinhVien = require("../models/LopSinhVien");
const { giuKhoaLopSinhVien } = require("../services/khoaDiemDanhSession");

const validId = (value) => typeof value === "string" && mongoose.isObjectIdOrHexString(value);
const manageableRoles = ["STUDENT", "LECTURER"];
const EMAIL_DOMAIN_BY_ROLE = {
  STUDENT: "@st.tvu.edu.vn",
  LECTURER: "@tvu.edu.vn",
};

function fail(message) {
  const error = new Error(message);
  error.status = 400;
  throw error;
}

function onlyFields(body, fields) {
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some((key) => !fields.includes(key))) {
    fail("Dữ liệu có trường không được phép chỉnh sửa.");
  }
}

function text(value, label, max) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    fail(`${label} phải có từ 1 đến ${max} ký tự.`);
  }
  return value.trim();
}

function emailValue(value) {
  const email = text(value, "Email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Email không hợp lệ.");
  return email;
}

function emailValueForRole(value, role) {
  const email = emailValue(value);
  const requiredDomain = EMAIL_DOMAIN_BY_ROLE[role];
  if (!requiredDomain) return email;

  const atIndex = email.indexOf("@");
  const domainPart = atIndex === -1 ? "" : email.slice(atIndex);
  if (domainPart !== requiredDomain) {
    const roleLabel = role === "STUDENT" ? "sinh viên" : "giảng viên";
    fail(`Email ${roleLabel} phải sử dụng đuôi ${requiredDomain}.`);
  }
  return email;
}

function pagination(query) {
  const parse = (value, fallback, max) => {
    if (value === undefined) return fallback;
    if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) fail("Phân trang không hợp lệ.");
    const number = Number(value);
    if (!Number.isSafeInteger(number) || number > max) fail("Phân trang vượt giới hạn.");
    return number;
  };
  return { page: parse(query.page, 1, 1000000), pageSize: parse(query.pageSize, 20, 100) };
}

function accountResponse(nguoiDung) {
  const transfer = nguoiDung.studentClassHistory?.at(-1);
  return {
    id: nguoiDung._id.toString(), fullName: nguoiDung.fullName, email: nguoiDung.email,
    role: nguoiDung.role, studentCode: nguoiDung.studentCode || null,
    studentClass: nguoiDung.studentClassId && nguoiDung.studentClassId.code ? {
      id: nguoiDung.studentClassId._id.toString(), code: nguoiDung.studentClassId.code,
      name: nguoiDung.studentClassId.name,
    } : null,
    isActive: nguoiDung.isActive, isDeleted: nguoiDung.isDeleted === true,
    stoppedByClassClosure: !nguoiDung.isActive && Boolean(nguoiDung.classClosureId),
    lastClassTransfer: transfer ? {
      fromClassCode: transfer.fromClassCode, toClassCode: transfer.toClassCode, transferredAt: transfer.transferredAt,
    } : null,
  };
}

// Bắt lỗi dự kiến tại API quản trị, không trả chi tiết dữ liệu hoặc mật khẩu.
function endpoint(handler) {
  return async (req, res, next) => {
    try { await handler(req, res); }
    catch (error) {
      if (error.status === 400) return res.status(400).json({ message: error.message });
      if (error.code === 11000) {
        const key = Object.keys(error.keyPattern || {})[0];
        return res.status(409).json({ message:
          key === "studentCode" ? "MSSV đã được sử dụng." :
          key === "code" ? "Mã lớp đã tồn tại." : "Email đã được sử dụng.",
        });
      }
      if (error.name === "ValidationError") return res.status(400).json({ message: "Thông tin không hợp lệ." });
      next(error);
    }
  };
}

const taoLopSinhVien = endpoint(async (req, res) => {
  onlyFields(req.body, ["code", "name"]);
  const code = text(req.body.code, "Mã lớp", 30).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(code)) fail("Mã lớp chỉ gồm chữ A–Z, số, gạch ngang hoặc gạch dưới.");
  const name = text(req.body.name, "Tên lớp", 120);
  await LopSinhVien.init();
  const lopSinhVien = await LopSinhVien.create({ code, name });
  res.status(201).json({ message: "Tạo lớp sinh viên thành công.", studentClass: {
    id: lopSinhVien._id.toString(), code: lopSinhVien.code, name: lopSinhVien.name,
  } });
});

const layDanhSachLopSinhVien = endpoint(async (req, res) => {
  const classes = await LopSinhVien.find(req.query.includeClosed === "1" ? {} : { isActive: true })
    .select("code name isActive closure.phase").sort({ code: 1 }).lean();
  res.json({ classes: classes.map((item) => ({
    id: String(item._id), code: item.code, name: item.name, isActive: item.isActive,
    phase: item.closure?.phase ?? (item.isActive ? "ACTIVE" : "CLOSED"),
  })) });
});

const doiTenLopSinhVien = endpoint(async (req, res) => {
  onlyFields(req.body, ["name"]);
  if (!validId(req.params.classId)) fail("ID lớp sinh viên không hợp lệ.");
  const name = text(req.body.name, "Tên lớp", 120);
  const lop = await giuKhoaLopSinhVien(req.params.classId, () => LopSinhVien.findByIdAndUpdate(
    req.params.classId, { $set: { name } }, { runValidators: true, returnDocument: "after" }
  ).select("code name").lean());
  if (!lop) return res.status(404).json({ message: "Không tìm thấy lớp sinh viên." });
  res.json({ message: `Đã đổi tên lớp ${lop.code} thành ${lop.name}.`,
    studentClass: { id: String(lop._id), code: lop.code, name: lop.name },
  });
});

const taoTaiKhoan = endpoint(async (req, res) => {
  onlyFields(req.body, ["fullName", "email", "role", "studentCode", "studentClassId", "password"]);
  const { role, password } = req.body;
  if (!manageableRoles.includes(role)) fail("Chỉ được tạo tài khoản sinh viên hoặc giảng viên.");
  const fullName = text(req.body.fullName, "Họ tên", 120);
  const email = emailValueForRole(req.body.email, role);
  if (typeof password !== "string" || password.length < 8 || bcrypt.truncates(password)) {
    fail("Mật khẩu phải có ít nhất 8 ký tự và tối đa 72 byte.");
  }
  const data = { fullName, email, role, usesInitialPassword: true };
  if (role === "STUDENT") {
    const studentCode = text(req.body.studentCode, "MSSV", 30);
    if (!/^\d+$/.test(studentCode)) fail("MSSV chỉ được chứa chữ số.");
    if (!validId(req.body.studentClassId)) fail("Phải chọn lớp sinh viên hợp lệ.");
    const lopSinhVien = await LopSinhVien.exists({ _id: req.body.studentClassId, isActive: true });
    if (!lopSinhVien) fail("Lớp sinh viên không tồn tại hoặc đã ngừng hoạt động.");
    data.studentCode = studentCode;
    data.studentClassId = req.body.studentClassId;
    if (await NguoiDung.exists({ role: "STUDENT", studentCode })) {
      return res.status(409).json({ message: "MSSV đã được sử dụng." });
    }
  } else if (req.body.studentCode !== undefined || req.body.studentClassId !== undefined) {
    fail("Tài khoản giảng viên không sử dụng MSSV hoặc lớp sinh viên.");
  }
  if (await NguoiDung.exists({ email })) return res.status(409).json({ message: "Email đã được sử dụng." });
  await NguoiDung.init();
  data.passwordHash = await bcrypt.hash(password, 12);
  const createAccount = async () => {
    if (data.studentClassId && !await LopSinhVien.exists({ _id: data.studentClassId, isActive: true })) {
      fail("Lớp sinh viên vừa kết thúc. Hãy chọn lớp đang hoạt động.");
    }
    return NguoiDung.create(data);
  };
  const nguoiDung = data.studentClassId
    ? await giuKhoaLopSinhVien(data.studentClassId, createAccount)
    : await createAccount();
  await nguoiDung.populate("studentClassId", "code name");
  res.status(201).json({ message: "Tạo tài khoản thành công.", user: accountResponse(nguoiDung) });
});

const layDanhSachTaiKhoan = endpoint(async (req, res) => {
  const { page, pageSize } = pagination(req.query);
  const filter = { role: { $in: manageableRoles }, isDeleted: { $ne: true } };
  const status = req.query.status || "";
  if (!["", "active", "locked", "ended", "deleted"].includes(status)) fail("Trạng thái lọc không hợp lệ.");
  if (status === "deleted") filter.isDeleted = true;
  else if (status === "active") filter.isActive = true;
  else if (status === "locked" || status === "ended") {
    filter.isActive = false;
    filter.classClosureId = status === "ended" ? { $ne: null } : null;
  }
  if (req.query.role !== undefined && req.query.role !== "") {
    if (!manageableRoles.includes(req.query.role)) fail("Vai trò lọc không hợp lệ.");
    filter.role = req.query.role;
  }
  if (req.query.studentClassId !== undefined && req.query.studentClassId !== "") {
    if (!validId(req.query.studentClassId) || filter.role === "LECTURER") fail("Bộ lọc lớp sinh viên không hợp lệ.");
    filter.role = "STUDENT";
    filter.studentClassId = req.query.studentClassId;
  }
  if (req.query.q !== undefined && req.query.q !== "") {
    const q = text(req.query.q, "Từ khóa tìm kiếm", 120);
    const literal = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = ["fullName", "email", "studentCode"].map((field) => ({ [field]: { $regex: literal, $options: "i" } }));
  }
  const [total, danhSachNguoiDung] = await Promise.all([
    NguoiDung.countDocuments(filter),
    NguoiDung.find(filter).select("fullName email role studentCode studentClassId isActive isDeleted classClosureId")
      .slice("studentClassHistory", -1)
      .populate("studentClassId", "code name").sort({ fullName: 1, _id: 1 })
      .skip((page - 1) * pageSize).limit(pageSize).lean(),
  ]);
  res.json({ users: danhSachNguoiDung.map(accountResponse), total, page, pageSize, totalPages: Math.ceil(total / pageSize) });
});

const capNhatTaiKhoan = endpoint(async (req, res) => {
  onlyFields(req.body, ["fullName", "email"]);
  if (!validId(req.params.userId)) fail("ID tài khoản không hợp lệ.");
  const fullName = text(req.body.fullName, "Họ tên", 120);

  const existingUser = await NguoiDung.findOne({
    _id: req.params.userId,
    role: { $in: manageableRoles },
    isDeleted: { $ne: true },
  })
    .select("role")
    .lean();
  if (!existingUser) {
    return res.status(404).json({ message: "Không tìm thấy tài khoản sinh viên hoặc giảng viên." });
  }

  const email = emailValueForRole(req.body.email, existingUser.role);
  if (await NguoiDung.exists({ email, _id: { $ne: req.params.userId } })) {
    return res.status(409).json({ message: "Email đã được sử dụng." });
  }
  // Giữ nguyên ID, mật khẩu, MSSV, lớp và liên kết. Thu hồi các session cũ.
  const nguoiDung = await NguoiDung.findOneAndUpdate(
    { _id: req.params.userId, role: { $in: manageableRoles }, isDeleted: { $ne: true } },
    { $set: { fullName, email }, $inc: { authVersion: 1 } },
    { returnDocument: "after", runValidators: true }
  )
    .select("fullName email role studentCode studentClassId isActive isDeleted classClosureId")
    .populate("studentClassId", "code name");
  if (!nguoiDung) return res.status(404).json({ message: "Không tìm thấy tài khoản sinh viên hoặc giảng viên." });
  res.json({ message: "Đã lưu thông tin. Người dùng cần đăng nhập lại bằng email hiện tại.", user: accountResponse(nguoiDung) });
});

const datTrangThaiTaiKhoan = endpoint(async (req, res) => {
  onlyFields(req.body, ["isActive"]);
  if (!validId(req.params.userId)) fail("ID tài khoản không hợp lệ.");
  const { isActive } = req.body;
  if (typeof isActive !== "boolean") fail("Trạng thái tài khoản phải là true hoặc false.");

  const nguoiDung = await NguoiDung.findOne({ _id: req.params.userId, role: { $in: manageableRoles }, isDeleted: { $ne: true } });
  if (!nguoiDung) return res.status(404).json({ message: "Không tìm thấy tài khoản sinh viên hoặc giảng viên." });

  // Không thay đổi dữ liệu nếu tài khoản đã ở trạng thái được yêu cầu.
  const convertToManualLock = !isActive && !nguoiDung.isActive && Boolean(nguoiDung.classClosureId);
  if (nguoiDung.isActive === isActive && !convertToManualLock) {
    return res.json({ message: isActive ? "Tài khoản đang hoạt động." : "Tài khoản đã được khóa." });
  }

  const version = nguoiDung.authVersion ?? 0;
  const updated = await NguoiDung.findOneAndUpdate(
    {
      _id: nguoiDung._id,
      role: { $in: manageableRoles },
      isDeleted: { $ne: true },
      // Chỉ cập nhật nếu tài khoản chưa bị thao tác khác thay đổi.
      authVersion: version === 0 ? { $in: [null, 0] } : version,
      isActive: convertToManualLock ? false : { $ne: isActive },
    },
    { $set: { isActive }, $unset: { classClosureId: "" }, $inc: { authVersion: 1 } },
    { returnDocument: "after", runValidators: true }
  ).select("_id isActive");

  if (!updated) return res.status(409).json({ message: "Tài khoản vừa được thay đổi. Hãy tải lại danh sách rồi thử lại." });
  return res.json({
    message: isActive
      ? "Đã mở tài khoản. Người dùng có thể đăng nhập lại."
      : "Đã khóa tài khoản. Các phiên đăng nhập cũ mất hiệu lực ở lần kiểm tra tiếp theo.",
  });
});

const datLaiMatKhau = endpoint(async (req, res) => {
  onlyFields(req.body, ["newPassword", "confirmPassword"]);
  if (!validId(req.params.userId)) fail("ID tài khoản không hợp lệ.");

  const { newPassword, confirmPassword } = req.body;
  if (typeof newPassword !== "string" || newPassword.length < 8 || bcrypt.truncates(newPassword)) {
    fail("Mật khẩu mới phải có ít nhất 8 ký tự và tối đa 72 byte.");
  }
  if (typeof confirmPassword !== "string" || newPassword !== confirmPassword) {
    fail("Xác nhận mật khẩu không khớp.");
  }

  const nguoiDung = await NguoiDung.findOne({ _id: req.params.userId, role: { $in: manageableRoles }, isDeleted: { $ne: true } }).select("+passwordHash");
  if (!nguoiDung) return res.status(404).json({ message: "Không tìm thấy tài khoản sinh viên hoặc giảng viên." });
  if (await bcrypt.compare(newPassword, nguoiDung.passwordHash)) fail("Mật khẩu mới phải khác mật khẩu hiện tại.");

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const version = nguoiDung.authVersion ?? 0;
  const updated = await NguoiDung.findOneAndUpdate(
    {
      _id: nguoiDung._id,
      role: { $in: manageableRoles },
      isDeleted: { $ne: true },
      passwordHash: nguoiDung.passwordHash,
      authVersion: version === 0 ? { $in: [null, 0] } : version,
    },
    { $set: { passwordHash, usesInitialPassword: true }, $inc: { authVersion: 1 } },
    { returnDocument: "after", runValidators: true }
  ).select("_id isActive");

  if (!updated) return res.status(409).json({ message: "Tài khoản vừa được thay đổi. Hãy tải lại danh sách rồi thử lại." });
  return res.json({
    message: updated.isActive
      ? "Đã đặt lại mật khẩu. Người dùng cần đăng nhập bằng mật khẩu mới."
      : "Đã đặt lại mật khẩu. Tài khoản vẫn đang bị khóa.",
  });
});

const xoaSinhVien = endpoint(async (req, res) => {
  onlyFields(req.body, ["confirmationText"]);
  if (!validId(req.params.userId)) fail("ID tài khoản không hợp lệ.");
  if (req.body.confirmationText !== "XÓA") fail("Nhập đúng XÓA để xác nhận.");
  const removed = await NguoiDung.findOneAndUpdate(
    { _id: req.params.userId, role: "STUDENT", isDeleted: { $ne: true } },
    { $set: { isDeleted: true, isActive: false, deletedAt: new Date() }, $unset: { classClosureId: "" }, $inc: { authVersion: 1 } },
    { returnDocument: "after", runValidators: true }
  ).select("_id");
  if (!removed) return res.status(404).json({ message: "Không tìm thấy sinh viên chưa xóa." });
  res.json({ message: "Đã xóa sinh viên khỏi danh sách sử dụng và chặn đăng nhập. Lịch sử giữ nguyên; có thể khôi phục ở mục Đã xóa." });
});

const khoiPhucSinhVien = endpoint(async (req, res) => {
  onlyFields(req.body, []);
  if (!validId(req.params.userId)) fail("ID tài khoản không hợp lệ.");
  const restored = await NguoiDung.findOneAndUpdate(
    { _id: req.params.userId, role: "STUDENT", isDeleted: true },
    { $set: { isDeleted: false, isActive: false }, $unset: { deletedAt: "", classClosureId: "" }, $inc: { authVersion: 1 } },
    { returnDocument: "after", runValidators: true }
  ).select("_id");
  if (!restored) return res.status(404).json({ message: "Không tìm thấy sinh viên trong mục Đã xóa." });
  res.json({ message: "Đã khôi phục sinh viên. Tài khoản đang khóa; chọn Mở khóa nếu muốn cho đăng nhập lại." });
});

module.exports = {
  xoaSinhVien, khoiPhucSinhVien,
  taoLopSinhVien,
  layDanhSachLopSinhVien,
  doiTenLopSinhVien,
  taoTaiKhoan,
  layDanhSachTaiKhoan,
  capNhatTaiKhoan,
  datTrangThaiTaiKhoan,
  datLaiMatKhau,
};
