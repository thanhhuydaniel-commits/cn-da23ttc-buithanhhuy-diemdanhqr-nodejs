const mongoose = require("mongoose");
const LopSinhVien = require("../models/LopSinhVien");
const NguoiDung = require("../models/NguoiDung");

async function layDanhSachLopSinhVien(req, res) {
  const classes = await LopSinhVien.find({ isActive: true })
    .select("_id code name")
    .sort({ code: 1 })
    .lean();

  res.json({
    classes: classes.map((lopSinhVien) => ({
      id: lopSinhVien._id.toString(),
      code: lopSinhVien.code,
      name: lopSinhVien.name,
    })),
  });
}

async function laySinhVienTrongLop(req, res) {
  const { classId } = req.params;

  if (!mongoose.isObjectIdOrHexString(classId)) {
    return res.status(400).json({
      message: "ID lớp không hợp lệ.",
    });
  }

  const lopSinhVien = await LopSinhVien.findOne({
    _id: classId,
    isActive: true,
  })
    .select("_id code name")
    .lean();

  if (!lopSinhVien) {
    return res.status(404).json({
      message: "Không tìm thấy lớp đang hoạt động.",
    });
  }

  const danhSachSinhVien = await NguoiDung.find({
    studentClassId: lopSinhVien._id,
    role: "STUDENT",
    isActive: true,
  })
    .select("_id fullName email studentCode")
    .sort({ studentCode: 1 })
    .lean();

  res.json({
    studentClass: {
      id: lopSinhVien._id.toString(),
      code: lopSinhVien.code,
      name: lopSinhVien.name,
    },
    total: danhSachSinhVien.length,
    students: danhSachSinhVien.map((sinhVien) => ({
      id: sinhVien._id.toString(),
      fullName: sinhVien.fullName,
      email: sinhVien.email,
      studentCode: sinhVien.studentCode,
    })),
  });
}

module.exports = { layDanhSachLopSinhVien, laySinhVienTrongLop };