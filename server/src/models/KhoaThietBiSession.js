const mongoose = require("mongoose");

const khoaThietBiSessionSchema = new mongoose.Schema(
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

    deviceCookieHash: {
      type: String,
      trim: true,
    },

    deviceFingerprintHash: {
      type: String,
      trim: true,
    },

    createdAt: {
      type: Date,
      default: Date.now,
      expires: 30 * 24 * 60 * 60,
    },
  },
  {
    timestamps: false,
  }
);

khoaThietBiSessionSchema.index(
  { attendanceSessionId: 1, deviceCookieHash: 1 },
  {
    unique: true,
    name: "unique_session_device_cookie",
    partialFilterExpression: {
      deviceCookieHash: { $type: "string" },
    },
  }
);

khoaThietBiSessionSchema.index(
  { attendanceSessionId: 1, deviceFingerprintHash: 1 },
  {
    unique: true,
    name: "unique_session_device_fingerprint",
    partialFilterExpression: {
      deviceFingerprintHash: { $type: "string" },
    },
  }
);

khoaThietBiSessionSchema.index({
  attendanceSessionId: 1,
  studentId: 1,
});

module.exports = mongoose.model(
  "KhoaThietBiSession",
  khoaThietBiSessionSchema,
  "sessionDeviceLocks"
);
