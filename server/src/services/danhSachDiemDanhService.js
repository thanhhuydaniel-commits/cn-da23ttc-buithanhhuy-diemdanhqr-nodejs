const KetQuaDiemDanh = require("../models/KetQuaDiemDanh");
const NguoiDung = require("../models/NguoiDung");
const { layThanhVienSession, coDanhSachDaChot } = require("./thanhVienSession");

async function taoDanhSachDiemDanh(lopHocPhan, session) {
  const [thanhVien, danhSachKetQua] = await Promise.all([
    layThanhVienSession(session),
    KetQuaDiemDanh.find({ attendanceSessionId: session._id }).select("studentId attendedAt method note markedBy").lean(),
  ]);
  const accounts = await NguoiDung.find({ _id: { $in: thanhVien.map((p) => p.studentId) } }).select("isActive").lean();
  const active = new Map(accounts.map((account) => [String(account._id), account.isActive]));
  const recordsByStudent = new Map(danhSachKetQua.map((ketQua) => [ketQua.studentId.toString(), ketQua]));

  const danhSachSinhVien = thanhVien.map((sinhVien) => {
    const studentId = sinhVien.studentId.toString();
    const ketQua = recordsByStudent.get(studentId);
    return {
      studentId,
      studentCode: sinhVien.studentCode || "",
      studentClassCode: sinhVien.studentClassCode || "",
      fullName: sinhVien.fullName,
      isActive: active.get(studentId) ?? false,
      status: ketQua ? "PRESENT" : session.status === "CLOSED" ? "ABSENT" : "NOT_RECORDED",
      attendedAt: ketQua?.attendedAt || null,
      method: ketQua?.method || null,
      markedBy: ketQua?.markedBy?.toString() || null,
      note: ketQua?.note || "",
    };
  }).sort((a, b) => a.studentCode.localeCompare(b.studentCode, "vi", { numeric: true }));

  const presentCount = danhSachSinhVien.filter((sv) => sv.status === "PRESENT").length;
  return {
    courseSection: {
      id: lopHocPhan._id,
      name: lopHocPhan.name,
      subjectName: lopHocPhan.subjectName,
      subjectCode: lopHocPhan.subjectCode || "",
      semester: lopHocPhan.semester || "",
    },
    attendanceSession: {
      id: session._id,
      title: session.title,
      status: session.status,
      openedAt: session.openedAt,
      closedAt: session.closedAt,
      historyMode: coDanhSachDaChot(session) ? "SNAPSHOT" : "LEGACY",
    },
    summary: { totalStudents: danhSachSinhVien.length, presentCount, notRecordedCount: danhSachSinhVien.length - presentCount },
    students: danhSachSinhVien,
    serverTime: new Date(),
  };
}

module.exports = { taoDanhSachDiemDanh };
