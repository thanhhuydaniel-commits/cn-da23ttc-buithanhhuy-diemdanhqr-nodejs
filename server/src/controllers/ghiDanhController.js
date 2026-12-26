const LopHocPhan = require("../models/LopHocPhan");
const LopSinhVien = require("../models/LopSinhVien");
const NguoiDung = require("../models/NguoiDung");
const GhiDanh = require("../models/GhiDanh");
const DiemDanhSession = require("../models/DiemDanhSession");
const { giuKhoaHocPhan, giuKhoaDiemDanhSession, giuKhoaLopSinhVien } = require("../services/khoaDiemDanhSession");
const { layThanhVienSession, coDanhSachDaChot, chotThongTinSinhVien } = require("../services/thanhVienSession");
const { thongBaoThayDoiDiemDanh } = require("../services/suKienDiemDanh");

// Kiểm tra ID MongoDB: chuỗi gồm 24 ký tự hệ thập lục phân.
function isValidId(value) {
  return typeof value === "string" && /^[a-fA-F0-9]{24}$/.test(value);
}

// Tìm lớp học phần thuộc giảng viên đang đăng nhập.
async function timHocPhanCuaToi(req, res) {
  const { courseSectionId } = req.params;

  if (!isValidId(courseSectionId)) {
    res.status(400).json({
      message: "ID lớp học phần không hợp lệ.",
    });
    return null;
  }

  const hocPhan = await LopHocPhan.findOne({
    _id: courseSectionId,
    lecturerId: req.authUser._id,
    isActive: true,
  }).lean();

  if (!hocPhan) {
    res.status(404).json({
      message: "Không tìm thấy lớp học phần đang hoạt động của bạn.",
    });
    return null;
  }

  return hocPhan;
}

// Thêm sinh viên từ một lớp sinh viên vào lớp học phần.
async function themSinhVienTuLop(req, res) {
  const hocPhan = await timHocPhanCuaToi(req, res);
  if (!hocPhan) return;

  const { studentClassId, includeInOpenSession = false, openSessionId } = req.body || {};

  if (typeof includeInOpenSession !== "boolean" || (includeInOpenSession && !isValidId(openSessionId))) {
    return res.status(400).json({ message: "Lựa chọn thêm vào buổi đang mở hoặc ID buổi không hợp lệ." });
  }

  if (!isValidId(studentClassId)) {
    return res.status(400).json({
      message: "ID lớp sinh viên không hợp lệ.",
    });
  }

  const responseFields = {};
  return ghiDanhSinhVien(req, res, hocPhan, {
    includeInOpenSession, openSessionId, responseFields,
    withStudentClass: (work) => giuKhoaLopSinhVien(studentClassId, async () => {
      const lopSinhVien = await LopSinhVien.findOne({ _id: studentClassId, isActive: true }).select("code").lean();
      if (!lopSinhVien) return res.status(404).json({ message: "Không tìm thấy lớp sinh viên đang hoạt động." });
      responseFields.studentClassCode = lopSinhVien.code;
      return work();
    }),
    getStudents: () => NguoiDung.find({ studentClassId, role: "STUDENT", isActive: true })
      .select("fullName studentCode studentClassId").lean(),
    message: "Đã xử lý thêm sinh viên từ lớp sinh viên.",
  });
}

