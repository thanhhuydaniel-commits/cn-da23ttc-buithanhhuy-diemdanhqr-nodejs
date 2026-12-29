const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const ExcelJS = require("exceljs");
const NguoiDung = require("../models/NguoiDung");
const LopSinhVien = require("../models/LopSinhVien");
const LopHocPhan = require("../models/LopHocPhan");
const GhiDanh = require("../models/GhiDanh");
const DiemDanhSession = require("../models/DiemDanhSession");
const KetQuaDiemDanh = require("../models/KetQuaDiemDanh");
const { provisionAdmin } = require("./taoAdmin");
const { createQrToken } = require("../services/qrTokenService");

const baseUrl = "http://localhost:" + Number(process.env.PORT || 3000);
const tag = crypto.randomBytes(6).toString("hex");
const password = crypto.randomBytes(16).toString("hex");
const danhSachNguoiDung = [], classes = [], danhSachHocPhan = [], sessions = [], clients = [];
let passes = 0;
const pass = (name) => console.log(`PASS ${++passes}: ${name}`);

function client() {
  let cookie = "", token = "";
  const api = {
    async request(path, method = "GET", body, noCsrf = false) {
      if (method !== "GET" && !token && !noCsrf) token = (await api.request("/api/auth/csrf-token")).data.csrfToken;
      const headers = {};
      if (cookie) headers.Cookie = cookie;
      if (method !== "GET") { headers["Content-Type"] = "application/json"; if (!noCsrf) headers["x-csrf-token"] = token; }
      const response = await fetch(baseUrl + path, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000), redirect: "manual",
      });
      for (const value of response.headers.getSetCookie()) if (value.startsWith("qr_attendance.sid=")) cookie = value.split(";")[0];
      const type = response.headers.get("content-type") || "";
      const data = type.includes("json") ? await response.json() : type.includes("spreadsheet") ? Buffer.from(await response.arrayBuffer()) : await response.text();
      if (data.csrfToken) token = data.csrfToken;
      return { status: response.status, data, headers: response.headers };
    },
    async login(email, value = password) {
      token = ""; // Lấy CSRF thuộc session hiện tại, kể cả sau khi bị thu hồi.
      const result = await api.request("/api/auth/login", "POST", { email, password: value });
      assert.equal(result.status, 200);
      return result;
    },
    async logout() { await api.request("/api/auth/logout", "POST", {}); token = ""; },
  };
  clients.push(api);
  return api;
}

async function snapshotExisting() {
  const output = {};
  for (const Model of [NguoiDung, LopSinhVien, LopHocPhan, GhiDanh, DiemDanhSession, KetQuaDiemDanh]) {
    // Hash nội dung tại DB, không in mật khẩu hoặc dữ liệu thật.
    const filter = { _id: { $nin: [...danhSachNguoiDung, ...classes, ...danhSachHocPhan, ...sessions] } };
    if (Model === KetQuaDiemDanh) filter.attendanceSessionId = { $nin: sessions };
    if (Model === GhiDanh) filter.courseSectionId = { $nin: danhSachHocPhan };
    const rows = await Model.collection.find(filter).sort({ _id: 1 }).toArray();
    output[Model.modelName] = crypto.createHash("sha256").update(JSON.stringify(rows)).digest("hex");
  }
  return output;
}

