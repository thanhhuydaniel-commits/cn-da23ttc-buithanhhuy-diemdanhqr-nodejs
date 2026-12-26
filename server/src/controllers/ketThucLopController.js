const { createHash } = require("node:crypto");
const mongoose = require("mongoose");
const LopSinhVien = require("../models/LopSinhVien");
const NguoiDung = require("../models/NguoiDung");
const DiemDanhSession = require("../models/DiemDanhSession");
const { layThanhVienSession } = require("../services/thanhVienSession");
const { giuKhoaLopSinhVien } = require("../services/khoaDiemDanhSession");

// Giới hạn giữ danh sách ngoại lệ trong kích thước JSON hiện tại của Express.
const MAX_STUDENTS = 3000;
const WRITE_BATCH_SIZE = 250;
const validId = (value) => typeof value === "string" && mongoose.isObjectIdOrHexString(value);

function classRoster(classId) {
  return { studentClassId: classId, role: "STUDENT", isDeleted: { $ne: true } };
}

function fromClosure(lop) {
  return { ...classRoster(lop._id), classClosureId: lop.closure._id };
}

function previewHistory(event) {
  const { startedAt, closedAt, reopenedAt, keptCount, plannedCount, stoppedCount, restoredCount } = event;
  return { startedAt, closedAt, reopenedAt, keptCount, plannedCount, stoppedCount, restoredCount };
}

async function openSessionsFor(studentIds) {
  if (!studentIds.length) return new Map();
  const studentSet = new Set(studentIds.map(String));
  const sessions = await DiemDanhSession.find({
    status: "OPEN",
    $or: [{ "participants.studentId": { $in: studentIds } }, { rosterVersion: { $ne: 1 } }],
  }).select("courseSectionId title rosterVersion participants openedAt createdBy").lean();
  const found = new Map();
  for (const session of sessions) {
    for (const member of await layThanhVienSession(session)) {
      const key = String(member.studentId);
      if (studentSet.has(key)) found.set(key, (found.get(key) ?? 0) + 1);
    }
  }
  return found;
}

async function activeStudents(lop) {
  const roster = classRoster(lop._id);
  const [students, inactiveCount] = await Promise.all([
    NguoiDung.find({ ...roster, isActive: true }).select("fullName studentCode authVersion")
      .sort({ studentCode: 1, _id: 1 }).limit(MAX_STUDENTS + 1).lean(),
    NguoiDung.countDocuments({ ...roster, isActive: false }),
  ]);
  if (students.length > MAX_STUDENTS) return { tooMany: true };
  const inOpen = await openSessionsFor(students.map((student) => student._id));
  const revision = createHash("sha256").update(JSON.stringify([
    String(lop._id), lop.updatedAt,
    students.map((student) => [String(student._id), student.authVersion ?? 0, inOpen.get(String(student._id)) ?? 0]),
  ])).digest("hex");
  return { students, inactiveCount, inOpen, revision };
}

function classEndpoint(handler, writes = false) {
  return async (req, res) => {
    const classId = req.params.classId;
    if (!validId(classId)) return res.status(400).json({ message: "ID lớp sinh viên không hợp lệ." });
    const task = async () => {
      const lop = await LopSinhVien.findById(classId).lean();
      if (!lop) return res.status(404).json({ message: "Không tìm thấy lớp sinh viên." });
      return handler(req, res, lop);
    };
    return writes ? giuKhoaLopSinhVien(classId, task) : task();
  };
}

