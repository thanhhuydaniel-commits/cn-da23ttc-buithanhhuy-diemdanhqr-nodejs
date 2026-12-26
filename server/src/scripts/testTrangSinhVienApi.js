const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const NguoiDung = require("../models/NguoiDung");
const LopSinhVien = require("../models/LopSinhVien");
const LopHocPhan = require("../models/LopHocPhan");
const GhiDanh = require("../models/GhiDanh");
const DiemDanhSession = require("../models/DiemDanhSession");
const KetQuaDiemDanh = require("../models/KetQuaDiemDanh");
const { createQrToken } = require("../services/qrTokenService");
const models = [NguoiDung, LopSinhVien, LopHocPhan, GhiDanh, DiemDanhSession, KetQuaDiemDanh];
const base = `http://localhost:${Number(process.env.PORT || 3000)}`;

function client() {
  let cookie = "", csrf = "";
  return { async request(path, method = "GET", body) {
    if (method !== "GET" && !csrf) await this.request("/api/auth/csrf-token");
    const response = await fetch(base + path, {
      method, headers: { Cookie: cookie, ...(method !== "GET" ? { "Content-Type": "application/json", "x-csrf-token": csrf } : {}) },
      body: method === "GET" ? undefined : JSON.stringify(typeof body === "function" ? body() : body || {}),
      signal: AbortSignal.timeout(10000),
    });
    for (const value of response.headers.getSetCookie()) if (value.startsWith("qr_attendance.sid=")) cookie = value.split(";")[0];
    const data = await response.json();
    if (data.csrfToken) csrf = data.csrfToken;
    return { status: response.status, data };
  } };
}

async function snapshot() {
  return Promise.all(models.map(async (model) => ({
    model: model.modelName,
    hash: crypto.createHash("sha256").update(JSON.stringify(await model.collection.find({}).sort({ _id: 1 }).toArray())).digest("hex"),
  })));
}

