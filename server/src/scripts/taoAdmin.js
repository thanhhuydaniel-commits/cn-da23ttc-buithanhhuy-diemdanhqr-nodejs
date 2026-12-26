const readline = require("node:readline");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const NguoiDung = require("../models/NguoiDung");

// Có thể kiểm thử trực tiếp, không tự chạy khi require từ file khác.
async function provisionAdmin({ fullName, email, password }) {
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (typeof fullName !== "string" || !fullName.trim() || fullName.trim().length > 120 ||
      normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Họ tên hoặc email không hợp lệ.");
  }
  await NguoiDung.init();
  const existing = await NguoiDung.findOne({ email: normalizedEmail }).select("role").lean();
  if (existing) {
    if (existing.role === "ADMIN") return { created: false };
    throw new Error("Email đã thuộc tài khoản khác. Hãy dùng email riêng cho ADMIN.");
  }
  if (typeof password !== "string" || password.length < 8 || bcrypt.truncates(password)) {
    throw new Error("Mật khẩu phải có ít nhất 8 ký tự và tối đa 72 byte.");
  }
  try {
    await NguoiDung.create({
      fullName: fullName.trim(), email: normalizedEmail, role: "ADMIN",
      passwordHash: await bcrypt.hash(password, 12), usesInitialPassword: false,
    });
    return { created: true };
  } catch (error) {
    if (error.code === 11000) {
      const account = await NguoiDung.findOne({ email: normalizedEmail }).select("role").lean();
      if (account?.role === "ADMIN") return { created: false };
      throw new Error("Email đã thuộc tài khoản khác; không thay đổi dữ liệu.");
    }
    throw error;
  }
}

function ask(question) {
  const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => prompt.question(question, (answer) => { prompt.close(); resolve(answer); }));
}

function hiddenPassword(question) {
  process.stdout.write(question);
  readline.emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    function done(error) {
      process.stdin.removeListener("keypress", onKey);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
      if (error) reject(error); else resolve(value);
    }
    function onKey(str, key = {}) {
      if (key.ctrl && key.name === "c") return done(new Error("Đã hủy khởi tạo."));
      if (key.name === "return" || key.name === "enter") return done();
      if (key.name === "backspace") value = Array.from(value).slice(0, -1).join("");
      else if (str && !key.ctrl && !key.meta && !/[\x00-\x1f\x7f]/.test(str)) value += str;
    }
    process.stdin.on("keypress", onKey);
  });
}

async function main() {
  try {
    if (!process.stdin.isTTY) throw new Error("Hãy chạy lệnh trực tiếp trong terminal tương tác để nhập mật khẩu ẩn.");
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    console.log("Khởi tạo ADMIN riêng; không sửa tài khoản giảng viên/sinh viên.");
    const fullName = await ask("Họ tên ADMIN: ");
    const email = await ask("Email ADMIN: ");
    const existing = await NguoiDung.findOne({ email: email.trim().toLowerCase() }).select("role").lean();
    if (existing) {
      if (existing.role !== "ADMIN") throw new Error("Email đã thuộc tài khoản khác. Không chuyển vai trò hoặc ghi đè.");
      console.log("ADMIN đã tồn tại. Giữ nguyên tài khoản và mật khẩu.");
      return;
    }
    const password = await hiddenPassword("Mật khẩu ADMIN (không hiển thị): ");
    const confirmation = await hiddenPassword("Nhập lại mật khẩu (không hiển thị): ");
    if (password !== confirmation) throw new Error("Xác nhận mật khẩu không khớp.");
    const result = await provisionAdmin({ fullName, email, password });
    console.log(result.created ? "Đã tạo ADMIN. Mở http://localhost:3000 để đăng nhập." : "ADMIN đã tồn tại. Không thay đổi mật khẩu.");
  } catch (error) {
    // Không in lỗi kết nối, document hoặc giá trị cấu hình có thể chứa bí mật.
    console.error(error.name === "Error" ? error.message : "Không thể khởi tạo ADMIN. Kiểm tra kết nối/cấu hình và dữ liệu nhập.");
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) main();
module.exports = { provisionAdmin };
