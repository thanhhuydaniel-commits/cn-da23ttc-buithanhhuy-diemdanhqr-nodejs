const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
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

    authVersion: {
      type: Number,
      default: 0,
      min: 0,
    },

    role: {
      type: String,
      required: true,
      enum: ["LECTURER", "STUDENT"],
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    studentClassId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudentClass",
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index(
  { studentCode: 1 },
  {
    unique: true,
    partialFilterExpression: {
      role: "STUDENT",
      studentCode: { $type: "string" },
    },
  }
);

module.exports = mongoose.model("User", userSchema, "users");