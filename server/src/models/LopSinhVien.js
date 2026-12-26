const mongoose = require("mongoose");

const closureSchema = new mongoose.Schema({
  phase: { type: String, enum: ["CLOSING", "CLOSED", "REOPENING"], required: true },
  startedAt: Date,
  startedBy: mongoose.Schema.Types.ObjectId,
  closedAt: Date,
  reopeningBy: mongoose.Schema.Types.ObjectId,
  keptCount: Number,
  plannedCount: Number,
  stoppedCount: Number,
  targets: {
    type: [new mongoose.Schema({
      studentId: mongoose.Schema.Types.ObjectId,
      authVersion: Number,
    }, { _id: false })],
    default: undefined,
  },
});

const historySchema = new mongoose.Schema({
  startedAt: Date,
  startedBy: mongoose.Schema.Types.ObjectId,
  closedAt: Date,
  reopenedAt: Date,
  reopenedBy: mongoose.Schema.Types.ObjectId,
  keptCount: Number,
  plannedCount: Number,
  stoppedCount: Number,
  restoredCount: Number,
});

const lopSinhVienSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
      maxlength: 30,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
    closure: { type: closureSchema, default: undefined },
    closureHistory: { type: [historySchema], default: undefined },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model(
  "LopSinhVien",
  lopSinhVienSchema,
  "studentClasses"
);