const xemVongDoiLop = classEndpoint(async (req, res, lop) => {
  const { closure } = lop;
  const phase = closure?.phase ?? (lop.isActive ? "ACTIVE" : "CLOSED");
  const result = {
    code: lop.code,
    name: lop.name,
    phase,
    operationId: closure ? String(closure._id) : null,
    latest: closure ? previewHistory(closure) : null,
    history: (lop.closureHistory || []).slice(-10).reverse().map(previewHistory),
  };
  if (phase === "ACTIVE") {
    const plan = await activeStudents(lop);
    if (plan.tooMany) return res.status(409).json({ message: "Lớp có hơn 3.000 tài khoản đang hoạt động." });
    result.revision = plan.revision;
    result.inactiveCount = plan.inactiveCount;
    result.students = plan.students.map((student) => ({
      id: String(student._id), fullName: student.fullName, studentCode: student.studentCode,
      openSessionCount: plan.inOpen.get(String(student._id)) ?? 0,
    }));
  } else if (phase === "CLOSED") {
    result.canRestoreCount = closure ? await NguoiDung.countDocuments({ ...fromClosure(lop), isActive: false }) : 0;
  }
  res.json(result);
});

async function finishClosing(lop) {
  const closure = lop.closure;
  const roster = classRoster(lop._id);
  for (let i = 0; i < closure.targets.length; i += WRITE_BATCH_SIZE) {
    const batch = closure.targets.slice(i, i + WRITE_BATCH_SIZE);
    // Mỗi tài khoản đã xử lý sẽ có phiên bản mới. Chạy lại chỉ đụng các mục chưa xử lý.
    await NguoiDung.bulkWrite(batch.map(({ studentId, authVersion }) => ({
      updateOne: {
        filter: {
          ...roster, _id: studentId, isActive: true,
          authVersion: authVersion === 0 ? { $in: [null, 0] } : authVersion,
        },
        update: { $set: { isActive: false, classClosureId: closure._id, authVersion: authVersion + 1 } },
      },
    })), { ordered: false });
  }
  const stoppedCount = await NguoiDung.countDocuments({ ...fromClosure(lop), isActive: false });
  await LopSinhVien.updateOne({ _id: lop._id, "closure._id": closure._id, "closure.phase": "CLOSING" }, {
    $set: { "closure.phase": "CLOSED", "closure.stoppedCount": stoppedCount, "closure.closedAt": new Date() },
    $unset: { "closure.targets": "" },
  });
  return {
    message: `Đã kết thúc lớp ${lop.code}. Đã ngừng ${stoppedCount} tài khoản, giữ hoạt động ${closure.keptCount} theo lựa chọn. Mục thay đổi trong lúc xử lý: ${closure.plannedCount - stoppedCount}.`,
    stoppedCount,
  };
}

const ketThucLop = classEndpoint(async (req, res, lop) => {
  if (!lop.isActive || lop.closure) return res.status(409).json({ message: "Trạng thái lớp đã thay đổi. Hãy tải lại." });
  const { revision, keepIds, confirmationText } = req.body || {};
  if (confirmationText !== lop.code || !Array.isArray(keepIds) || keepIds.length > MAX_STUDENTS || !keepIds.every(validId)) {
    return res.status(400).json({ message: "Kiểm tra danh sách ngoại lệ và nhập đúng mã lớp để xác nhận." });
  }
  const plan = await activeStudents(lop);
  if (plan.tooMany || plan.revision !== revision) {
    return res.status(409).json({ message: "Danh sách hoặc buổi đang mở vừa thay đổi. Hãy xem trước lại." });
  }
  const kept = new Set(keepIds.map((id) => id.toLowerCase()));
  const knownIds = new Set(plan.students.map((student) => String(student._id)));
  if ([...kept].some((id) => !knownIds.has(id))) {
    return res.status(400).json({ message: "Danh sách ngoại lệ có tài khoản ngoài lớp." });
  }
  const targets = plan.students.filter((student) => !kept.has(String(student._id)))
    .map((student) => ({ studentId: student._id, authVersion: student.authVersion ?? 0 }));
  const closure = {
    _id: new mongoose.Types.ObjectId(), phase: "CLOSING", startedAt: new Date(), startedBy: req.authUser._id,
    keptCount: kept.size, plannedCount: targets.length, targets,
  };
  // Lưu tác vụ trước, sau đó mới đụng tới tài khoản. Có thể tiếp tục nếu bị gián đoạn.
  const started = await LopSinhVien.updateOne({ _id: lop._id, isActive: true, closure: null }, {
    $set: { isActive: false, closure },
  });
  if (!started.modifiedCount) return res.status(409).json({ message: "Trạng thái lớp đã thay đổi. Hãy tải lại." });
  return res.json(await finishClosing({ ...lop, closure }));
}, true);

