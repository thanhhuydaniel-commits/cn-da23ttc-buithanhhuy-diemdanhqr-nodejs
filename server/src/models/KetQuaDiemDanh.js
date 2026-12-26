const mongoose = require("mongoose");

const ketQuaDiemDanhSchema = new mongoose.Schema(
  {
    attendanceSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DiemDanhSession",
      required: true,
    },

    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NguoiDung",
      required: true,
    },

    attendedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },

    method: {
      type: String,
      enum: ["QR", "MANUAL"],
      required: true,
    },

    // QR: sinh viên tự điểm danh.
    // MANUAL: giảng viên ghi nhận thủ công.
    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NguoiDung",
      required: true,
    },

    note: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

// Mỗi sinh viên chỉ có một kết quả trong cùng phiên.
ketQuaDiemDanhSchema.index(
  { attendanceSessionId: 1, studentId: 1 },
  { unique: true, name: "unique_session_student" }
);

// Hỗ trợ tra cứu lịch sử điểm danh của sinh viên.
ketQuaDiemDanhSchema.index({
  studentId: 1,
  attendedAt: -1,
});

module.exports = mongoose.model(
  "KetQuaDiemDanh",
  ketQuaDiemDanhSchema,
  "attendanceRecords"
);