const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, trim: true, match: /^(?:\d{6}|\d{3}\.\d{2})$/ },
  name: { type: String, required: true, trim: true, maxlength: 150 },
  // Tham chiếu mã ngành ổn định; controller kiểm tra mã tồn tại trước khi lưu.
  majorIds: { type: [String], required: true, validate: (items) => items.length > 0 },
  credits: { type: Number, min: 0, max: 100, default: null },
  periods: { type: [{ year: { type: Number, min: 1, max: 4 }, term: { type: Number, min: 1, max: 3 } }], default: [] },
  demo: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  revision: { type: Number, default: 1, min: 1 },
}, { timestamps: true });

module.exports = mongoose.model("MonHoc", schema, "subjects");
