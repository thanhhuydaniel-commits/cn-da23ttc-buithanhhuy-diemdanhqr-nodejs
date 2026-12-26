const LopHocPhan = require("../models/LopHocPhan");
const DiemDanhSession = require("../models/DiemDanhSession");
const { giuKhoaDiemDanhSession } = require("../services/khoaDiemDanhSession");
const { taoDanhSachDiemDanh } = require("../services/danhSachDiemDanhService");
const { taoFileDiemDanhExcel } = require("../services/xuatDiemDanhExcelService");

const validId = (value) => typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);

// Chuyển thành tên ngắn, không dấu, dùng được trên Windows.
const safeName = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .slice(0, 35)
    .replace(/^-+|-+$/g, "");

async function xuatDiemDanhExcel(req, res) {
  res.set("Cache-Control", "no-store");

  const { courseSectionId, sessionId } = req.params;
  if (!validId(courseSectionId) || !validId(sessionId)) {
    return res.status(400).json({ message: "ID lớp học phần hoặc phiên không hợp lệ." });
  }

  const lopHocPhan = await LopHocPhan.findOne({ _id: courseSectionId, lecturerId: req.authUser._id, isActive: true });
  if (!lopHocPhan) {
    return res.status(404).json({ message: "Không tìm thấy lớp học phần thuộc quyền quản lý của bạn." });
  }

  const danhSachDiemDanh = await giuKhoaDiemDanhSession(sessionId, async () => {
    const session = await DiemDanhSession.findOne({ _id: sessionId, courseSectionId: lopHocPhan._id });
    return session ? taoDanhSachDiemDanh(lopHocPhan, session) : null;
  });

  if (!danhSachDiemDanh) {
    return res.status(404).json({ message: "Không tìm thấy phiên điểm danh của lớp này." });
  }

  const buffer = await taoFileDiemDanhExcel(danhSachDiemDanh, req.authUser.fullName);
  const classCodes = [...new Set(danhSachDiemDanh.students.map((sv) => sv.studentClassCode).filter(Boolean))];
  const className = classCodes.length === 1 ? safeName(classCodes[0]) : classCodes.length > 1 ? "NhieuLop" : "ChuaGanLop";
  const sessionName = safeName(danhSachDiemDanh.attendanceSession.title).replace(/^diem-danh-?/i, "") || "Phien";
  const attendanceDate = new Date(danhSachDiemDanh.attendanceSession.openedAt)
    .toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" })
    .replace(/\//g, "-");

  res.attachment(`DiemDanh_${className}_${sessionName}_${attendanceDate}.xlsx`);
  res.set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  return res.send(buffer);
}

module.exports = { xuatDiemDanhExcel };