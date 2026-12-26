const assert = require("node:assert/strict");
const { randomBytes, randomInt } = require("node:crypto");
const bcrypt = require("bcryptjs");
const ExcelJS = require("exceljs");
const mongoose = require("mongoose");
const NguoiDung = require("../models/NguoiDung");
const LopSinhVien = require("../models/LopSinhVien");
const LopHocPhan = require("../models/LopHocPhan");
const GhiDanh = require("../models/GhiDanh");
const DiemDanhSession = require("../models/DiemDanhSession");
const KetQuaDiemDanh = require("../models/KetQuaDiemDanh");
const { createQrToken } = require("../services/qrTokenService");

const origin = "http://127.0.0.1:" + Number(process.env.PORT || 3000);
const contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function client() {
  let cookie = "", csrf = "";
  async function request(url, method = "GET", body, previewId) {
    if (method !== "GET" && !csrf) await request("/api/auth/csrf-token");
    const isExcel = Buffer.isBuffer(body);
    const response = await fetch(origin + url, {
      method,
      headers: {
        Cookie: cookie,
        ...(method === "GET" ? {} : {
          "Content-Type": isExcel ? contentType : "application/json",
          "x-csrf-token": csrf,
          ...(previewId ? { "x-import-preview-id": previewId } : {}),
        }),
      },
      body: method === "GET" ? undefined : isExcel ? body : JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(30000),
    });
    for (const value of response.headers.getSetCookie()) {
      if (value.startsWith("qr_attendance.sid=")) cookie = value.split(";")[0];
    }
    const data = await response.json();
    if (data.csrfToken) csrf = data.csrfToken;
    return { status: response.status, data };
  }
  return request;
}

async function ttsv(rows) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Danh sách");
  sheet.getRow(1).values = ["DANH SÁCH SINH VIÊN"];
  sheet.getRow(11).values = ["STT", "Mã SV", "Họ lót", "Tên", "Mã lớp", "Tên lớp", "Ngày sinh", "Điện thoại", "Email"];
  rows.forEach((row, index) => sheet.addRow([index + 1, ...row]));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