// Các cách thêm dùng cùng khóa và quy tắc lịch sử, giữ lớp sinh viên gốc.
async function ghiDanhSinhVien(req, res, hocPhan, options) {
  const { includeInOpenSession, openSessionId, getStudents } = options;
  return giuKhoaHocPhan(hocPhan._id, async () => {
  // Không ghi danh vào học phần đã bị xóa trong lúc chờ.
  if (!(await timHocPhanCuaToi(req, res))) return;

  async function performImport(openSession = null) {
      if (includeInOpenSession && (!openSession || openSession.status !== "OPEN" || String(openSession._id) !== openSessionId.toLowerCase())) {
        return res.status(409).json({ message: "Buổi được chọn đã đóng hoặc thay đổi. Hãy tải lại lớp và kiểm tra trước khi thêm sinh viên." });
      }
      const danhSachSinhVien = await getStudents();
      if (!danhSachSinhVien) return res.status(400).json({ message: "Có tài khoản không phải sinh viên đang hoạt động. Hãy tìm và chọn lại sinh viên." });
      // Đọc danh sách cũ trước khi ghi danh, kể cả khi buổi mở thuộc phiên bản cũ.
      const thanhVien = includeInOpenSession ? await layThanhVienSession(openSession) : null;
      const latest = await DiemDanhSession.findOne({ courseSectionId: hocPhan._id }).sort({ openedAt: -1 }).select("openedAt").lean();
      const attendanceStartsAt = new Date(Math.max(Date.now(), latest ? +new Date(latest.openedAt) + 1 : 0));
      // Chờ tạo index chống trùng trước khi ghi dữ liệu.
      await GhiDanh.init();

      let addedCount = 0;

      for (const sinhVien of danhSachSinhVien) {
        const now = new Date();

        try {
          const result = await GhiDanh.updateOne(
            {
              courseSectionId: hocPhan._id,
              studentId: sinhVien._id,
            },
            {
              // Chỉ ghi các trường này khi tạo bản ghi mới.
              $setOnInsert: {
                courseSectionId: hocPhan._id,
                studentId: sinhVien._id,
                addedBy: req.authUser._id,
                attendanceStartsAt,
                createdAt: now,
                updatedAt: now,
              },
            },
            {
              upsert: true,
              timestamps: false,
            }
          );

          addedCount += result.upsertedCount;
        } catch (error) {
          // Index chặn trùng nếu hai request cùng thêm một sinh viên.
          if (error.code !== 11000) {
            throw error;
          }
        }
      }

      let openSessionAddedCount = 0;
      if (includeInOpenSession) {
        const existingIds = new Set(thanhVien.map((p) => String(p.studentId)));
        const additions = await chotThongTinSinhVien(danhSachSinhVien.filter((s) => !existingIds.has(String(s._id))), req.authUser._id);
        openSessionAddedCount = additions.length;
        if (additions.length || !coDanhSachDaChot(openSession)) {
          await DiemDanhSession.updateOne({ _id: openSession._id, status: "OPEN" }, {
            $set: { rosterVersion: 1, participants: [...thanhVien, ...additions] },
          }, { runValidators: true });
          thongBaoThayDoiDiemDanh(req, openSession);
        }
      }

      res.json({
        message: options.message,
        courseSectionId: hocPhan._id.toString(),
        ...options.responseFields,
        totalStudents: danhSachSinhVien.length,
        addedCount,
        skippedCount: danhSachSinhVien.length - addedCount,
        openSessionAddedCount,
        appliedSessionId: includeInOpenSession ? String(openSession._id) : null,
        attendanceAppliesFrom: includeInOpenSession ? "CURRENT_OPEN_SESSION" : "NEXT_SESSION",
      });
    }
    const importWithClass = (session) => options.withStudentClass
      ? options.withStudentClass(() => performImport(session))
      : performImport(session);
    if (!includeInOpenSession) return importWithClass();
    return giuKhoaDiemDanhSession(openSessionId, async () => {
      const openSession = await DiemDanhSession.findOne({ _id: openSessionId, courseSectionId: hocPhan._id }).lean();
      return importWithClass(openSession);
    });
  });
}

async function themSinhVienRiengLe(req, res) {
  const hocPhan = await timHocPhanCuaToi(req, res);
  if (!hocPhan) return;
  const { studentIds, includeInOpenSession = false, openSessionId } = req.body || {};
  if (!Array.isArray(studentIds) || !studentIds.length || studentIds.length > 50 || !studentIds.every(isValidId)) {
    return res.status(400).json({ message: "Hãy chọn từ 1 đến 50 sinh viên hợp lệ." });
  }
  if (typeof includeInOpenSession !== "boolean" || (includeInOpenSession && !isValidId(openSessionId))) {
    return res.status(400).json({ message: "Lựa chọn thêm vào buổi đang mở hoặc ID buổi không hợp lệ." });
  }
  const ids = [...new Set(studentIds.map((id) => id.toLowerCase()))];
  return ghiDanhSinhVien(req, res, hocPhan, {
    includeInOpenSession, openSessionId,
    getStudents: async () => {
      const danhSachSinhVien = await NguoiDung.find({ _id: { $in: ids }, role: "STUDENT", isActive: true })
        .select("fullName studentCode studentClassId").lean();
      return danhSachSinhVien.length === ids.length ? danhSachSinhVien : null;
    },
    message: "Đã xử lý thêm các sinh viên được chọn.",
  });
}

