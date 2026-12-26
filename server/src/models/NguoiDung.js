const mongoose = require("mongoose");

const classTransferSchema = new mongoose.Schema({
  fromClassId: { type: mongoose.Schema.Types.ObjectId, ref: "LopSinhVien", required: true },
  fromClassCode: { type: String, required: true },
  toClassId: { type: mongoose.Schema.Types.ObjectId, ref: "LopSinhVien", required: true },
  toClassCode: { type: String, required: true },
  transferredAt: { type: Date, required: true },
  transferredBy: { type: mongoose.Schema.Types.ObjectId, ref: "NguoiDung", required: true },
}, { _id: false });

const nguoiDungSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },

    studentCode: {
      type: String,
      trim: true,
      match: /^\d+$/,
      required: function () {
        return this.role === "STUDENT";
      },
    },

    passwordHash: {
      type: String,
      required: true,
      select: false,
    },

    // Chỉ bật khi cấp tài khoản mới hoặc đặt lại mật khẩu theo luồng quản trị.
    usesInitialPassword: {
      type: Boolean,
      default: false,
    },

    authVersion: {
      type: Number,
      default: 0,
      min: 0,
    },

    activeSessionId: { type: String, select: false },

    role: {
      type: String,
      required: true,
      enum: ["ADMIN", "LECTURER", "STUDENT"],
    },

    isActive: {
      type: Boolean,
      default: true,
    },
    // Xóa khỏi danh sách sử dụng nhưng giữ ID và lịch sử điểm danh.
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
    classClosureId: mongoose.Schema.Types.ObjectId,

    studentClassId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LopSinhVien",
    },
    studentClassHistory: { type: [classTransferSchema], default: undefined },
  },
  {
    timestamps: true,
  }
);

nguoiDungSchema.index({ studentClassId: 1, role: 1, isActive: 1 });

nguoiDungSchema.index(
  { studentCode: 1 },
  {
    unique: true,
    partialFilterExpression: {
      role: "STUDENT",
      studentCode: { $type: "string" },
    },
  }
);

module.exports = mongoose.model("NguoiDung", nguoiDungSchema, "users");