async function main() {
  assert.match(new URL(process.env.MONGODB_URI).pathname, /test|demo/i, "Chỉ chạy trên cơ sở dữ liệu thử.");
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const admin = client(), lecturer = client(), otherLecturer = client(), newStudent = client();
  const tag = randomBytes(4).toString("hex");
  const classCodes = ["EXIST", "ADMIN", "TEACH", "RACE", "CLOSED", "PARALLEL"].map(code => `T-${code}-${tag}`.toUpperCase());
  const [existingClassCode, adminClassCode, teacherClassCode, raceClassCode, closedClassCode, parallelClassCode] = classCodes;
  const codePrefix = "0" + String(randomInt(100000000, 1000000000));
  const studentCodes = Array.from({ length: 8 }, (_, index) => codePrefix + index);
  const [existingCode, adminNewCode, courseNewCode, nextCode, lockedCode, closedClassStudentCode, racingCode, parallelCode] = studentCodes;
  const password = randomBytes(12).toString("hex");
  const staffEmails = ["admin", "gv", "gv-khac"].map(role => `excel-${role}-${tag}@example.test`);
  const courses = [];

  try {
    const passwordHash = await bcrypt.hash(password, 9);
    const [adminUser, lecturerUser, secondTeacher] = await NguoiDung.create(staffEmails.map((email, index) => ({
      email, fullName: "Kiểm thử nhập Excel", role: index ? "LECTURER" : "ADMIN", passwordHash,
    })));
    assert.equal((await admin("/api/auth/login", "POST", { email: adminUser.email, password })).status, 200);
    assert.equal((await lecturer("/api/auth/login", "POST", { email: lecturerUser.email, password })).status, 200);
    assert.equal((await otherLecturer("/api/auth/login", "POST", { email: secondTeacher.email, password })).status, 200);
    const source = await LopSinhVien.create({ code: existingClassCode, name: "Tên lớp gốc" });
    await LopSinhVien.create({ code: closedClassCode, name: "Lớp đã ngừng", isActive: false });
    const [existing] = await NguoiDung.create([existingCode, lockedCode].map((studentCode, index) => ({
      role: "STUDENT", studentCode, email: `${studentCode}@st.tvu.edu.vn`, fullName: "Hồ sơ gốc",
      studentClassId: source._id, passwordHash, isActive: index === 0,
    })));
    const adminRow = [adminNewCode, "Nguyễn Thử", "An", adminClassCode, "Tên lớp theo TTSV"];
    const adminFile = await ttsv([
      [existingCode, "Không thay", "Tên", adminClassCode, "Tên lớp theo TTSV"],
      adminRow, adminRow,
    ]);
    const adminPreviewUrl = "/api/admin/student-import/preview";
    const adminConfirmUrl = "/api/admin/student-import/confirm";
    let result = await admin(adminPreviewUrl, "POST", adminFile);
    assert.equal(result.status, 200);
    assert.equal(result.data.summary.readyCount, 1);
    assert.equal(result.data.summary.classesToCreateCount, 1);
    assert.equal(result.data.summary.skippedCount, 2);
    assert.equal(await LopSinhVien.exists({ code: adminClassCode }), null);
    result = await admin(adminConfirmUrl, "POST", adminFile, result.data.previewId);
    assert.equal(result.status, 200);
    assert.equal(result.data.summary.createdCount, 1);
    assert.equal(result.data.summary.classesCreatedCount, 1);
    assert.equal((await LopSinhVien.findOne({ code: adminClassCode })).name, "Tên lớp theo TTSV");
    const original = await NguoiDung.findById(existing._id).select("+passwordHash").lean();
    assert.equal(original.fullName, "Hồ sơ gốc");
    assert.equal(String(original.studentClassId), String(source._id));
    assert.equal(original.passwordHash, passwordHash);
    console.log("PASS 1: Admin đọc mẫu TTSV, xem trước không ghi, tạo lớp còn thiếu, giữ hồ sơ và bỏ dòng trùng.");

    const [course, other] = await LopHocPhan.create([lecturerUser, secondTeacher].map(user => ({
      lecturerId: user._id, name: "Nhóm thử", subjectName: "Học phần kiểm thử", semester: tag,
    })));
    courses.push(course._id, other._id);
    const courseUrl = "/api/course-sections/" + course._id;
    const sessions = courseUrl + "/attendance-sessions";
    const history = (await lecturer(sessions, "POST", { title: "Buổi cũ" })).data.attendanceSession.id;
    assert.equal((await lecturer(sessions + "/" + history + "/close", "PATCH")).status, 200);
    const open = (await lecturer(sessions, "POST", { title: "Buổi hiện tại" })).data.attendanceSession.id;
    const previewUrl = courseUrl + "/students/excel/preview";
    const confirmUrl = courseUrl + "/students/excel/confirm";
    const teacherFile = await ttsv([
      [existingCode, "Tên trong", "File", adminClassCode, "Không chuyển lớp gốc"],
      [adminNewCode, "Nguyễn Thử", "An", adminClassCode, "Tên lớp theo TTSV"],
      [courseNewCode, "Trần Thử", "Bình", teacherClassCode, "Lớp mới của học phần"],
      [lockedCode, "Sinh viên", "Khóa", existingClassCode, "Lớp đang dùng"],
      [closedClassStudentCode, "Sinh viên", "Khác", closedClassCode, "Lớp đã ngừng"],
    ]);
    assert.equal((await otherLecturer(previewUrl, "POST", teacherFile)).status, 404);
    assert.equal((await lecturer(adminPreviewUrl, "POST", teacherFile)).status, 403);
    result = await lecturer(previewUrl, "POST", teacherFile);
    assert.equal(result.status, 200);
    assert.equal(result.data.openSession.id, open);
    assert.equal(result.data.summary.openSessionCount, 3);
    assert.equal(result.data.summary.classesToCreateCount, 1);
    assert.equal(result.data.summary.unavailableCount, 1);
    assert.equal(result.data.summary.errorCount, 1);
    assert.equal(await LopSinhVien.exists({ code: teacherClassCode }), null);
    const confirmation = { previewId: result.data.previewId, includeInOpenSession: true };
    assert.equal((await lecturer("/api/course-sections/" + other._id + "/students/excel/confirm", "POST", confirmation)).status, 404);
    result = await lecturer(confirmUrl, "POST", confirmation);
    assert.equal(result.status, 200);
    assert.equal(result.data.createdAccountsCount, 1);
    assert.equal(result.data.createdClassesCount, 1);
    assert.equal(result.data.addedCount, 3);
    assert.equal(result.data.openSessionAddedCount, 3);
    assert.deepEqual(result.data.failedRows, []);
    const roster = (await lecturer(sessions + "/" + open + "/records")).data.students;
    assert.deepEqual(new Set(roster.map(row => row.studentCode)), new Set([existingCode, adminNewCode, courseNewCode]));
    assert.equal(roster.find(row => row.studentCode === existingCode).studentClassCode, existingClassCode);
    assert.equal((await lecturer(sessions + "/" + history + "/records")).data.students.length, 0);
    const newAccount = await NguoiDung.findOne({ studentCode: courseNewCode }).select("+passwordHash");
    assert.equal(newAccount.usesInitialPassword, true);
    assert.equal(await bcrypt.compare(courseNewCode, newAccount.passwordHash), true);
    assert.equal((await newStudent("/api/auth/login", "POST", { email: newAccount.email, password: courseNewCode })).status, 200);
    const overview = (await newStudent("/api/student/overview")).data;
    assert.ok(overview.courses.some(item => item.id === String(course._id) && item.sessions.some(session => session.id === open)));
    let scan = await newStudent("/api/attendance-sessions/" + open + "/records", "POST", { token: createQrToken(open).token });
    if (scan.data.code === "EXPIRED_TOKEN") {
      scan = await newStudent("/api/attendance-sessions/" + open + "/records", "POST", { token: createQrToken(open).token });
    }
    assert.equal(scan.status, 201);
    console.log("PASS 2: Giảng viên chỉ nhập vào học phần của mình, tái dùng tài khoản, tạo lớp và tài khoản, thêm đúng buổi đang mở.");

    result = await lecturer(previewUrl, "POST", teacherFile);
    assert.equal(result.data.summary.enrolledCount, 3);
    assert.equal(result.data.summary.readyCount, 0);
    assert.equal(result.data.summary.openSessionCount, 0);
    result = await lecturer(confirmUrl, "POST", { previewId: result.data.previewId, includeInOpenSession: true });
    assert.equal(result.data.createdAccountsCount + result.data.createdClassesCount + result.data.addedCount + result.data.openSessionAddedCount, 0);
    assert.equal(await GhiDanh.countDocuments({ courseSectionId: course._id }), 3);
    console.log("PASS 3: Nhập lại cùng danh sách không tạo trùng tài khoản, lớp, ghi danh hoặc thành viên buổi.");

    const nextFile = await ttsv([[nextCode, "Phạm Thử", "Chi", teacherClassCode, "Tên không ghi đè"]]);
    const nextPreview = (await lecturer(previewUrl, "POST", nextFile)).data;
    result = await lecturer(confirmUrl, "POST", { previewId: nextPreview.previewId, includeInOpenSession: false });
    assert.equal(result.status, 200);
    assert.equal(result.data.addedCount, 1);
    assert.equal(result.data.appliedSessionId, null);
    assert.equal((await lecturer(sessions + "/" + open + "/records")).data.students.length, 3);
    const raceFile = await ttsv([[racingCode, "Trần Thử", "Dũng", raceClassCode, "Chưa tạo lớp"]]);
    const racePreview = (await lecturer(previewUrl, "POST", raceFile)).data;
    assert.equal((await lecturer(sessions + "/" + open + "/close", "PATCH")).status, 200);
    result = await lecturer(confirmUrl, "POST", { previewId: racePreview.previewId, includeInOpenSession: true });
    assert.equal(result.status, 409);
    assert.equal(await LopSinhVien.exists({ code: raceClassCode }), null);
    assert.equal(await NguoiDung.exists({ studentCode: racingCode }), null);
    console.log("PASS 4: Bỏ chọn chỉ ghi danh từ buổi sau. Buổi đóng sau khi xem trước bị chặn trước khi tạo dữ liệu.");

    const parallelFile = await ttsv([[parallelCode, "Võ Thử", "Lan", parallelClassCode, "Lớp nhập đồng thời"]]);
    const [adminParallel, teacherParallel] = await Promise.all([
      admin(adminPreviewUrl, "POST", parallelFile),
      lecturer(previewUrl, "POST", parallelFile),
    ]);
    const [adminResult, teacherResult] = await Promise.all([
      admin(adminConfirmUrl, "POST", parallelFile, adminParallel.data.previewId),
      lecturer(confirmUrl, "POST", { previewId: teacherParallel.data.previewId }),
    ]);
    assert.equal(adminResult.status, 200);
    assert.equal(teacherResult.status, 200);
    assert.equal(adminResult.data.summary.createdCount + teacherResult.data.createdAccountsCount, 1);
    assert.equal(adminResult.data.summary.classesCreatedCount + teacherResult.data.createdClassesCount, 1);
    assert.equal(teacherResult.data.addedCount, 1);
    assert.equal(await NguoiDung.countDocuments({ studentCode: parallelCode }), 1);
    assert.equal(await LopSinhVien.countDocuments({ code: parallelClassCode }), 1);
    console.log("PASS 5: Admin và Giảng viên nhập đồng thời vẫn chỉ tạo một lớp, một tài khoản và một ghi danh.");
  } finally {
    for (const request of [admin, lecturer, otherLecturer, newStudent]) await request("/api/auth/logout", "POST").catch(() => {});
    const fixtureSessions = await DiemDanhSession.find({ courseSectionId: { $in: courses } }).distinct("_id");
    await KetQuaDiemDanh.deleteMany({ attendanceSessionId: { $in: fixtureSessions } });
    await GhiDanh.deleteMany({ courseSectionId: { $in: courses } });
    await DiemDanhSession.deleteMany({ courseSectionId: { $in: courses } });
    await LopHocPhan.deleteMany({ _id: { $in: courses } });
    await NguoiDung.deleteMany({ $or: [{ studentCode: { $in: studentCodes } }, { email: { $in: staffEmails } }] });
    await LopSinhVien.deleteMany({ code: { $in: classCodes } });
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
