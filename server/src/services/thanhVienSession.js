const GhiDanh = require("../models/GhiDanh");
const NguoiDung = require("../models/NguoiDung");
const LopSinhVien = require("../models/LopSinhVien");

const coDanhSachDaChot = (session) => session.rosterVersion === 1 && Array.isArray(session.participants);

function ghiDanhCuDuDieuKien(ghiDanh, session) {
  return Boolean(ghiDanh && (!ghiDanh.attendanceStartsAt || new Date(ghiDanh.attendanceStartsAt) <= new Date(session.openedAt)));
}

async function chotThongTinSinhVien(danhSachSinhVien, addedBy, addedAt = new Date(), { isNewSession = false, useClassHistory = false } = {}) {
  const classIds = [...new Set(danhSachSinhVien.map((s) => s.studentClassId?.toString()).filter(Boolean))];
  const classes = await LopSinhVien.find({ _id: { $in: classIds } }).select("code isActive").lean();
  const byId = new Map(classes.map((c) => [String(c._id), c]));
  const canAttend = (sinhVien) => sinhVien.isActive !== false || byId.get(sinhVien.studentClassId?.toString())?.isActive !== false;
  // Chỉ lọc tài khoản đã ngừng thuộc lớp đã kết thúc khi mở buổi mới.
  const participants = isNewSession ? danhSachSinhVien.filter(canAttend) : danhSachSinhVien;
  const openedAt = new Date(addedAt).getTime();
  return participants.map((sinhVien) => {
    const firstLaterTransfer = useClassHistory && sinhVien.studentClassHistory?.find(
      (transfer) => new Date(transfer.transferredAt).getTime() > openedAt
    );
    return {
      studentId: sinhVien._id, studentCode: sinhVien.studentCode || "", fullName: sinhVien.fullName,
      studentClassCode: firstLaterTransfer?.fromClassCode || byId.get(sinhVien.studentClassId?.toString())?.code || "",
      addedAt, addedBy,
    };
  });
}

async function layThanhVienSession(session) {
  if (coDanhSachDaChot(session)) return session.participants;
  // Tương thích buổi cũ: giữ ghi danh cũ, loại lượt thêm mới sau thời điểm mở.
  const danhSachGhiDanh = await GhiDanh.find({ courseSectionId: session.courseSectionId })
    .select("studentId attendanceStartsAt").lean();
  const eligible = danhSachGhiDanh.filter((item) => ghiDanhCuDuDieuKien(item, session));
  const danhSachSinhVien = await NguoiDung.find({ _id: { $in: eligible.map((item) => item.studentId) }, role: "STUDENT" })
    .select("fullName studentCode studentClassId studentClassHistory.fromClassCode studentClassHistory.transferredAt").lean();
  return chotThongTinSinhVien(danhSachSinhVien, session.createdBy, session.openedAt, { useClassHistory: true });
}

async function chotSinhVienHocPhan(courseSectionId, addedBy, openedAt) {
  const danhSachGhiDanh = await GhiDanh.find({ courseSectionId }).select("studentId").lean();
  // Khóa riêng trong lớp đang hoạt động giữ tư cách tham gia như trước.
  const danhSachSinhVien = await NguoiDung.find({ _id: { $in: danhSachGhiDanh.map((item) => item.studentId) }, role: "STUDENT" })
    .select("fullName studentCode studentClassId isActive").lean();
  return chotThongTinSinhVien(danhSachSinhVien, addedBy, openedAt, { isNewSession: true });
}

async function laThanhVienSession(session, studentId) {
  if (coDanhSachDaChot(session)) return session.participants.some((p) => String(p.studentId) === String(studentId));
  const ghiDanh = await GhiDanh.findOne({ courseSectionId: session.courseSectionId, studentId })
    .select("attendanceStartsAt").lean();
  return Boolean(ghiDanh && ghiDanhCuDuDieuKien(ghiDanh, session));
}

module.exports = { coDanhSachDaChot, ghiDanhCuDuDieuKien, chotThongTinSinhVien, chotSinhVienHocPhan, layThanhVienSession, laThanhVienSession };
