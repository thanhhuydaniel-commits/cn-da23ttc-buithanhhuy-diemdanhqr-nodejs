const mongoose = require("mongoose");

const attendanceSessionSchema = new mongoose.Schema(
  {
    courseSectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CourseSection",
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: ["OPEN", "CLOSED"],
      default: "OPEN",
      required: true,
    },

    openedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },

    closedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Mỗi lớp học phần chỉ được có một phiên đang mở.
// Phiên đã đóng không nằm trong ràng buộc này.
attendanceSessionSchema.index(
  { courseSectionId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: "OPEN",
    },
  }
);

// Hỗ trợ xem các phiên của lớp, phiên mới nhất trước.
attendanceSessionSchema.index({
  courseSectionId: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "AttendanceSession",
  attendanceSessionSchema,
  "attendanceSessions"
);