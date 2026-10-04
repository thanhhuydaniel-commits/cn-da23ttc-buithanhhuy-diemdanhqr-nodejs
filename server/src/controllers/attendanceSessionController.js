const CourseSection = require("../models/CourseSection");
const AttendanceSession = require("../models/AttendanceSession");

function isValidId(value) {
  return typeof value === "string" && /^[a-fA-F0-9]{24}$/.test(value);
}

// Chọn các thông tin phiên trả về cho người dùng.
function toSessionResponse(session) {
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

// Tìm lớp học phần thuộc giảng viên đang đăng nhập.
async function findMyCourseSection(req, res) {
  const { courseSectionId } = req.params;

  if (!isValidId(courseSectionId)) {
    res.status(400).json({
      message: "ID lớp học phần không hợp lệ.",
    });
    return null;
  }

  const section = await CourseSection.findOne({
    _id: courseSectionId,
    lecturerId: req.authUser._id,
    isActive: true,
  }).lean();

  if (!section) {
    res.status(404).json({
      message: "Không tìm thấy lớp học phần đang hoạt động của bạn.",
    });
    return null;
  }

  return section;
}

// Mở phiên điểm danh mới.
async function openAttendanceSession(req, res) {
  const section = await findMyCourseSection(req, res);
  if (!section) return;

  const { title } = req.body || {};

  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 150
  ) {
    return res.status(400).json({
      message: "Tên phiên phải có từ 1 đến 150 ký tự.",
    });
  }

  // Chờ tạo index giới hạn một phiên OPEN cho mỗi lớp.
  await AttendanceSession.init();

  let session;

  try {
    session = await AttendanceSession.create({
      courseSectionId: section._id,
      title: title.trim(),
      createdBy: req.authUser._id,
      status: "OPEN",
      openedAt: new Date(),
      closedAt: null,
    });
  } catch (error) {
    // Index chặn việc mở thêm khi lớp còn phiên OPEN.
    if (error.code === 11000) {
      return res.status(409).json({
        message:
          "Lớp học phần đã có phiên đang mở. Hãy đóng phiên đó trước.",
      });
    }

    throw error;
  }

  res.status(201).json({
    message: "Mở phiên điểm danh thành công.",
    attendanceSession: toSessionResponse(session),
  });
}

// Xem các phiên của lớp học phần, phiên mới nhất trước.
async function getAttendanceSessions(req, res) {
  const section = await findMyCourseSection(req, res);
  if (!section) return;

  const sessions = await AttendanceSession.find({
    courseSectionId: section._id,
  })
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  res.json({
    courseSectionId: section._id.toString(),
    attendanceSessions: sessions.map(toSessionResponse),
  });
}

// Đóng phiên điểm danh đang mở.
async function closeAttendanceSession(req, res) {
  const section = await findMyCourseSection(req, res);
  if (!section) return;

  const { sessionId } = req.params;

  if (!isValidId(sessionId)) {
    return res.status(400).json({
      message: "ID phiên điểm danh không hợp lệ.",
    });
  }

  // Chỉ đóng phiên OPEN thuộc đúng lớp học phần.
  const session = await AttendanceSession.findOneAndUpdate(
    {
      _id: sessionId,
      courseSectionId: section._id,
      status: "OPEN",
    },
    {
      $set: {
        status: "CLOSED",
        closedAt: new Date(),
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    }
  ).lean();

  if (!session) {
    const existing = await AttendanceSession.findOne({
      _id: sessionId,
      courseSectionId: section._id,
    }).lean();

    if (!existing) {
      return res.status(404).json({
        message: "Không tìm thấy phiên điểm danh trong lớp học phần này.",
      });
    }

    return res.status(409).json({
      message: "Phiên điểm danh đã đóng.",
    });
  }

  res.json({
    message: "Đóng phiên điểm danh thành công.",
    attendanceSession: toSessionResponse(session),
  });
}

module.exports = {
  openAttendanceSession,
  getAttendanceSessions,
  closeAttendanceSession,
};