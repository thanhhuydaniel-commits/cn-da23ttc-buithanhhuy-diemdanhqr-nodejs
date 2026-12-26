const mongoose = require("mongoose");

const thanhVienSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: "NguoiDung", required: true },
  studentCode: { type: String, default: "" },
  fullName: { type: String, required: true },
  studentClassCode: { type: String, default: "" },
  addedAt: { type: Date, required: true },
  addedBy: { type: mongoose.Schema.Types.ObjectId, ref: "NguoiDung", required: true },
}, { _id: false });

const diemDanhSessionSchema = new mongoose.Schema(
  {
    // Không đặt default để phân biệt buổi cũ chưa từng chốt danh sách.
    rosterVersion: { type: Number, enum: [1] },
    participants: { type: [thanhVienSchema], default: undefined },
    courseSectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LopHocPhan",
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
      ref: "NguoiDung",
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
diemDanhSessionSchema.index(
  { courseSectionId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: "OPEN",
    },
  }
);

// Hỗ trợ xem các phiên của lớp, phiên mới nhất trước.
diemDanhSessionSchema.index({
  courseSectionId: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "DiemDanhSession",
  diemDanhSessionSchema,
  "attendanceSessions"
);
