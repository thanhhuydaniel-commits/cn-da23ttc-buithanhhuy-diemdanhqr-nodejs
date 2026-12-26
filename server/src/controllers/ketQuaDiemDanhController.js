const DiemDanhSession = require("../models/DiemDanhSession");
const LopHocPhan = require("../models/LopHocPhan");
const KetQuaDiemDanh = require("../models/KetQuaDiemDanh");
const KhoaThietBiSession = require("../models/KhoaThietBiSession");
const { laThanhVienSession } = require("../services/thanhVienSession");
const { verifyQrToken } = require("../services/qrTokenService");
const { layThongTinThietBi } = require("../services/thietBiDiemDanh");
const { giuKhoaDiemDanhSession } = require("../services/khoaDiemDanhSession");
const { thongBaoThayDoiDiemDanh } = require("../services/suKienDiemDanh");

function taoPhanHoiKetQua(ketQua) {
  return {
    id: ketQua._id.toString(),
    attendanceSessionId: ketQua.attendanceSessionId.toString(),
    studentId: ketQua.studentId.toString(),
    attendedAt: ketQua.attendedAt,
    method: ketQua.method,
  };
}

async function guiDiemDanh(req, res) {
  const { sessionId } = req.params;
  const { token } = req.body || {};

  if (typeof sessionId !== "string" || !/^[a-f0-9]{24}$/i.test(sessionId)) {
    return res.status(400).json({ message: "ID phiên không hợp lệ." });
  }
  if (typeof token !== "string" || !token || token.length > 100) {
    return res.status(400).json({ message: "Thiếu token QR hợp lệ." });
  }

  return giuKhoaDiemDanhSession(sessionId, async () => {
    const session = await DiemDanhSession.findById(sessionId).lean();
    if (!session) return res.status(404).json({ message: "Không tìm thấy phiên điểm danh." });
    if (session.status !== "OPEN") return res.status(409).json({ message: "Phiên điểm danh đã đóng." });

    const hocPhan = await LopHocPhan.findOne({ _id: session.courseSectionId, isActive: true }).lean();
    if (!hocPhan) return res.status(409).json({ message: "Lớp học phần không còn hoạt động." });

    // Sinh viên được xác định từ tài khoản đăng nhập.
    const studentId = req.authUser._id;
    if (!(await laThanhVienSession(session, studentId))) {
      return res.status(403).json({
        message:
          "Bạn chưa thuộc danh sách của buổi điểm danh này. Nếu vừa được thêm vào lớp, bạn sẽ tham gia từ buổi sau, trừ khi giảng viên bổ sung vào buổi đang mở.",
      });
    }

    const acceptedAt = Date.now();
    const checked = verifyQrToken(session._id.toString(), token, acceptedAt);
    if (!checked.valid) {
      return res.status(400).json({
        code: checked.code,
        message: checked.code === "EXPIRED_TOKEN"
          ? "QR đã hết hạn. Vui lòng quét mã mới."
          : "QR không hợp lệ hoặc không thuộc phiên này.",
      });
    }

    const filter = { attendanceSessionId: session._id, studentId };
    let ketQua = await KetQuaDiemDanh.findOne(filter).lean();
    if (ketQua) {
      return res.json({
        message: "Bạn đã điểm danh phiên này.",
        alreadyRecorded: true,
        attendanceRecord: taoPhanHoiKetQua(ketQua),
      });
    }

    const { deviceCookieHash } = layThongTinThietBi(req, res);

    if (deviceCookieHash) {
      const conflictLock = await KhoaThietBiSession.findOne({
        attendanceSessionId: session._id,
        studentId: { $ne: studentId },
        deviceCookieHash,
      }).lean();
      if (conflictLock) {
        return res.status(403).json({
          code: "DEVICE_ALREADY_USED_FOR_SESSION",
          message:
            "Thiết bị này đã được sử dụng để điểm danh cho một sinh viên khác trong buổi học này. Nếu bạn gặp sự cố thiết bị, vui lòng báo giảng viên để được điểm danh thủ công.",
        });
      }
    }

    try {
      ketQua = await KetQuaDiemDanh.create({
        ...filter,
        attendedAt: new Date(acceptedAt),
        method: "QR",
        markedBy: studentId,
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      ketQua = await KetQuaDiemDanh.findOne(filter).lean();
      if (!ketQua) throw error;
      return res.json({
        message: "Bạn đã điểm danh phiên này.",
        alreadyRecorded: true,
        attendanceRecord: taoPhanHoiKetQua(ketQua),
      });
    }

    if (deviceCookieHash) {
      try {
        await KhoaThietBiSession.create({
          attendanceSessionId: session._id,
          studentId,
          deviceCookieHash,
        });
      } catch (lockError) {
        if (lockError.code !== 11000) throw lockError;
      }
    }

    thongBaoThayDoiDiemDanh(req, session);
    return res.status(201).json({
      message: "Điểm danh thành công.",
      alreadyRecorded: false,
      attendanceRecord: taoPhanHoiKetQua(ketQua),
    });
  });
}

module.exports = { guiDiemDanh };
