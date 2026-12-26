const LopHocPhan = require("../models/LopHocPhan");
const DiemDanhSession = require("../models/DiemDanhSession");
const KetQuaDiemDanh = require("../models/KetQuaDiemDanh");
const NguoiDung = require("../models/NguoiDung");
const { laThanhVienSession } = require("../services/thanhVienSession");
const { giuKhoaDiemDanhSession } = require("../services/khoaDiemDanhSession");
const { thongBaoThayDoiDiemDanh } = require("../services/suKienDiemDanh");

const isValidId = (value) => typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);

function guiKetQuaDiemDanh(res, ketQua, alreadyRecorded) {
  return res.status(alreadyRecorded ? 200 : 201).json({
    message: alreadyRecorded
      ? "Sinh viên đã có mặt. Giữ nguyên kết quả trước đó."
      : "Đã ghi nhận có mặt bằng điểm danh thủ công.",
    alreadyRecorded,
    attendanceRecord: {
      id: ketQua._id,
      attendanceSessionId: ketQua.attendanceSessionId,
      studentId: ketQua.studentId,
      attendedAt: ketQua.attendedAt,
      method: ketQua.method,
      markedBy: ketQua.markedBy,
      note: ketQua.note || "",
    },
  });
}

async function ghiNhanDiemDanhThuCong(req, res) {
  res.set("Cache-Control", "no-store");

  const { courseSectionId, sessionId } = req.params;
  const { studentId, note } = req.body || {};

  if (![courseSectionId, sessionId, studentId].every(isValidId)) {
    return res.status(400).json({ message: "ID lớp học phần, phiên hoặc sinh viên không hợp lệ." });
  }
  if (typeof note !== "string" || !note.trim() || note.trim().length > 300) {
    return res.status(400).json({ message: "Lý do phải có từ 1 đến 300 ký tự." });
  }

  const lopHocPhan = await LopHocPhan.findOne({ _id: courseSectionId, lecturerId: req.authUser._id, isActive: true });
  if (!lopHocPhan) {
    return res.status(404).json({ message: "Không tìm thấy lớp học phần thuộc quyền quản lý của bạn." });
  }

  return giuKhoaDiemDanhSession(sessionId, async () => {
    const session = await DiemDanhSession.findOne({ _id: sessionId, courseSectionId: lopHocPhan._id });
    if (!session) return res.status(404).json({ message: "Không tìm thấy phiên điểm danh của lớp này." });
    if (!["OPEN", "CLOSED"].includes(session.status)) {
      return res.status(409).json({ message: "Trạng thái phiên không cho phép điểm danh thủ công." });
    }
    if (!(await laThanhVienSession(session, studentId))) {
      return res.status(403).json({
        message: "Sinh viên không thuộc danh sách của buổi này. Thêm vào lớp học phần không tự bổ sung vào các buổi trước.",
      });
    }

    const pair = { attendanceSessionId: session._id, studentId };
    const existing = await KetQuaDiemDanh.findOne(pair);
    if (existing) return guiKetQuaDiemDanh(res, existing, true);

    if (!(await NguoiDung.exists({ _id: studentId, role: "STUDENT", isActive: true }))) {
      return res.status(409).json({ message: "Tài khoản sinh viên không tồn tại hoặc đã ngừng hoạt động." });
    }

    let ketQua;
    try {
      ketQua = await KetQuaDiemDanh.create({
        ...pair,
        attendedAt: new Date(),
        method: "MANUAL",
        markedBy: req.authUser._id,
        note: note.trim(),
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const duplicate = await KetQuaDiemDanh.findOne(pair);
      if (!duplicate) throw error;
      return guiKetQuaDiemDanh(res, duplicate, true);
    }

    thongBaoThayDoiDiemDanh(req, session);
    return guiKetQuaDiemDanh(res, ketQua, false);
  });
}

module.exports = { ghiNhanDiemDanhThuCong };
