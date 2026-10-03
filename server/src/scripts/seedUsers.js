const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const connectDB = require("../config/db");
const User = require("../models/User");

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

  const accounts = [
    {
      fullName: "Giảng viên Demo",
      email: "gv.demo@example.com",
      role: "LECTURER",
      password: lecturerPassword,
    },
    {
  fullName: "Sinh viên Demo 01",
  email: "1001@st.tvu.edu.vn",
  studentCode: "1001",
  role: "STUDENT",
  password: "1001",
    },
    {
      fullName: "Sinh viên Demo 02",
      email: "1002@st.tvu.edu.vn",
      studentCode: "1002",
      role: "STUDENT",
      password: "1002",
    },
  ];

  try {
    await connectDB();
    await User.init();

    for (const account of accounts) {
      const existingUser = await User.findOne({
        email: account.email,
      });

      if (existingUser) {
        if (
          existingUser.role !== account.role ||
          existingUser.studentCode !== account.studentCode
        ) {
          console.error("Thông tin tài khoản bị xung đột:", account.email);
          throw new Error("DEMO_ACCOUNT_CONFLICT");
        }

        console.log("Đã tồn tại, giữ nguyên:", account.email);
        continue;
      }

      const { password, ...userData } = account;
      const passwordHash = await bcrypt.hash(password, 12);

      await User.create({
        ...userData,
        passwordHash,
      });

      console.log("Đã tạo:", account.email);
    }

    console.log("Hoàn tất chuẩn bị tài khoản demo");
  } finally {
    await mongoose.disconnect();
  }
}

seedUsers().catch((error) => {
  console.error(
    "Script tạo tài khoản thất bại:",
    error.name,
    error.code || ""
  );
  process.exitCode = 1;
});