async function finishReopening(lop) {
  const closure = lop.closure;
  const roster = fromClosure(lop);
  // Giữ mã đợt trên tài khoản đã mở cho đến khi tính kết quả. Thao tác riêng sẽ xóa mã này.
  await NguoiDung.updateMany({ ...roster, isActive: false }, { $set: { isActive: true }, $inc: { authVersion: 1 } });
  const restoredCount = await NguoiDung.countDocuments({ ...roster, isActive: true });
  const history = {
    _id: closure._id, startedAt: closure.startedAt, startedBy: closure.startedBy, closedAt: closure.closedAt,
    reopenedAt: new Date(), reopenedBy: closure.reopeningBy, keptCount: closure.keptCount,
    plannedCount: closure.plannedCount, stoppedCount: closure.stoppedCount, restoredCount,
  };
  await LopSinhVien.updateOne({ _id: lop._id, "closure._id": closure._id, "closure.phase": "REOPENING" }, {
    $set: { isActive: true },
    $unset: { closure: "" },
    $push: { closureHistory: { $each: [history], $slice: -10 } },
  });
  return { message: `Đã mở lại lớp ${lop.code} và khôi phục ${restoredCount} tài khoản thuộc đợt kết thúc lớp.`, restoredCount };
}

const moLaiLop = classEndpoint(async (req, res, lop) => {
  const closure = lop.closure;
  if (req.body?.confirmationText !== lop.code) return res.status(400).json({ message: "Nhập đúng mã lớp để xác nhận." });
  if (lop.isActive || (closure && closure.phase !== "CLOSED") ||
      req.body?.operationId !== (closure ? String(closure._id) : null)) {
    return res.status(409).json({ message: "Trạng thái lớp đã thay đổi. Hãy tải lại." });
  }
  if (!closure) {
    const changed = await LopSinhVien.updateOne({ _id: lop._id, isActive: false, closure: null }, { $set: { isActive: true } });
    if (!changed.modifiedCount) return res.status(409).json({ message: "Trạng thái lớp đã thay đổi. Hãy tải lại." });
    return res.json({ message: `Đã mở lại lớp ${lop.code}.`, restoredCount: 0 });
  }
  const started = await LopSinhVien.updateOne({ _id: lop._id, "closure._id": closure._id, "closure.phase": "CLOSED" }, {
    $set: { "closure.phase": "REOPENING", "closure.reopeningBy": req.authUser._id },
  });
  if (!started.modifiedCount) return res.status(409).json({ message: "Trạng thái lớp đã thay đổi. Hãy tải lại." });
  return res.json(await finishReopening({ ...lop, closure: { ...closure, reopeningBy: req.authUser._id } }));
}, true);

const tiepTucXuLyLop = classEndpoint(async (req, res, lop) => {
  if (req.body?.confirmationText !== lop.code) return res.status(400).json({ message: "Nhập đúng mã lớp để xác nhận." });
  const closure = lop.closure;
  if (!closure || String(closure._id) !== req.body?.operationId || closure.phase !== req.body?.phase) {
    return res.status(409).json({ message: "Trạng thái lớp đã thay đổi. Hãy tải lại." });
  }
  if (closure.phase === "CLOSING") return res.json(await finishClosing(lop));
  if (closure.phase === "REOPENING") return res.json(await finishReopening(lop));
  return res.status(409).json({ message: "Lớp không có tác vụ đang chờ." });
}, true);

module.exports = { xemVongDoiLop, ketThucLop, moLaiLop, tiepTucXuLyLop };
