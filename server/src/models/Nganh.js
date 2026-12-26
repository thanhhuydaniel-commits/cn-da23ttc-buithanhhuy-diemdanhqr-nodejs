const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 30, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  demo: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model("Nganh", schema, "majors");
