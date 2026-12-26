const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const connectDB = require("../config/db");
const NguoiDung = require("../models/NguoiDung");
const LopSinhVien = require("../models/LopSinhVien");

async function seedUsers() {
  const lecturerPassword = process.env.DEMO_LECTURER_PASSWORD;

  if (
    !lecturerPassword ||
    lecturerPassword.length < 12 ||
    bcrypt.truncates(lecturerPassword)
  ) {
    console.error(
      "Kiểm tra DEMO_LECTURER_PASSWORD: tối thiểu 12 ký tự, tối đa 72 byte."
    );
    process.exitCode = 1;
    return;
  }

  const danhSachSinhVien = [
    { fullName: "Bùi Thanh Huy", studentCode: "110123104" },
    { fullName: "Lê Tuấn Huy", studentCode: "110123105" },
    { fullName: "Nguyễn Đăng Khôi", studentCode: "110123117" },
    { fullName: "Phạm Minh Nhựt", studentCode: "110123252" },
    { fullName: "Nguyễn Phước Lộc", studentCode: "110123126" },
    { fullName: "Hà Thanh Trường Lam", studentCode: "110123119" },
  ];

  try {
    await connectDB();
    await NguoiDung.init();
    await LopSinhVien.init();

    let lopSinhVien = await LopSinhVien.findOne({
      code: "DA23TTC",
    });

    if (!lopSinhVien) {
      lopSinhVien = await LopSinhVien.create({
        code: "DA23TTC",
        name: "DA23TTC",
      });

      console.log("Đã tạo lớp DA23TTC");
    } else {
      console.log("Lớp DA23TTC đã tồn tại");
    }

    const accounts = [
      {
        fullName: "Nguyễn Khắc Quốc",
        email: "gv.demo@tvu.edu.vn",
        role: "LECTURER",
        password: lecturerPassword,
      },
      ...danhSachSinhVien.map((sinhVien) => ({
        ...sinhVien,
        email: `${sinhVien.studentCode}@st.tvu.edu.vn`,
        role: "STUDENT",
        password: sinhVien.studentCode,
        studentClassId: lopSinhVien._id,
      })),
    ];

    for (const account of accounts) {
      const existingUser = await NguoiDung.findOne({
        email: account.email,
      });

      if (existingUser) {
        if (
          existingUser.role !== account.role ||
          (existingUser.studentCode || null) !==
            (account.studentCode || null)
        ) {
          console.error(
            "Thông tin tài khoản bị xung đột:",
            account.email
          );

          throw new Error("DEMO_ACCOUNT_CONFLICT");
        }

        const profileUpdates = {
          fullName: account.fullName,
        };

        if (account.role === "STUDENT") {
          profileUpdates.studentClassId = lopSinhVien._id;
        }

        // Chỉ cập nhật tên và lớp; không đặt lại mật khẩu.
        await NguoiDung.updateOne(
          { _id: existingUser._id },
          { $set: profileUpdates },
          { runValidators: true }
        );

        console.log(
          "Đã cập nhật thông tin, giữ mật khẩu:",
          account.email
        );

        continue;
      }

      const { password, ...userData } = account;
      const passwordHash = await bcrypt.hash(password, 12);

      await NguoiDung.create({
        ...userData,
        passwordHash,
        usesInitialPassword: true,
      });

      console.log("Đã tạo tài khoản:", account.email);
    }

    console.log(
      "Hoàn tất: lớp DA23TTC, 6 sinh viên và 1 giảng viên demo."
    );
  } finally {
    await mongoose.disconnect();
  }
}

seedUsers().catch((error) => {
  console.error(
    "Script tạo dữ liệu demo thất bại:",
    error.name,
    error.code || ""
  );

  process.exitCode = 1;
});