// Tìm tên không phân biệt dấu tiếng Việt; ký tự nhập vào luôn là văn bản thường.
function mauTimSinhVien(value) {
  const accents = { a: "aàáạảãâầấậẩẫăằắặẳẵ", e: "eèéẹẻẽêềếệểễ", i: "iìíịỉĩ", o: "oòóọỏõôồốộổỗơờớợởỡ", u: "uùúụủũưừứựửữ", y: "yỳýỵỷỹ", d: "dđ" };
  const folded = value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  return folded.split(/\s+/).map((word) => [...word].map((char) => accents[char]
    ? "[" + accents[char] + "]" : char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("")).join("\\s+");
}

async function timKiemSinhVien(req, res) {
  const hocPhan = await timHocPhanCuaToi(req, res);
  if (!hocPhan) return;
  const query = req.query.q;
  if (typeof query !== "string" || query.trim().length < 2 || query.trim().length > 120) {
    return res.status(400).json({ message: "Nhập từ 2 đến 120 ký tự MSSV hoặc họ tên để tìm." });
  }
  const pattern = new RegExp(mauTimSinhVien(query.trim()), "i");
  const found = await NguoiDung.find({ role: "STUDENT", isActive: true, $or: [{ studentCode: pattern }, { fullName: pattern }] })
    .select("fullName studentCode studentClassId").sort({ studentCode: 1, _id: 1 }).limit(21)
    .populate({ path: "studentClassId", select: "code" }).lean();
  const danhSachSinhVien = found.slice(0, 20);
  const enrolled = await GhiDanh.find({ courseSectionId: hocPhan._id, studentId: { $in: danhSachSinhVien.map((s) => s._id) } }).select("studentId").lean();
  const enrolledIds = new Set(enrolled.map((e) => String(e.studentId)));
  res.set("Cache-Control", "no-store");
  res.json({ students: danhSachSinhVien.map((s) => ({
    id: String(s._id), fullName: s.fullName, studentCode: s.studentCode,
    studentClassCode: s.studentClassId?.code || "", alreadyEnrolled: enrolledIds.has(String(s._id)),
  })), hasMore: found.length > 20 });
}

// Xem danh sách sinh viên đang hoạt động trong lớp học phần.
async function laySinhVienHocPhan(req, res) {
  const hocPhan = await timHocPhanCuaToi(req, res);
  if (!hocPhan) return;

  const danhSachGhiDanh = await GhiDanh.find({
    courseSectionId: hocPhan._id,
  })
    .select("studentId createdAt")
    .populate({
      path: "studentId",
      select: "fullName email studentCode studentClassId",
      match: {
        role: "STUDENT",
        isActive: true,
      },
    })
    .lean();

  const classIds = [...new Set(danhSachGhiDanh.map((item) => item.studentId?.studentClassId?.toString()).filter(Boolean))];
  const sourceClasses = await LopSinhVien.find({ _id: { $in: classIds } }).select("code").lean();
  const classCodes = new Map(sourceClasses.map((item) => [String(item._id), item.code]));
  const danhSachSinhVien = danhSachGhiDanh
    .filter((ghiDanh) => ghiDanh.studentId)
    .map((ghiDanh) => ({
      enrollmentId: ghiDanh._id.toString(),
      studentId: ghiDanh.studentId._id.toString(),
      fullName: ghiDanh.studentId.fullName,
      email: ghiDanh.studentId.email,
      studentCode: ghiDanh.studentId.studentCode,
      studentClassId: ghiDanh.studentId.studentClassId?.toString() || null,
      studentClassCode: classCodes.get(ghiDanh.studentId.studentClassId?.toString()) ?? "",
      addedAt: ghiDanh.createdAt,
    }))
    .sort((a, b) => a.studentCode.localeCompare(b.studentCode));

  const open = await DiemDanhSession.findOne({ courseSectionId: hocPhan._id, status: "OPEN" }).lean();
  const openParticipants = open ? await layThanhVienSession(open) : [];

  res.json({
    courseSectionId: hocPhan._id.toString(),
    courseSectionName: hocPhan.name,
    totalStudents: danhSachSinhVien.length,
    students: danhSachSinhVien,
    openSession: open ? { id: String(open._id), title: open.title, studentIds: openParticipants.map((p) => String(p.studentId)) } : null,
  });
}

module.exports = {
  isValidId,
  timHocPhanCuaToi,
  ghiDanhSinhVien,
  themSinhVienTuLop,
  laySinhVienHocPhan,
  themSinhVienRiengLe,
  timKiemSinhVien,
};
