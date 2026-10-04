const mongoose = require("mongoose");
const StudentClass = require("../models/StudentClass");
const User = require("../models/User");

async function getStudentClasses(req, res) {
  const classes = await StudentClass.find({ isActive: true })
    .select("_id code name")
    .sort({ code: 1 })
    .lean();

  res.json({
    classes: classes.map((studentClass) => ({
      id: studentClass._id.toString(),
      code: studentClass.code,
      name: studentClass.name,
    })),
  });
}

async function getClassStudents(req, res) {
  const { classId } = req.params;

  if (!mongoose.isObjectIdOrHexString(classId)) {
    return res.status(400).json({
      message: "ID lớp không hợp lệ.",
    });
  }

  const studentClass = await StudentClass.findOne({
    _id: classId,
    isActive: true,
  })
    .select("_id code name")
    .lean();

  if (!studentClass) {
    return res.status(404).json({
      message: "Không tìm thấy lớp đang hoạt động.",
    });
  }

  const students = await User.find({
    studentClassId: studentClass._id,
    role: "STUDENT",
    isActive: true,
  })
    .select("_id fullName email studentCode")
    .sort({ studentCode: 1 })
    .lean();

  res.json({
    studentClass: {
      id: studentClass._id.toString(),
      code: studentClass.code,
      name: studentClass.name,
    },
    total: students.length,
    students: students.map((student) => ({
      id: student._id.toString(),
      fullName: student.fullName,
      email: student.email,
      studentCode: student.studentCode,
    })),
  });
}

module.exports = { getStudentClasses, getClassStudents };