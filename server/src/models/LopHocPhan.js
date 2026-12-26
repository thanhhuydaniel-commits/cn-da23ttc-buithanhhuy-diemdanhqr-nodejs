const mongoose = require("mongoose");

const lopHocPhanSchema = new mongoose.Schema(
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

    // Tùy chọn để các học phần cũ vẫn dùng được; giữ số 0 đầu của mã môn.
    subjectCode: {
      type: String,
      trim: true,
      default: "",
      validate: (value) => value === "" || /^(?:\d{6}|\d{3}\.\d{2})$/.test(value),
    },

    semester: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },

    lecturerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NguoiDung",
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

    // Chỉ các học phần tạo mới qua API mới có trường này.
    // Không đặt default để giữ tương thích dữ liệu cũ.
    dedupeKey: {
      type: String,
      select: false,
    },

  },
  {
    timestamps: true,
  }
);

// Hỗ trợ tìm các lớp học phần của một giảng viên,
// sắp xếp lớp mới tạo trước.
lopHocPhanSchema.index({
  lecturerId: 1,
  isActive: 1,
  createdAt: -1,
});

// Chặn hai học phần mới đang hoạt động có cùng khóa.
lopHocPhanSchema.index(
  {
    lecturerId: 1,
    dedupeKey: 1,
  },
  {
    unique: true,
    name: "unique_active_course_identity",

    partialFilterExpression: {
      isActive: true,
      dedupeKey: { $type: "string" },
    },
  }
);

module.exports = mongoose.model(
  "LopHocPhan",
  lopHocPhanSchema,
  "courseSections"
);
