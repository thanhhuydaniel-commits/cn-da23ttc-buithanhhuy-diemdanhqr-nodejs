const GhiDanh = require("../models/GhiDanh");
const LopHocPhan = require("../models/LopHocPhan");
const DiemDanhSession = require("../models/DiemDanhSession");
const KetQuaDiemDanh = require("../models/KetQuaDiemDanh");
const LopSinhVien = require("../models/LopSinhVien");
const NguoiDung = require("../models/NguoiDung");
const { coDanhSachDaChot, ghiDanhCuDuDieuKien } = require("../services/thanhVienSession");

// Mọi truy vấn bắt đầu từ sinh viên đã được middleware xác thực.
// Không nhận studentId từ query/body; không gửi danh sách lớp hay kết quả người khác.
async function tongQuanSinhVien(req, res) {
  const sinhVien = req.authUser;
  const [danhSachGhiDanh, lopSinhVien] = await Promise.all([
    GhiDanh.find({ studentId: sinhVien._id }).select("courseSectionId attendanceStartsAt").lean(),
    sinhVien.studentClassId
      ? LopSinhVien.findById(sinhVien.studentClassId).select("code name").lean()
      : null,
  ]);
  const danhSachHocPhan = await LopHocPhan.find({
    _id: { $in: danhSachGhiDanh.map((item) => item.courseSectionId) },
    isActive: true,
  }).sort({ createdAt: -1, _id: -1 }).lean();
  const [danhSachGiangVien, sessions] = await Promise.all([
    NguoiDung.find({ _id: { $in: danhSachHocPhan.map((item) => item.lecturerId) } })
      .select("fullName").lean(),
    DiemDanhSession.find({ courseSectionId: { $in: danhSachHocPhan.map((item) => item._id) } })
      .select("courseSectionId title status openedAt closedAt rosterVersion participants.studentId")
      .sort({ openedAt: -1, _id: -1 }).lean(),
  ]);
  const danhSachKetQua = await KetQuaDiemDanh.find({
    studentId: sinhVien._id,
    attendanceSessionId: { $in: sessions.map((item) => item._id) },
  }).select("attendanceSessionId attendedAt method").lean();
  const recordMap = new Map(danhSachKetQua.map((item) => [String(item.attendanceSessionId), item]));
  const lecturerMap = new Map(danhSachGiangVien.map((item) => [String(item._id), item.fullName]));
  const byCourse = new Map();
  const pendingOpen = new Set();
  const byEnrollment = new Map(danhSachGhiDanh.map((e) => [String(e.courseSectionId), e]));
  const summary = { courses: danhSachHocPhan.length, open: 0, present: 0, absent: 0 };
  for (const session of sessions) {
    const ketQua = recordMap.get(String(session._id));
    const eligible = coDanhSachDaChot(session)
      ? session.participants.some((p) => String(p.studentId) === String(sinhVien._id))
      : ghiDanhCuDuDieuKien(byEnrollment.get(String(session.courseSectionId)), session) || Boolean(ketQua);
    if (!eligible) {
      if (session.status === "OPEN") pendingOpen.add(String(session.courseSectionId));
      continue;
    }
    const result = ketQua ? "PRESENT" : session.status === "CLOSED" ? "ABSENT" : "NOT_RECORDED";
    if (session.status === "OPEN") summary.open += 1;
    if (result === "PRESENT") summary.present += 1;
    if (result === "ABSENT") summary.absent += 1;
    const courseId = String(session.courseSectionId);
    if (!byCourse.has(courseId)) byCourse.set(courseId, []);
    byCourse.get(courseId).push({
      id: String(session._id), title: session.title, status: session.status,
      openedAt: session.openedAt, closedAt: session.closedAt,
      result, attendedAt: ketQua?.attendedAt || null, method: ketQua?.method || null,
      historyMode: coDanhSachDaChot(session) ? "SNAPSHOT" : "LEGACY",
    });
  }
  return res.json({
    student: {
      id: String(sinhVien._id), fullName: sinhVien.fullName,
      email: sinhVien.email, studentCode: sinhVien.studentCode,
      studentClass: lopSinhVien ? { code: lopSinhVien.code, name: lopSinhVien.name } : null,
    },
    courses: danhSachHocPhan.map((hocPhan) => ({
      id: String(hocPhan._id), name: hocPhan.name, subjectName: hocPhan.subjectName,
      subjectCode: hocPhan.subjectCode || "", semester: hocPhan.semester,
      scheduleNote: hocPhan.scheduleNote || "",
      lecturerName: lecturerMap.get(String(hocPhan.lecturerId)) || "Chưa có thông tin",
      sessions: byCourse.get(String(hocPhan._id)) || [],
      hasPendingOpenSession: pendingOpen.has(String(hocPhan._id)),
    })),
    summary, serverTime: new Date(),
  });
}

module.exports = { tongQuanSinhVien };
