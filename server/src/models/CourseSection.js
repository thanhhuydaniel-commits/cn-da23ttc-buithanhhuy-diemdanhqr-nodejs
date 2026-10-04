const mongoose = require("mongoose");

const courseSectionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    subjectName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    semester: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },

    lecturerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    scheduleNote: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Hỗ trợ tìm các lớp học phần của một giảng viên,
// sắp xếp lớp mới tạo trước.
courseSectionSchema.index({
  lecturerId: 1,
  isActive: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "CourseSection",
  courseSectionSchema,
  "courseSections"
);