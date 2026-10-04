const mongoose = require("mongoose");

const enrollmentSchema = new mongoose.Schema(
  {
    courseSectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseSection",
      required: true,
    },

    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Một sinh viên chỉ có một bản ghi trong cùng lớp học phần.
enrollmentSchema.index(
  { courseSectionId: 1, studentId: 1 },
  { unique: true }
);

module.exports = mongoose.model(
  "Enrollment",
  enrollmentSchema,
  "enrollments"
);