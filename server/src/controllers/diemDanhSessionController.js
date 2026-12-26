const DiemDanhSession = require("../models/DiemDanhSession");
const { giuKhoaDiemDanhSession, giuKhoaHocPhan } = require("../services/khoaDiemDanhSession");
const { chotSinhVienHocPhan } = require("../services/thanhVienSession");
const { isValidId, timHocPhanCuaToi } = require("./ghiDanhController");

// Chọn các thông tin phiên trả về cho người dùng.
function taoPhanHoiSession(session) {
  return {
    id: session._id.toString(),
    courseSectionId: session.courseSectionId.toString(),
    title: session.title,
    createdBy: session.createdBy.toString(),
    status: session.status,
    openedAt: session.openedAt,
    closedAt: session.closedAt,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
  };
}

// Mở phiên điểm danh mới.
async function moSessionDiemDanh(req, res) {
  const hocPhan = await timHocPhanCuaToi(req, res);
  if (!hocPhan) return;

  const { title } = req.body || {};
  if (typeof title !== "string" || !title.trim() || title.trim().length > 150) {
    return res.status(400).json({ message: "Tên phiên phải có từ 1 đến 150 ký tự." });
  }

  return giuKhoaHocPhan(hocPhan._id, async () => {
    // Học phần có thể đã bị xóa trong lúc yêu cầu đang chờ.
    if (!(await timHocPhanCuaToi(req, res))) return;
    // Chờ tạo index giới hạn một phiên OPEN cho mỗi lớp.
    await DiemDanhSession.init();

    let session;
    try {
      const openedAt = new Date();
      const thanhVien = await chotSinhVienHocPhan(hocPhan._id, req.authUser._id, openedAt);
      session = await DiemDanhSession.create({
        courseSectionId: hocPhan._id,
        title: title.trim(),
        createdBy: req.authUser._id,
        status: "OPEN",
        openedAt,
        closedAt: null,
        rosterVersion: 1,
        participants: thanhVien,
      });
    } catch (error) {
      // Index chặn việc mở thêm khi lớp còn phiên OPEN.
      if (error.code === 11000) {
        return res.status(409).json({ message: "Lớp học phần đã có phiên đang mở. Hãy đóng phiên đó trước." });
      }
      throw error;
    }

    res.status(201).json({ message: "Mở phiên điểm danh thành công.", attendanceSession: taoPhanHoiSession(session) });
  });
}

// Xem các phiên của lớp học phần, phiên mới nhất trước.
async function layDanhSachSessionDiemDanh(req, res) {
  const hocPhan = await timHocPhanCuaToi(req, res);
  if (!hocPhan) return;

  const sessions = await DiemDanhSession.find({ courseSectionId: hocPhan._id }).sort({ createdAt: -1, _id: -1 }).lean();
  res.json({ courseSectionId: hocPhan._id.toString(), attendanceSessions: sessions.map(taoPhanHoiSession) });
}

// Đóng phiên điểm danh đang mở.
async function dongSessionDiemDanh(req, res) {
  const hocPhan = await timHocPhanCuaToi(req, res);
  if (!hocPhan) return;

  const { sessionId } = req.params;
  if (!isValidId(sessionId)) return res.status(400).json({ message: "ID phiên điểm danh không hợp lệ." });

  return giuKhoaDiemDanhSession(sessionId, async () => {
    const session = await DiemDanhSession.findOneAndUpdate(
      { _id: sessionId, courseSectionId: hocPhan._id, status: "OPEN" },
      { $set: { status: "CLOSED", closedAt: new Date() } },
      { returnDocument: "after", runValidators: true }
    ).lean();

    if (!session) {
      const existing = await DiemDanhSession.findOne({ _id: sessionId, courseSectionId: hocPhan._id }).lean();
      if (!existing) {
        return res.status(404).json({ message: "Không tìm thấy phiên điểm danh trong lớp học phần này." });
      }
      return res.status(409).json({ message: "Phiên điểm danh đã đóng." });
    }

    req.app.get("io")?.attendanceQrRooms?.closeSession(session._id.toString());
    return res.json({ message: "Đóng phiên điểm danh thành công.", attendanceSession: taoPhanHoiSession(session) });
  });
}

module.exports = { moSessionDiemDanh, layDanhSachSessionDiemDanh, dongSessionDiemDanh };
