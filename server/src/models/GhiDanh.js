const mongoose = require("mongoose");

const ghiDanhSchema = new mongoose.Schema(
  {
    // Chỉ ghi cho lượt thêm mới từ chặng lịch sử; không suy đoán dữ liệu cũ.
    attendanceStartsAt: { type: Date },
    courseSectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LopHocPhan",
      required: true,
    },

    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NguoiDung",
      required: true,
      index: true,
    },

    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NguoiDung",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Một sinh viên chỉ có một bản ghi trong cùng lớp học phần.
ghiDanhSchema.index(
  { courseSectionId: 1, studentId: 1 },
  { unique: true }
);

module.exports = mongoose.model(
  "GhiDanh",
  ghiDanhSchema,
  "enrollments"
);
