const LopHocPhan = require("../models/LopHocPhan");
const GhiDanh = require("../models/GhiDanh");
const NguoiDung = require("../models/NguoiDung");
const LopSinhVien = require("../models/LopSinhVien");
const DiemDanhSession = require("../models/DiemDanhSession");
const KetQuaDiemDanh = require("../models/KetQuaDiemDanh");
const {
  giuKhoaHocPhan,
  giuKhoaNhieuSession,
  giuKhoaTaoHocPhan, giuKhoaDanhMuc,
} = require("../services/khoaDiemDanhSession");

const { layDanhMuc } = require("../services/danhMucDaoTaoService");
const {
  cungHocPhan,
  taoKhoaHocPhan,
} = require("../../public/assets/nhan-dien-hoc-phan");

// Đọc theo lô, chỉ lấy lớp của sinh viên đã ghi danh trong các học phần của giảng viên.
// Giữ cả sinh viên bị khóa để việc khóa tài khoản không làm mất nhãn lớp học phần.
async function layLopSinhVienTheoHocPhan(danhSachHocPhan) {
  const result = new Map();
  if (!danhSachHocPhan.length) return result;
  const danhSachGhiDanh = await GhiDanh.find({ courseSectionId: { $in: danhSachHocPhan.map((hocPhan) => hocPhan._id) } })
    .select("courseSectionId studentId").lean();
  if (!danhSachGhiDanh.length) return result;
  const studentIds = [...new Set(danhSachGhiDanh.map((item) => item.studentId.toString()))];
  const danhSachSinhVien = await NguoiDung.find({ _id: { $in: studentIds }, role: "STUDENT" })
    .select("studentClassId").lean();
  const classIds = [...new Set(danhSachSinhVien.filter((sinhVien) => sinhVien.studentClassId).map((sinhVien) => sinhVien.studentClassId.toString()))];
  const classes = await LopSinhVien.find({ _id: { $in: classIds } }).select("code name").lean();
  const byClass = new Map(classes.map((item) => [item._id.toString(), { id: item._id.toString(), code: item.code, name: item.name }]));
  const byStudent = new Map(danhSachSinhVien.map((sinhVien) => [sinhVien._id.toString(), byClass.get(sinhVien.studentClassId?.toString())]));
  for (const ghiDanh of danhSachGhiDanh) {
    const lopSinhVien = byStudent.get(ghiDanh.studentId.toString());
    if (!lopSinhVien) continue;
    const sectionId = ghiDanh.courseSectionId.toString();
    if (!result.has(sectionId)) result.set(sectionId, new Map());
    result.get(sectionId).set(lopSinhVien.id, lopSinhVien);
  }
  return new Map([...result].map(([id, items]) => [id, [...items.values()].sort((a, b) => a.code.localeCompare(b.code, "vi"))]));
}

function taoPhanHoiHocPhan(hocPhan) {
  return {
    id: hocPhan._id.toString(),
    name: hocPhan.name,
    subjectName: hocPhan.subjectName,
    subjectCode: hocPhan.subjectCode || "",
    semester: hocPhan.semester,
    lecturerId: hocPhan.lecturerId.toString(),
    scheduleNote: hocPhan.scheduleNote,
    isActive: hocPhan.isActive,
    createdAt: hocPhan.createdAt,
    updatedAt: hocPhan.updatedAt,
  };
}

