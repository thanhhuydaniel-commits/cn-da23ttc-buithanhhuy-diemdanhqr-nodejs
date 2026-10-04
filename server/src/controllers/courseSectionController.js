const CourseSection = require("../models/CourseSection");

function toCourseSectionResponse(section) {
  return {
    id: section._id.toString(),
    name: section.name,
    subjectName: section.subjectName,
    semester: section.semester,
    lecturerId: section.lecturerId.toString(),
    scheduleNote: section.scheduleNote,
    isActive: section.isActive,
    createdAt: section.createdAt,
    updatedAt: section.updatedAt,
  };
}

async function createCourseSection(req, res) {
  const {
    name,
    subjectName,
    semester,
    scheduleNote = "",
  } = req.body || {};

  if (
    typeof name !== "string" ||
    typeof subjectName !== "string" ||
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
    semester: semester.trim(),
    scheduleNote: scheduleNote.trim(),
    lecturerId: req.authUser._id,
  };

  if (
    !sectionData.name ||
    sectionData.name.length > 150 ||
    !sectionData.subjectName ||
    sectionData.subjectName.length > 150 ||
    !sectionData.semester ||
    sectionData.semester.length > 80 ||
    sectionData.scheduleNote.length > 200
  ) {
    return res.status(400).json({
      message:
        "Thông tin lớp học phần bị bỏ trống hoặc vượt độ dài cho phép.",
    });
  }

  const section = await CourseSection.create(sectionData);

  res.status(201).json({
    message: "Tạo lớp học phần thành công.",
    courseSection: toCourseSectionResponse(section),
  });
}

async function getMyCourseSections(req, res) {
  const sections = await CourseSection.find({
    lecturerId: req.authUser._id,
    isActive: true,
  })
    .select(
      "_id name subjectName semester lecturerId scheduleNote isActive createdAt updatedAt"
    )
    .sort({ createdAt: -1 })
    .lean();

  res.json({
    courseSections: sections.map(toCourseSectionResponse),
  });
}

module.exports = { createCourseSection, getMyCourseSections };