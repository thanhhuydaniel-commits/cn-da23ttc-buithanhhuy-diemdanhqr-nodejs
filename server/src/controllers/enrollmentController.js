const CourseSection = require("../models/CourseSection");
const StudentClass = require("../models/StudentClass");
const User = require("../models/User");
const Enrollment = require("../models/Enrollment");

// Kiểm tra ID MongoDB: chuỗi gồm 24 ký tự hệ thập lục phân.
function isValidId(value) {
  return typeof value === "string" && /^[a-fA-F0-9]{24}$/.test(value);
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

// Thêm sinh viên từ một lớp sinh viên vào lớp học phần.
async function importStudentsFromClass(req, res) {
  const section = await findMyCourseSection(req, res);
  if (!section) return;

  const { studentClassId } = req.body || {};

  if (!isValidId(studentClassId)) {
    return res.status(400).json({
      message: "ID lớp sinh viên không hợp lệ.",
    });
  }

  const studentClass = await StudentClass.findOne({
    _id: studentClassId,
    isActive: true,
  }).lean();

  if (!studentClass) {
    return res.status(404).json({
      message: "Không tìm thấy lớp sinh viên đang hoạt động.",
    });
  }

  // Chỉ lấy tài khoản sinh viên đang hoạt động của lớp nguồn.
  const students = await User.find({
    studentClassId: studentClass._id,
    role: "STUDENT",
    isActive: true,
  })
    .select("_id")
    .lean();

  // Chờ tạo index chống trùng trước khi ghi dữ liệu.
  await Enrollment.init();

  let addedCount = 0;

  for (const student of students) {
    const now = new Date();

    try {
      const result = await Enrollment.updateOne(
        {
          courseSectionId: section._id,
          studentId: student._id,
        },
        {
          // Chỉ ghi các trường này khi tạo bản ghi mới.
          $setOnInsert: {
            courseSectionId: section._id,
            studentId: student._id,
            addedBy: req.authUser._id,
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

  res.json({
    message: "Đã xử lý thêm sinh viên từ lớp sinh viên.",
    courseSectionId: section._id.toString(),
    studentClassCode: studentClass.code,
    totalStudents: students.length,
    addedCount,
    skippedCount: students.length - addedCount,
  });
}

// Xem danh sách sinh viên đang hoạt động trong lớp học phần.
async function getCourseSectionStudents(req, res) {
  const section = await findMyCourseSection(req, res);
  if (!section) return;

  const enrollments = await Enrollment.find({
    courseSectionId: section._id,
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

  const students = enrollments
    .filter((enrollment) => enrollment.studentId)
    .map((enrollment) => ({
      enrollmentId: enrollment._id.toString(),
      studentId: enrollment.studentId._id.toString(),
      fullName: enrollment.studentId.fullName,
      email: enrollment.studentId.email,
      studentCode: enrollment.studentId.studentCode,
      studentClassId:
        enrollment.studentId.studentClassId?.toString() || null,
      addedAt: enrollment.createdAt,
    }))
    .sort((a, b) => a.studentCode.localeCompare(b.studentCode));

  res.json({
    courseSectionId: section._id.toString(),
    courseSectionName: section.name,
    totalStudents: students.length,
    students,
  });
}

module.exports = {
  importStudentsFromClass,
  getCourseSectionStudents,
};