async function taoLopHocPhan(req, res) {
  const {
    name,
    subjectName,
    subjectCode = "",
    semester,
    scheduleNote = "",
  } = req.body || {};

  if (
    typeof name !== "string" ||
    typeof subjectName !== "string" ||
    typeof subjectCode !== "string" ||
    typeof semester !== "string" ||
    typeof scheduleNote !== "string"
  ) {
    return res.status(400).json({
      message: "Thông tin lớp học phần không hợp lệ.",
    });
  }

  const sectionData = {
    name: name.trim(),
    subjectName: subjectName.trim(),
    subjectCode: subjectCode.trim(),
    semester: semester.trim(),
    scheduleNote: scheduleNote.trim(),
    lecturerId: req.authUser._id,
  };

  if (
    !sectionData.name ||
    sectionData.name.length > 150 ||
    !sectionData.subjectName ||
    sectionData.subjectName.length > 150 ||
    (sectionData.subjectCode !== "" && !/^(?:\d{6}|\d{3}\.\d{2})$/.test(sectionData.subjectCode)) ||
    !sectionData.semester ||
    sectionData.semester.length > 80 ||
    sectionData.scheduleNote.length > 200
  ) {
    return res.status(400).json({
      message:
        "Thông tin lớp học phần bị bỏ trống hoặc vượt độ dài cho phép.",
    });
  }

    await LopHocPhan.init();

  return giuKhoaDanhMuc(async () => {
    if (sectionData.subjectCode) {
      const catalog = await layDanhMuc({ includeInactive: true });
      const subject = catalog.subjects.find((item) => item.code === sectionData.subjectCode);
      if (subject && !subject.isActive) return res.status(409).json({ message: "Môn đã ngừng sử dụng. Hãy mở lại form và chọn môn khác." });
      if (subject && subject.name !== sectionData.subjectName) return res.status(409).json({ message: "Thông tin môn vừa thay đổi. Hãy mở lại form để lấy danh mục mới." });
    }
    return giuKhoaTaoHocPhan(
    req.authUser._id,
    async () => {
      function sendDuplicate(existing) {
        return res.status(409).json({
          code: "COURSE_SECTION_EXISTS",

          message:
            "Học phần này đã tồn tại. Hãy vào học phần đã có để thêm sinh viên, hoặc chọn nhóm/học kỳ khác.",

          courseSection: taoPhanHoiHocPhan(existing),
        });
      }

      // Đối chiếu cả học phần cũ chưa có dedupeKey.
      const existingSections = await LopHocPhan.find({
        lecturerId: req.authUser._id,
        isActive: true,
      })
        .sort({ createdAt: 1, _id: 1 })
        .lean();

      const duplicate = existingSections.find(
        (item) => cungHocPhan(item, sectionData)
      );

      if (duplicate) {
        return sendDuplicate(duplicate);
      }

      const dedupeKey = taoKhoaHocPhan(sectionData);

      try {
        const hocPhan = await LopHocPhan.create({
          ...sectionData,
          dedupeKey,
        });

        return res.status(201).json({
          message: "Tạo lớp học phần thành công.",
          courseSection: taoPhanHoiHocPhan(hocPhan),
        });
      } catch (error) {
        // MongoDB cũng có thể phát hiện trùng khi ghi.
        if (error.code === 11000) {
          const existing = await LopHocPhan.findOne({
            lecturerId: req.authUser._id,
            isActive: true,
            dedupeKey,
          }).lean();

          if (existing) {
            return sendDuplicate(existing);
          }
        }

        throw error;
      }
    }
    );
  });
}

async function layHocPhanCuaToi(req, res) {
  const danhSachHocPhan = await LopHocPhan.find({
    lecturerId: req.authUser._id,
    isActive: true,
  })
    .select(
      "_id name subjectName subjectCode semester lecturerId scheduleNote isActive createdAt updatedAt"
    )
    .sort({ createdAt: -1 })
    .lean();

  const danhSachLopSinhVien = await layLopSinhVienTheoHocPhan(danhSachHocPhan);
  res.json({
    courseSections: danhSachHocPhan.map((hocPhan) => ({
      ...taoPhanHoiHocPhan(hocPhan),
      studentClasses: danhSachLopSinhVien.get(hocPhan._id.toString()) || [],
    })),
  });
}

// Kiểm tra chủ học phần và giữ các khóa cần thiết.
async function giuKhoaXoaHocPhan(req, res, task) {
  const { courseSectionId } = req.params;

  if (
    typeof courseSectionId !== "string" ||
    !/^[a-fA-F0-9]{24}$/.test(courseSectionId)
  ) {
    return res.status(400).json({
      message: "ID lớp học phần không hợp lệ.",
    });
  }

  return giuKhoaHocPhan(courseSectionId, async () => {
    const hocPhan = await LopHocPhan.findOne({
      _id: courseSectionId,
      lecturerId: req.authUser._id,
      isActive: true,
    }).lean();

    if (!hocPhan) {
      return res.status(404).json({
        message: "Không tìm thấy lớp học phần đang hoạt động của bạn.",
      });
    }

    const sessions = await DiemDanhSession.find({
      courseSectionId: hocPhan._id,
    })
      .select("_id")
      .lean();

    return giuKhoaNhieuSession(
      sessions.map((item) => item._id),
      () => task(hocPhan)
    );
  });
}

