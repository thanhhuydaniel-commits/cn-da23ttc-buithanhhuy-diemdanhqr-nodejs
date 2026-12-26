const { createHash } = require("node:crypto");
const mongoose = require("mongoose");
const LopSinhVien = require("../models/LopSinhVien");
const NguoiDung = require("../models/NguoiDung");
const { giuKhoaHaiLopSinhVien } = require("../services/khoaDiemDanhSession");

// 3.000 ID vẫn nằm trong giới hạn JSON hiện tại của Express.
const MAX_STUDENTS = 3000;
const validId = (id) => typeof id === "string" && mongoose.isObjectIdOrHexString(id);

const classInfo = (lop) => ({ id: String(lop._id), code: lop.code, name: lop.name });
const baseFilter = (studentClassId) => ({ studentClassId, role: "STUDENT", isDeleted: { $ne: true } });
const pendingClosure = (lop) => ["CLOSING", "REOPENING"].includes(lop.closure?.phase);
const availableAccounts = { $or: [{ isActive: true }, { classClosureId: null }] };
const stopped = (student) => !student.isActive && Boolean(student.classClosureId);
const publicStudent = (student) => ({
  id: String(student._id), fullName: student.fullName, studentCode: student.studentCode,
  isActive: student.isActive, stoppedByClassClosure: stopped(student),
});
const rosterLimitMessage = "Màn hình hiện hỗ trợ lớp có tối đa 3.000 tài khoản chưa xóa.";

function readSourceRoster(classId) {
  return NguoiDung.find(baseFilter(classId)).select("fullName studentCode isActive classClosureId updatedAt")
    .sort({ studentCode: 1, _id: 1 }).limit(MAX_STUDENTS + 1).lean();
}

async function laySinhVienChuyenLop(req, res) {
  const { classId } = req.params;
  if (!validId(classId)) return res.status(400).json({ message: "ID lớp nguồn không hợp lệ." });
  const source = await LopSinhVien.findById(classId).select("code name closure.phase").lean();
  if (!source) return res.status(404).json({ message: "Không tìm thấy lớp nguồn." });
  if (pendingClosure(source)) return res.status(409).json({ message: "Lớp đang xử lý kết thúc hoặc mở lại. Hãy thử sau." });

  const roster = await readSourceRoster(source._id);
  if (roster.length > MAX_STUDENTS) {
    return res.status(409).json({ message: rosterLimitMessage });
  }
  res.json({ source: classInfo(source), students: roster.map(publicStudent) });
}

async function transferPlan(sourceId, targetId, studentIds) {
  const [source, target] = await Promise.all([
    LopSinhVien.findById(sourceId).select("code name isActive closure.phase updatedAt").lean(),
    LopSinhVien.findById(targetId).select("code name isActive closure.phase updatedAt").lean(),
  ]);
  if (!source || !target) return { status: 404, message: "Không tìm thấy lớp nguồn hoặc lớp đích." };
  if (!target.isActive || pendingClosure(target) || pendingClosure(source)) {
    return { status: 409, message: "Lớp đích phải đang hoạt động và cả hai lớp đã hoàn tất xử lý trạng thái." };
  }
  const roster = await readSourceRoster(source._id);
  if (roster.length > MAX_STUDENTS) return { status: 409, message: rosterLimitMessage };

  const selectedIds = new Set(studentIds);
  const isSelected = (student) => selectedIds.has(String(student._id));
  const students = roster.filter((student) => isSelected(student) && !stopped(student));
  if (students.length !== studentIds.length) {
    return { status: 409, message: "Có sinh viên đã đổi lớp, bị xóa hoặc ngừng do kết thúc lớp. Hãy tải lại danh sách." };
  }
  const remaining = roster.filter((student) => !isSelected(student));
  // Bản xem trước hiển thị cả hai nhóm, nên phải xác nhận lại nếu một nhóm thay đổi.
  const revision = createHash("sha256").update(JSON.stringify([
    classInfo(source), source.updatedAt, classInfo(target), target.updatedAt,
    roster.map((student) => [publicStudent(student), student.updatedAt, isSelected(student)]),
  ])).digest("hex");
  return { source, target, students, remaining, revision };
}

function transferEndpoint(confirm) {
  return async (req, res) => {
    const rawSource = req.params.classId;
    const { targetClassId: rawTarget, studentIds, revision } = req.body || {};
    if (!validId(rawSource) || !validId(rawTarget) || rawSource.toLowerCase() === rawTarget.toLowerCase()) {
      return res.status(400).json({ message: "Hãy chọn lớp đích khác lớp nguồn." });
    }
    if (!Array.isArray(studentIds) || !studentIds.length || studentIds.length > MAX_STUDENTS || !studentIds.every(validId)) {
      return res.status(400).json({ message: "Hãy chọn từ 1 đến 3.000 sinh viên hợp lệ." });
    }
    const ids = [...new Set(studentIds.map((id) => id.toLowerCase()))];
    const execute = async () => {
      const plan = await transferPlan(rawSource, rawTarget, ids);
      if (plan.status) return res.status(plan.status).json({ message: plan.message });
      const { source, target, students, remaining } = plan;
      if (!confirm) return res.json({
        source: classInfo(source), target: classInfo(target), revision: plan.revision,
        students: students.map(publicStudent), remainingCount: remaining.length,
        remainingStudents: remaining.map(publicStudent),
      });
      if (revision !== plan.revision) {
        return res.status(409).json({ message: "Danh sách đã thay đổi. Hãy bấm Xem trước lại." });
      }
      const transfer = {
        fromClassId: source._id, fromClassCode: source.code,
        toClassId: target._id, toClassCode: target.code,
        transferredAt: new Date(), transferredBy: req.authUser._id,
      };
      // Đổi lớp và ghi lịch sử trong cùng một lần cập nhật mỗi sinh viên.
      // Bộ lọc lớp nguồn tránh ghi lặp nếu gửi lại sau khi một phần đã được xử lý.
      const result = await NguoiDung.updateMany(
        { ...baseFilter(source._id), ...availableAccounts, _id: { $in: ids } },
        { $set: { studentClassId: target._id }, $push: { studentClassHistory: transfer } },
        { runValidators: true }
      );
      const movedCount = result.modifiedCount;
      const skippedCount = ids.length - movedCount;
      const remainingCount = await NguoiDung.countDocuments(baseFilter(source._id));
      res.json({ movedCount, skippedCount, remainingCount,
        message: `Đã chuyển ${movedCount} sinh viên từ ${source.code} sang ${target.code}.` +
          (skippedCount ? ` ${skippedCount} tài khoản vừa thay đổi. Hãy tải lại để kiểm tra.` : ""),
      });
    };
    return confirm ? giuKhoaHaiLopSinhVien(rawSource, rawTarget, execute) : execute();
  };
}

module.exports = {
  laySinhVienChuyenLop,
  xemTruocChuyenLop: transferEndpoint(false),
  xacNhanChuyenLop: transferEndpoint(true),
};