async function main() {
  const ids = Object.fromEntries(models.map((m) => [m.modelName, []]));
  const clients = [];
  let baseline;
  async function create(model, values) {
    const _id = new mongoose.Types.ObjectId(); ids[model.modelName].push(_id);
    return model.create({ _id, ...values });
  }
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    baseline = await snapshot();
    const tag = crypto.randomBytes(6).toString("hex"), password = crypto.randomBytes(12).toString("hex");
    const passwordHash = await bcrypt.hash(password, 10);
    const lopSinhVien = await create(LopSinhVien, { code: `TEST-${tag}`, name: "Lớp kiểm thử" });
    const danhSachNguoiDung = [];
    for (const [i, role] of ["LECTURER", "STUDENT", "STUDENT", "STUDENT", "ADMIN"].entries()) {
      const nguoiDung = await create(NguoiDung, { fullName: `TEST portal ${i}`, email: `portal-${tag}-${i}@example.com`, role, passwordHash,
        ...(role === "STUDENT" ? { studentCode: BigInt(`0x${new mongoose.Types.ObjectId()}`).toString(), studentClassId: lopSinhVien._id } : {}) });
      danhSachNguoiDung.push(nguoiDung); const c = client(); clients.push(c);
      assert.equal((await c.request("/api/auth/login", "POST", { email: nguoiDung.email, password })).status, 200);
    }
    const [giangVien, a, b, empty, admin] = clients;
    const danhSachHocPhan = [];
    for (let i = 0; i < 3; i++) danhSachHocPhan.push(await create(LopHocPhan, { name: `Nhóm ${i}`, subjectName: `TEST môn ${i}`, semester: "TEST HK1", lecturerId: danhSachNguoiDung[0]._id, isActive: i !== 2 }));
    for (const [hocPhan, sinhVien] of [[danhSachHocPhan[0], danhSachNguoiDung[1]], [danhSachHocPhan[1], danhSachNguoiDung[2]], [danhSachHocPhan[2], danhSachNguoiDung[1]]]) await create(GhiDanh, { courseSectionId: hocPhan._id, studentId: sinhVien._id, addedBy: danhSachNguoiDung[0]._id });
    const sessions = [];
    for (const [i, hocPhan, status] of [[0,danhSachHocPhan[0],"OPEN"],[1,danhSachHocPhan[0],"CLOSED"],[2,danhSachHocPhan[0],"CLOSED"],[3,danhSachHocPhan[1],"OPEN"],[4,danhSachHocPhan[2],"OPEN"]]) sessions.push(await create(DiemDanhSession, { title: `TEST buổi ${i}`, courseSectionId: hocPhan._id, createdBy: danhSachNguoiDung[0]._id, status, ...(status === "CLOSED" ? { closedAt: new Date() } : {}) }));
    await create(KetQuaDiemDanh, { attendanceSessionId: sessions[1]._id, studentId: danhSachNguoiDung[1]._id, method: "MANUAL", markedBy: danhSachNguoiDung[0]._id, note: "PRIVATE NOTE" });
    await create(KetQuaDiemDanh, { attendanceSessionId: sessions[0]._id, studentId: danhSachNguoiDung[2]._id, method: "QR", markedBy: danhSachNguoiDung[2]._id });
    assert.equal((await client().request("/api/student/overview")).status, 401);
    for (const actor of [giangVien, admin]) assert.equal((await actor.request("/api/student/overview")).status, 403);
    console.log("PASS: Chặn chưa đăng nhập và sai vai trò.");
    let result = await a.request(`/api/student/overview?studentId=${danhSachNguoiDung[2]._id}`);
    assert.equal(result.status, 200);
    assert.equal(result.data.student.id, String(danhSachNguoiDung[1]._id));
    assert.equal(result.data.student.studentClass.code, lopSinhVien.code);
    assert.equal(result.data.courses.length, 1);
    assert.equal(result.data.courses[0].id, String(danhSachHocPhan[0]._id));
    assert.deepEqual(result.data.summary, { courses: 1, open: 1, present: 1, absent: 1 });
    const rows = result.data.courses[0].sessions;
    assert.equal(rows.find((s) => s.id === String(sessions[0]._id)).result, "NOT_RECORDED");
    assert.equal(rows.find((s) => s.id === String(sessions[1]._id)).method, "MANUAL");
    assert.equal(rows.find((s) => s.id === String(sessions[2]._id)).result, "ABSENT");
    const serialized = JSON.stringify(result.data);
    for (const secret of ["passwordHash", "PRIVATE NOTE", String(danhSachNguoiDung[2]._id), String(danhSachHocPhan[1]._id), "markedBy", "authVersion"]) assert.ok(!serialized.includes(secret));
    console.log("PASS: Chỉ trả lớp và kết quả cá nhân, bỏ lớp ngừng hoạt động; không lộ dữ liệu người khác.");
    assert.deepEqual((await empty.request("/api/student/overview")).data.summary, { courses:0, open:0, present:0, absent:0 });
    assert.equal((await b.request("/api/student/overview")).data.courses[0].id, String(danhSachHocPhan[1]._id));
    console.log("PASS: Sinh viên khác và tài khoản chưa có lớp được tách riêng.");
    const path = `/api/attendance-sessions/${sessions[0]._id}/records`;
    const body = () => ({ token: createQrToken(String(sessions[0]._id)).token });
    assert.equal((await a.request(path, "POST", body)).status, 201);
    const repeat = await a.request(path, "POST", body);
    assert.equal(repeat.data.alreadyRecorded, true);
    assert.equal(await KetQuaDiemDanh.countDocuments({ attendanceSessionId: sessions[0]._id, studentId: danhSachNguoiDung[1]._id }), 1);
    // POST tạo bản ghi có ID riêng; ghi nhận để dọn chính xác.
    ids.KetQuaDiemDanh.push(...(await KetQuaDiemDanh.find({ attendanceSessionId: sessions[0]._id, studentId: danhSachNguoiDung[1]._id }).select("_id")).map((r) => r._id));
    result = await a.request("/api/student/overview");
    assert.deepEqual(result.data.summary, { courses:1, open:1, present:2, absent:1 });
    assert.equal(result.data.courses[0].sessions.find((s) => s.id === String(sessions[0]._id)).method, "QR");
    await DiemDanhSession.updateOne({ _id: sessions[0]._id }, { status: "CLOSED", closedAt: new Date() });
    assert.equal((await a.request("/api/student/overview")).data.summary.open, 0);
    console.log("PASS: Quét QR thật, quét lặp, lịch sử QR/thủ công và cập nhật đóng buổi.");
  } finally {
    try {
      for (const c of clients) await c.request("/api/auth/logout", "POST").catch(() => {});
      if (mongoose.connection.readyState === 1) {
        // Bao gồm bản ghi do API tạo kể cả khi assertion ngay sau POST bị lỗi.
        await KetQuaDiemDanh.deleteMany({ attendanceSessionId: { $in: ids.DiemDanhSession } });
        for (const model of [...models].reverse()) if (ids[model.modelName].length) await model.deleteMany({ _id: { $in: ids[model.modelName] } });
        if (baseline) assert.deepEqual(await snapshot(), baseline, "Dữ liệu gốc phải giữ nguyên sau khi dọn fixture.");
        console.log("PASS: Đã dọn dữ liệu thử; đối chiếu 6 collection, dữ liệu gốc giữ nguyên.");
      }
    } finally {
      await mongoose.disconnect();
    }
  }
}
main().catch((error) => { console.error("FAIL:", error.message); process.exitCode = 1; });