// Đọc số dữ liệu thuộc đúng học phần đang chọn.
async function docThongTinXoaHocPhan(hocPhan) {
  const sessions = await DiemDanhSession.find({
    courseSectionId: hocPhan._id,
  })
    .select("_id status")
    .lean();

  const sessionIds = sessions.map((item) => item._id);

  const [enrollmentCount, recordCount] = await Promise.all([
    GhiDanh.countDocuments({
      courseSectionId: hocPhan._id,
    }),

    KetQuaDiemDanh.countDocuments({
      attendanceSessionId: { $in: sessionIds },
    }),
  ]);

  return {
    sessionIds,

    counts: {
      sessions: sessions.length,
      enrollments: enrollmentCount,
      records: recordCount,
    },

    hasOpenSession: sessions.some(
      (item) => item.status === "OPEN"
    ),
  };
}

// Chỉ xem trước, chưa xóa dữ liệu.
async function xemTruocXoaHocPhan(req, res) {
  res.set("Cache-Control", "no-store");

  return giuKhoaXoaHocPhan(req, res, async (hocPhan) => {
    const info = await docThongTinXoaHocPhan(hocPhan);

    return res.json({
      courseSection: taoPhanHoiHocPhan(hocPhan),
      counts: info.counts,
      hasOpenSession: info.hasOpenSession,
    });
  });
}

// Xóa học phần và toàn bộ dữ liệu điểm danh thuộc học phần đó.
async function xoaLopHocPhan(req, res) {
  const { confirmationText, expectedCounts } = req.body || {};

  const confirmation =
    typeof confirmationText === "string"
      ? confirmationText.trim().normalize("NFC")
      : "";

  if (confirmation !== "XÓA") {
    return res.status(400).json({
      message: "Bạn phải nhập đúng chữ XÓA để xác nhận.",
    });
  }

  const countKeys = ["sessions", "enrollments", "records"];

  if (
    !expectedCounts ||
    typeof expectedCounts !== "object" ||
    Array.isArray(expectedCounts) ||
    !countKeys.every(
      (key) =>
        Number.isSafeInteger(expectedCounts[key]) &&
        expectedCounts[key] >= 0
    )
  ) {
    return res.status(400).json({
      message: "Thiếu thông tin xem trước. Hãy đóng hộp thoại và bấm Xóa lại.",
    });
  }

  return giuKhoaXoaHocPhan(req, res, async (hocPhan) => {
    const info = await docThongTinXoaHocPhan(hocPhan);

    if (info.hasOpenSession) {
      return res.status(409).json({
        message:
          "Học phần còn buổi điểm danh đang mở. Hãy kết thúc buổi, sau đó mở lại hộp thoại xóa.",
      });
    }

    // Không xóa dựa trên số liệu xem trước đã cũ.
    const changed = countKeys.some(
      (key) => expectedCounts[key] !== info.counts[key]
    );

    if (changed) {
      return res.status(409).json({
        message:
          "Dữ liệu học phần đã thay đổi. Hãy đóng hộp thoại và bấm Xóa lại để kiểm tra số liệu mới.",
      });
    }

    // Xóa kết quả thuộc các phiên của đúng học phần này.
    const deletedRecords = await KetQuaDiemDanh.deleteMany({
      attendanceSessionId: { $in: info.sessionIds },
    });

    // Xóa các phiên của học phần.
    const deletedSessions = await DiemDanhSession.deleteMany({
      courseSectionId: hocPhan._id,
    });

    // Xóa ghi danh, không xóa tài khoản sinh viên.
    const deletedEnrollments = await GhiDanh.deleteMany({
      courseSectionId: hocPhan._id,
    });

    // Cuối cùng mới xóa học phần.
    await LopHocPhan.deleteOne({
      _id: hocPhan._id,
      lecturerId: req.authUser._id,
    });

    return res.json({
      message: "Đã xóa vĩnh viễn học phần và dữ liệu điểm danh liên quan.",
      courseSectionId: hocPhan._id.toString(),

      deletedCounts: {
        sessions: deletedSessions.deletedCount,
        enrollments: deletedEnrollments.deletedCount,
        records: deletedRecords.deletedCount,
      },
    });
  });
}

module.exports = {
  taoLopHocPhan,
  layHocPhanCuaToi,
  xemTruocXoaHocPhan,
  xoaLopHocPhan,
};