async function main() {
  let baseline;
  try {
    assert.equal((await fetch(baseUrl + "/api/health")).status, 200);
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    await Promise.all([NguoiDung, LopSinhVien, LopHocPhan, GhiDanh, DiemDanhSession, KetQuaDiemDanh].map((Model) => Model.init()));
    baseline = await snapshotExisting();

    const adminId = new mongoose.Types.ObjectId(); danhSachNguoiDung.push(adminId);
    const adminEmail = `admin-${tag}@example.test`;
    await NguoiDung.create({ _id: adminId, fullName: "ADMIN kiểm thử", email: adminEmail, role: "ADMIN", passwordHash: await bcrypt.hash(password, 12) });
    const [admin, anon, studentClient, lecturerClient] = [client(), client(), client(), client()];
    await admin.login(adminEmail);
    const loginPage = await anon.request("/");
    assert.equal(loginPage.status, 200);
    assert.match(loginPage.data, /id="root"/);
    const adminPage = await admin.request("/");
    assert.equal(adminPage.status, 200);
    assert.ok(adminPage.data.includes('id="root"'));
    const stored = await mongoose.connection.db.collection("authSessions").find({
      $or: [{ "session.userId": String(adminId) }, { session: { $regex: `"userId":"${adminId}"` } }],
    }).toArray();
    const sessionData = stored.map((item) => typeof item.session === "string" ? JSON.parse(item.session) : item.session).find((item) => item.userId === String(adminId));
    assert.ok(sessionData.authExpiresAt - Date.now() > 59 * 60 * 1000);
    pass("ADMIN đăng nhập, mở trang quản trị, thời hạn 60 phút");

    assert.equal((await anon.request("/api/admin/users")).status, 401);
    assert.equal((await admin.request("/api/admin/student-classes", "POST", { code: "BAD", name: "Bad" }, true)).status, 403);
    pass("Chặn chưa đăng nhập và POST thiếu CSRF");

    let result = await admin.request("/api/admin/student-classes", "POST", { code: `  t-${tag}  `, name: "Lớp kiểm thử" });
    assert.equal(result.status, 201); const classId = result.data.studentClass.id; classes.push(new mongoose.Types.ObjectId(classId));
    assert.equal(result.data.studentClass.code, `T-${tag.toUpperCase()}`);
    assert.equal((await admin.request("/api/admin/student-classes", "POST", { code: `T-${tag}`, name: "Trùng" })).status, 409);
    assert.equal((await admin.request("/api/admin/student-classes", "POST", { code: "LOP !", name: "Sai" })).status, 400);
    pass("Tạo lớp, chuẩn hóa mã, chặn trùng và mã không hợp lệ");

    const studentEmail = `student-${tag}@st.tvu.edu.vn`, lecturerEmail = `lecturer-${tag}@tvu.edu.vn`;
    const otherLecturerEmail = `lecturer2-${tag}@tvu.edu.vn`;
    const studentCode = "00" + BigInt("0x" + tag).toString();
    const studentBody = { fullName: "Sinh viên kiểm thử", email: studentEmail, role: "STUDENT", studentCode, studentClassId: classId, password };
    result = await admin.request("/api/admin/users", "POST", studentBody);
    assert.equal(result.status, 201); const studentId = result.data.user.id; danhSachNguoiDung.push(new mongoose.Types.ObjectId(studentId));
    assert.equal(result.data.user.studentClass.id, classId); assert.equal(result.data.user.studentCode, studentCode);
    assert.equal(await GhiDanh.countDocuments({ studentId }), 0);
    assert.equal(result.data.user.passwordHash, undefined);
    assert.equal((await NguoiDung.findById(studentId).lean()).usesInitialPassword, true);
    result = await admin.request("/api/admin/users", "POST", { fullName: "Giảng viên kiểm thử", email: lecturerEmail, role: "LECTURER", password });
    assert.equal(result.status, 201); const lecturerId = result.data.user.id; danhSachNguoiDung.push(new mongoose.Types.ObjectId(lecturerId));
    assert.equal(result.data.user.studentCode, null); assert.equal(result.data.user.studentClass, null);
    pass("Tạo sinh viên đúng lớp, MSSV giữ số 0; giảng viên không cần lớp; không tự ghi danh");

    for (const [patch, expected] of [
      [{ studentCode: studentCode + "1" }, 409],
      [{ email: `other-${tag}@st.tvu.edu.vn` }, 409],
      [{ email: `wrong-${tag}@gmail.com` }, 400],
      [{ email: `wrong-${tag}@tvu.edu.vn` }, 400],
      [{ studentClassId: undefined }, 400],
      [{ studentClassId: String(new mongoose.Types.ObjectId()) }, 400],
      [{ authVersion: 99 }, 400],
      [{ role: "ADMIN" }, 400],
    ]) assert.equal((await admin.request("/api/admin/users", "POST", { ...studentBody, ...patch })).status, expected);
    for (const badLecturerEmail of [`wrong-gv-${tag}@gmail.com`, `wrong-gv-${tag}@st.tvu.edu.vn`]) {
      assert.equal((await admin.request("/api/admin/users", "POST", {
        fullName: "GV sai đuôi email",
        email: badLecturerEmail,
        role: "LECTURER",
        password,
      })).status, 400);
    }
    const otherLecturerRes = await admin.request("/api/admin/users", "POST", {
      fullName: "Giảng viên thứ hai",
      email: otherLecturerEmail,
      role: "LECTURER",
      password,
    });
    assert.equal(otherLecturerRes.status, 201);
    danhSachNguoiDung.push(new mongoose.Types.ObjectId(otherLecturerRes.data.user.id));
    pass("Chặn email/MSSV trùng, sai đuôi email SV/GV, thiếu/sai lớp, gán quyền và trạng thái nội bộ");

    const studentLogin = await studentClient.login(studentEmail); await lecturerClient.login(lecturerEmail);
    assert.equal(studentLogin.data.user.usesInitialPassword, true);
    for (const actor of [studentClient, lecturerClient]) {
      const home = await actor.request("/");
      assert.equal(home.status, 200); assert.ok(home.data.includes('id="root"'));
    }
    for (const c of [studentClient, lecturerClient]) {
      for (const [path, method, body] of [
        ["/api/admin/users", "GET"], ["/api/admin/student-classes", "GET"],
        ["/api/admin/users", "POST", studentBody], ["/api/admin/student-classes", "POST", { code: "DENIED", name: "Denied" }],
        ["/api/admin/users/" + studentId, "PATCH", { fullName: "Denied", email: studentEmail }],
      ]) assert.equal((await c.request(path, method, body)).status, 403);
      assert.equal((await c.request("/admin")).status, 403);
    }
    assert.equal((await admin.request("/api/course-sections")).status, 403);
    assert.equal((await admin.request("/api/attendance-sessions/" + String(new mongoose.Types.ObjectId()) + "/records", "POST", { token: "x" })).status, 403);
    pass("Sinh viên/giảng viên không dùng API quản trị; ADMIN không có quyền điểm danh giảng viên/sinh viên");

    result = await admin.request(`/api/admin/users?role=STUDENT&studentClassId=${classId}&q=${studentCode}&pageSize=1`);
    assert.equal(result.data.total, 1); assert.equal(result.data.users[0].id, studentId);
    assert.equal(result.data.users[0].passwordHash, undefined); assert.equal(result.data.users[0].authVersion, undefined);
    assert.equal((await admin.request("/api/admin/users?q=%5B.*")).status, 200);
    assert.equal((await admin.request("/api/admin/users?page=0")).status, 400);
    assert.equal((await admin.request("/api/admin/users?role=ADMIN")).status, 400);
    pass("Tìm kiếm/lọc/phân trang, escape biểu thức tìm kiếm, không trả dữ liệu mật");

    const claims = await Promise.all([1, 2, 3].map(() => studentClient.request("/api/auth/password-reminder/claim", "POST", {})));
    assert.ok(claims.every((item) => item.status === 200)); assert.equal(claims.filter((item) => item.data.show).length, 1);
    assert.equal((await studentClient.request("/api/auth/me")).status, 200);
    assert.equal((await studentClient.request("/api/auth/password-reminder/claim", "POST", {})).data.show, false);
    await studentClient.logout(); await studentClient.login(studentEmail);
    assert.equal((await studentClient.request("/api/auth/password-reminder/claim", "POST", {})).data.show, true);
    pass("Nhắc một lần mỗi đăng nhập, không nhắc khi tải lại/chuyển trang; đăng nhập lại vẫn nhắc");

    const secondDevice = client();
    assert.equal((await secondDevice.request("/api/auth/login", "POST", { email: studentEmail, password: "wrong-password" })).status, 401);
    assert.equal((await studentClient.request("/api/auth/me")).status, 200);
    const newLogin = await secondDevice.login(studentEmail);
    assert.equal(newLogin.data.user.activeSessionId, undefined);
    const replaced = await studentClient.request("/api/auth/me");
    assert.equal(replaced.status, 401); assert.equal(replaced.data.code, "SESSION_REPLACED");
    assert.match(replaced.data.message, /đăng nhập ở nơi khác/);
    for (const path of ["/", "/account/password"]) {
      const page = await studentClient.request(path);
      assert.equal(page.status, 302); assert.equal(page.headers.get("location"), "/?phienBiThayThe=1");
    }
    assert.match((await studentClient.request("/?phienBiThayThe=1")).data, /id="root"/);
    assert.equal((await studentClient.request("/api/student/overview")).data.code, "SESSION_REPLACED");
    const stalePasswordChange = await studentClient.request("/api/auth/password", "PATCH", {});
    assert.equal(stalePasswordChange.status, 401); assert.equal(stalePasswordChange.data.code, "SESSION_REPLACED");
    await studentClient.logout();
    assert.equal((await secondDevice.request("/api/auth/me")).status, 200);
    pass("Mật khẩu sai giữ phiên cũ. Đăng nhập đúng thay thế phiên và trang cũ báo lý do.");

    await Promise.all([studentClient.login(studentEmail), secondDevice.login(studentEmail)]);
    const concurrent = await Promise.all([studentClient, secondDevice].map((device) => device.request("/api/auth/me")));
    assert.deepEqual(concurrent.map((response) => response.status).sort(), [200, 401]);
    assert.equal(concurrent.find((response) => response.status === 401).data.code, "SESSION_REPLACED");
    await studentClient.login(studentEmail);
    assert.equal((await secondDevice.request("/api/auth/me")).data.code, "SESSION_REPLACED");
    pass("Hai đăng nhập đồng thời chỉ để lại một phiên hợp lệ.");

    result = await lecturerClient.request("/api/course-sections", "POST", { name: "Nhóm kiểm thử", subjectName: "Môn kiểm thử", semester: "Test" });
    assert.equal(result.status, 201); const sectionId = result.data.courseSection.id; danhSachHocPhan.push(new mongoose.Types.ObjectId(sectionId));
    result = await lecturerClient.request(`/api/course-sections/${sectionId}/students/import`, "POST", { studentClassId: classId });
    assert.equal(result.status, 200); assert.equal(result.data.addedCount, 1);
    assert.equal((await lecturerClient.request(`/api/course-sections/${sectionId}/students/import`, "POST", { studentClassId: classId })).data.addedCount, 0);
    result = await lecturerClient.request(`/api/course-sections/${sectionId}/attendance-sessions`, "POST", { title: "Buổi kiểm thử" });
    assert.equal(result.status, 201); const attendanceSessionId = result.data.attendanceSession.id; sessions.push(new mongoose.Types.ObjectId(attendanceSessionId));
    assert.equal((await studentClient.request(`/api/attendance-sessions/${attendanceSessionId}/records`, "POST", { token: createQrToken(attendanceSessionId).token })).status, 201);
    pass("Chưa đổi mật khẩu vẫn tạo lớp học phần, nhập lớp, mở phiên và điểm danh QR bình thường");

    const before = await NguoiDung.findById(studentId).select("+passwordHash").lean();
    const recordBefore = await KetQuaDiemDanh.findOne({ attendanceSessionId, studentId }).lean();
    const newEmail = `updated-${tag}@st.tvu.edu.vn`;
    result = await admin.request(`/api/admin/users/${studentId}`, "PATCH", { fullName: "Sinh viên đã cập nhật", email: newEmail });
    assert.equal(result.status, 200); assert.equal(result.data.user.id, studentId);
    const after = await NguoiDung.findById(studentId).select("+passwordHash").lean();
    assert.equal(after.passwordHash, before.passwordHash); assert.equal(after.studentCode, before.studentCode);
    assert.equal(String(after.studentClassId), String(before.studentClassId)); assert.equal(after.role, before.role);
    assert.equal(after.authVersion, before.authVersion + 1);
    assert.deepEqual(await KetQuaDiemDanh.findById(recordBefore._id).lean(), recordBefore);
    assert.equal(await GhiDanh.countDocuments({ courseSectionId: sectionId, studentId }), 1);
    assert.equal((await studentClient.request("/api/auth/me")).status, 401);
    assert.equal((await client().request("/api/auth/login", "POST", { email: studentEmail, password })).status, 401);
    await studentClient.login(newEmail);
    pass("Sửa email giữ ID/mật khẩu/MSSV/lớp/điểm danh; thu hồi session cũ; đăng nhập email mới");

    assert.equal((await admin.request(`/api/admin/users/${studentId}`, "PATCH", { fullName: "X", email: `bad-${tag}@gmail.com` })).status, 400);
    assert.equal((await admin.request(`/api/admin/users/${studentId}`, "PATCH", { fullName: "X", email: lecturerEmail })).status, 400);
    assert.equal((await admin.request(`/api/admin/users/${lecturerId}`, "PATCH", { fullName: "X", email: `bad-gv-${tag}@gmail.com` })).status, 400);
    assert.equal((await admin.request(`/api/admin/users/${lecturerId}`, "PATCH", { fullName: "X", email: otherLecturerEmail })).status, 409);
    assert.equal((await admin.request(`/api/admin/users/${studentId}`, "PATCH", { fullName: "X", email: "not-email" })).status, 400);
    for (const extra of ["role", "studentCode", "studentClassId", "passwordHash", "isActive", "authVersion", "usesInitialPassword"]) {
      assert.equal((await admin.request(`/api/admin/users/${studentId}`, "PATCH", { fullName: "X", email: newEmail, [extra]: "injected" })).status, 400);
    }
    assert.equal((await admin.request(`/api/admin/users/${lecturerId}`, "PATCH", { fullName: "Giảng viên đã cập nhật", email: lecturerEmail })).status, 200);
    assert.equal((await lecturerClient.request("/api/auth/me")).status, 401); await lecturerClient.login(lecturerEmail);
    pass("Chặn sửa email trùng/sai đuôi/sai định dạng và trường ngoài phạm vi; sửa được giảng viên hiện có");

    result = await lecturerClient.request(`/api/course-sections/${sectionId}/attendance-sessions/${attendanceSessionId}/export.xlsx`);
    assert.equal(result.status, 200); const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(result.data);
    const sheet = workbook.worksheets[0];
    assert.equal(sheet.getCell("A1").value, "Đại học Trà Vinh");
    assert.equal(sheet.getCell("C7").value, "Môn kiểm thử");
    assert.equal(sheet.getCell("G8").value, "Nhóm kiểm thử");
    assert.equal(sheet.getCell("B12").value, studentCode); assert.equal(sheet.getCell("B12").numFmt, "@");
    assert.equal(sheet.getCell("E12").value, `T-${tag.toUpperCase()}`);
    assert.equal(sheet.views.some((view) => view.state === "frozen"), false); assert.equal(sheet.getCell("I11").value, "Lý do");
    pass("Excel theo mẫu TVU giữ tên môn/nhóm tổ, mã lớp, MSSV dạng chữ và không freeze panes");

    const newPassword = crypto.randomBytes(16).toString("hex");
    assert.equal((await studentClient.request("/api/auth/password", "PATCH", { currentPassword: password, newPassword, confirmPassword: "wrong" })).status, 400);
    assert.equal((await studentClient.request("/api/auth/password", "PATCH", { currentPassword: password, newPassword, confirmPassword: newPassword })).status, 200);
    assert.equal((await studentClient.request("/api/auth/me")).status, 401);
    const changed = await studentClient.login(newEmail, newPassword); assert.equal(changed.data.user.usesInitialPassword, false);
    assert.equal((await studentClient.request("/api/auth/password-reminder/claim", "POST", {})).data.show, false);
    pass("Đổi mật khẩu thành công thu hồi phiên, tắt trạng thái ban đầu, lần sau không nhắc");

    // Tài khoản cũ không có trường mới vẫn đăng nhập và không bị gắn cờ.
    await NguoiDung.collection.updateOne({ _id: new mongoose.Types.ObjectId(lecturerId) }, { $unset: { usesInitialPassword: "" } });
    await lecturerClient.logout(); const oldUserLogin = await lecturerClient.login(lecturerEmail);
    assert.equal(oldUserLogin.data.user.usesInitialPassword, false);
    assert.equal((await lecturerClient.request("/api/auth/password-reminder/claim", "POST", {})).data.show, false);
    assert.equal(Object.hasOwn(await NguoiDung.collection.findOne({ _id: new mongoose.Types.ObjectId(lecturerId) }), "usesInitialPassword"), false);
    pass("Tài khoản cũ thiếu trường mới vẫn dùng được, không tự cập nhật trạng thái mật khẩu");

    const adminHash = (await NguoiDung.findById(adminId).select("+passwordHash")).passwordHash;
    assert.equal((await provisionAdmin({ fullName: "Không ghi đè", email: adminEmail, password: "different-test-password" })).created, false);
    assert.equal((await NguoiDung.findById(adminId).select("+passwordHash")).passwordHash, adminHash);
    await assert.rejects(provisionAdmin({ fullName: "Không chuyển vai trò", email: newEmail, password }));
    const provisionEmail = `provision-${tag}@example.test`;
    // ID thực được tìm theo email riêng, luôn đưa vào danh sách dọn ngay cả khi assert lỗi.
    try {
      assert.equal((await provisionAdmin({ fullName: "ADMIN khởi tạo thử", email: provisionEmail, password })).created, true);
    } finally { const row = await NguoiDung.findOne({ email: provisionEmail }).select("_id"); if (row) danhSachNguoiDung.push(row._id); }
    pass("Khởi tạo ADMIN riêng; chạy lại không đặt lại mật khẩu, không chuyển tài khoản khác");
    assert.deepEqual(await snapshotExisting(), baseline);
    pass("Dữ liệu thật có trước kiểm thử giữ nguyên");
    console.log(`ĐẠT: ${passes} nhóm kiểm thử ADMIN/API/Excel.`);
  } catch (error) {
    console.error("Kiểm thử ADMIN thất bại:", error.name === "AssertionError" ? error.message : error.name);
    console.error("Vị trí:", (error.stack || "").split("\n").filter((line) => line.trim().startsWith("at ")).slice(0, 3).join("\n"));
    if (error.cause?.code) console.error("Kết nối:", error.cause.code);
    process.exitCode = 1;
  } finally {
    for (const c of clients) await c.logout().catch(() => {});
    if (mongoose.connection.readyState === 1) {
      await KetQuaDiemDanh.deleteMany({ attendanceSessionId: { $in: sessions } });
      await DiemDanhSession.deleteMany({ _id: { $in: sessions } });
      await GhiDanh.deleteMany({ courseSectionId: { $in: danhSachHocPhan } });
      await LopHocPhan.deleteMany({ _id: { $in: danhSachHocPhan } });
      await LopSinhVien.deleteMany({ _id: { $in: classes } });
      await NguoiDung.deleteMany({ _id: { $in: danhSachNguoiDung } });
      if (baseline) {
        try { assert.deepEqual(await snapshotExisting(), baseline); console.log("Đã dọn dữ liệu thử; dữ liệu thật giữ nguyên."); }
        catch { console.error("Cần kiểm tra dữ liệu ngoài fixture đã thay đổi trong lúc chạy."); process.exitCode = 1; }
      }
    }
    await mongoose.disconnect();
  }
}

main();
