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
const MonHoc = require("../models/MonHoc");
const Nganh = require("../models/Nganh");
const { createQrToken } = require("../services/qrTokenService");
const models = [NguoiDung, LopSinhVien, LopHocPhan, GhiDanh, DiemDanhSession, KetQuaDiemDanh, MonHoc, Nganh];
const base = "http://localhost:" + Number(process.env.PORT || 3000);
const clients = [];
function client() {
  let cookie = "", csrf = "";
  const api = { async request(path, method = "GET", body, omitCsrf = false) {
    if (method !== "GET" && !csrf && !omitCsrf) await api.request("/api/auth/csrf-token");
    const response = await fetch(base + path, {
      method, headers: { Cookie: cookie, ...(method !== "GET" ? { "Content-Type": "application/json", ...(!omitCsrf ? { "x-csrf-token": csrf } : {}) } : {}) },
      body: method === "GET" ? undefined : JSON.stringify(body || {}), signal: AbortSignal.timeout(15000),
    });
    for (const value of response.headers.getSetCookie()) if (value.startsWith("qr_attendance.sid=")) cookie = value.split(";")[0];
    const data = await response.json(); if (data.csrfToken) csrf = data.csrfToken;
    return { status: response.status, data };
  }};
  clients.push(api); return api;
}
async function snapshot() {
  return Promise.all(models.map(async (model) => ({
    name: model.modelName, hash: crypto.createHash("sha256").update(JSON.stringify(await model.collection.find({}).sort({ _id: 1 }).toArray())).digest("hex"),
  })));
}
async function main() {
  const ids = new Map(models.map((model) => [model, []]));
  let baseline;
  const create = async (model, data) => { const _id = new mongoose.Types.ObjectId(); ids.get(model).push(_id); return model.create({ _id, ...data }); };
  const capture = async (model, code) => { const item = await model.findOne({ code }).select("_id").lean(); if (item) ids.get(model).push(item._id); };
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    if (!/(?:test|demo)/i.test(mongoose.connection.name)) throw new Error("Bộ này chỉ chạy trên database có tên chứa test hoặc demo.");
    await Promise.all(models.map((model) => model.init())); baseline = await snapshot();
    const tag = crypto.randomBytes(5).toString("hex"), password = crypto.randomBytes(12).toString("hex"), passwordHash = await bcrypt.hash(password, 10);
    const cl = await create(LopSinhVien, { code: "TEST-" + tag, name: "Lớp kiểm thử danh mục" });
    const users = [];
    for (const [i, role] of ["ADMIN", "LECTURER", "STUDENT"].entries()) users.push(await create(NguoiDung, {
      fullName: "TEST danh mục " + i, email: "catalog-" + tag + "-" + i + "@example.test", role, passwordHash,
      ...(role === "STUDENT" ? { studentCode: BigInt("0x" + new mongoose.Types.ObjectId()).toString(), studentClassId: cl._id } : {}),
    }));
    const [admin, teacher, student] = [client(), client(), client()];
    for (const [i, actor] of [admin, teacher, student].entries()) assert.equal((await actor.request("/api/auth/login", "POST", { email: users[i].email, password })).status, 200);
    assert.equal((await client().request("/api/catalog")).status, 401);
    assert.equal((await student.request("/api/catalog")).status, 403);
    assert.equal((await teacher.request("/api/admin/subjects")).status, 403);
    assert.equal((await admin.request("/api/admin/subjects", "POST", {}, true)).status, 403);
    const original = (await admin.request("/api/admin/subjects")).data;
    assert.ok(original.subjects.length >= 84);
    assert.equal((await teacher.request("/api/catalog")).status, 200);
    assert.equal(await MonHoc.countDocuments({}), (await MonHoc.collection.find({}).toArray()).length);
    const afterRead = await snapshot();
    for (const model of [MonHoc, Nganh]) assert.equal(afterRead.find((x) => x.name === model.modelName).hash, baseline.find((x) => x.name === model.modelName).hash);
    console.log("PASS 1: Quyền, CSRF, danh mục nền và GET không tự seed dữ liệu.");

    const major = "test-" + tag;
    assert.equal((await teacher.request("/api/admin/majors", "POST", { code: major, name: "TEST ngành" })).status, 403);
    assert.equal((await admin.request("/api/admin/majors", "POST", { code: major, name: "TEST ngành " + tag })).status, 201); await capture(Nganh, major);
    assert.equal((await admin.request("/api/admin/majors", "POST", { code: major, name: "Trùng" })).status, 409);
    assert.equal((await admin.request("/api/admin/majors", "POST", { code: "all", name: "Sai" })).status, 400);
    let code;
    do { code = String(crypto.randomInt(100000, 999999)); } while (original.subjects.some((s) => s.code === code));
    const data = { code, name: "TEST môn " + tag, majorIds: ["cntt", major], credits: 3 };
    assert.equal((await admin.request("/api/admin/subjects", "POST", { ...data, majorIds: ["missing"] })).status, 400);
    assert.equal((await admin.request("/api/admin/subjects", "POST", { ...data, code: "123" })).status, 400);
    assert.equal((await admin.request("/api/admin/subjects", "POST", data)).status, 201); await capture(MonHoc, code);
    assert.equal((await admin.request("/api/admin/subjects", "POST", data)).status, 409);
    assert.equal((await admin.request("/api/admin/subjects", "POST", { ...data, code: "220057" })).status, 409);
    const live = (await teacher.request("/api/catalog")).data;
    assert.ok(live.majors.some((m) => m.id === major)); assert.deepEqual(live.subjects.find((s) => s.code === code).majorIds, ["cntt", major]);
    console.log("PASS 2: Thêm ngành/môn, đa ngành, kiểm tra mã và chặn trùng danh mục.");

    const courseData = { name: "Nhóm 01", subjectCode: code, subjectName: data.name, semester: "TEST HK1 " + tag };
    let result = await teacher.request("/api/course-sections", "POST", courseData); assert.equal(result.status, 201);
    const courseId = result.data.courseSection.id; ids.get(LopHocPhan).push(new mongoose.Types.ObjectId(courseId));
    assert.equal((await teacher.request("/api/course-sections/" + courseId + "/students", "POST", { studentIds: [String(users[2]._id)] })).status, 200);
    result = await teacher.request("/api/course-sections/" + courseId + "/attendance-sessions", "POST", { title: "TEST lịch sử " + tag }); assert.equal(result.status, 201);
    const sessionId = result.data.attendanceSession.id; ids.get(DiemDanhSession).push(new mongoose.Types.ObjectId(sessionId));
    result = await student.request("/api/attendance-sessions/" + sessionId + "/records", "POST", { token: createQrToken(sessionId).token }); assert.equal(result.status, 201);
    const before = {
      enrollment: await GhiDanh.findOne({ courseSectionId: courseId }).lean(),
      session: await DiemDanhSession.findById(sessionId).lean(),
      record: await KetQuaDiemDanh.findOne({ attendanceSessionId: sessionId }).lean(),
    };
    ids.get(GhiDanh).push(before.enrollment._id); ids.get(KetQuaDiemDanh).push(before.record._id);
    assert.equal((await admin.request("/api/admin/users/" + users[2]._id, "DELETE", { confirmationText: "xoa" })).status, 400);
    assert.equal((await teacher.request("/api/admin/users/" + users[2]._id, "DELETE", { confirmationText: "XÓA" })).status, 403);
    for (const user of users.slice(0, 2)) assert.equal((await admin.request("/api/admin/users/" + user._id, "DELETE", { confirmationText: "XÓA" })).status, 404);
    assert.equal((await admin.request("/api/admin/users/" + users[2]._id, "DELETE", { confirmationText: "XÓA" })).status, 200);
    assert.ok((await NguoiDung.findById(users[2]._id)).isDeleted);
    assert.equal((await admin.request("/api/admin/users?q=" + encodeURIComponent(users[2].email))).data.total, 0);
    assert.equal((await admin.request("/api/admin/users?status=deleted&q=" + encodeURIComponent(users[2].email))).data.total, 1);
    assert.equal((await student.request("/api/auth/me")).status, 401);
    assert.equal((await client().request("/api/auth/login", "POST", { email: users[2].email, password })).status, 403);
    assert.equal((await admin.request("/api/admin/users/" + users[2]._id + "/status", "PATCH", { isActive: true })).status, 404);
    assert.equal((await admin.request("/api/admin/users/" + users[2]._id, "PATCH", { fullName: "Sai", email: users[2].email })).status, 404);
    assert.equal((await admin.request("/api/admin/users/" + users[2]._id + "/reset-password", "POST", { newPassword: "NewTest2026!", confirmPassword: "NewTest2026!" })).status, 404);
    assert.deepEqual(await GhiDanh.findById(before.enrollment._id).lean(), before.enrollment);
    assert.deepEqual(await DiemDanhSession.findById(sessionId).lean(), before.session);
    assert.deepEqual(await KetQuaDiemDanh.findById(before.record._id).lean(), before.record);
    assert.equal((await teacher.request("/api/course-sections/" + courseId + "/attendance-sessions/" + sessionId + "/records")).status, 200);
    assert.equal((await admin.request("/api/admin/users/" + users[2]._id + "/restore", "POST", {})).status, 200);
    const restored = await NguoiDung.findById(users[2]._id); assert.equal(restored.isActive, false); assert.equal(restored.isDeleted, false);
    assert.equal((await admin.request("/api/admin/users/" + users[2]._id + "/status", "PATCH", { isActive: true })).status, 200);
    await student.request("/api/auth/csrf-token");
    assert.equal((await student.request("/api/auth/login", "POST", { email: users[2].email, password })).status, 200);
    assert.equal((await admin.request("/api/admin/users?status=bad")).status, 400);
    console.log("PASS 3: Xóa/khôi phục SV, thu hồi phiên, chặn mở khóa tắt và giữ nguyên ghi danh/buổi/kết quả.");

    const updatedName = data.name + " mới";
    assert.equal((await admin.request("/api/admin/subjects/" + code, "PATCH", { name: updatedName, expectedRevision: 1 })).status, 200);
    assert.equal((await LopHocPhan.findById(courseId)).subjectName, data.name);
    assert.equal((await teacher.request("/api/course-sections", "POST", { ...courseData, name: "Nhóm 02" })).status, 409);
    assert.equal((await admin.request("/api/admin/subjects/" + code, "PATCH", { isActive: false, expectedRevision: 1 })).status, 409);
    assert.equal((await admin.request("/api/admin/subjects/" + code, "PATCH", { isActive: false, expectedRevision: 2 })).status, 200);
    assert.ok(!(await teacher.request("/api/catalog")).data.subjects.some((s) => s.code === code));
    assert.equal((await teacher.request("/api/course-sections", "POST", { ...courseData, subjectName: updatedName, name: "Nhóm 02" })).status, 409);
    assert.equal((await teacher.request("/api/course-sections/" + courseId + "/attendance-sessions")).status, 200);
    assert.deepEqual(await KetQuaDiemDanh.findById(before.record._id).lean(), before.record);
    assert.equal((await admin.request("/api/admin/subjects/" + code, "PATCH", { isActive: true, expectedRevision: 3 })).status, 200);
    assert.ok((await teacher.request("/api/catalog")).data.subjects.some((s) => s.code === code));
    console.log("PASS 4: Sửa/ngừng/sử dụng lại môn, kiểm tra phiên bản, chặn API lách và giữ học phần cũ.");

    // Kiểm tra sửa môn nền chưa từng có override; không động bản ghi có sẵn.
    const baselineSubject = original.subjects.find((s) => s.code === "220057" && s.revision === 0);
    if (baselineSubject) {
      assert.equal((await admin.request("/api/admin/subjects/220057", "PATCH", { isActive: false, expectedRevision: 0 })).status, 200);
      await capture(MonHoc, "220057");
      const override = await MonHoc.findOne({ code: "220057" }).lean();
      assert.equal(override.name, baselineSubject.name);
      assert.deepEqual(override.periods.map((p) => ({ year: p.year, term: p.term })), baselineSubject.periods);
      assert.ok(!(await teacher.request("/api/catalog")).data.subjects.some((s) => s.code === "220057"));
    }
    console.log("PASS 5: Môn nền được quản lý bằng override MongoDB; không thay JSON hoặc mất tiến trình.");
  } finally {
    for (const actor of clients) await actor.request("/api/auth/logout", "POST", {}).catch(() => {});
    if (mongoose.connection.readyState === 1 && baseline) {
      for (const model of [...models].reverse()) await model.deleteMany({ _id: { $in: ids.get(model) } });
      assert.deepEqual(await snapshot(), baseline);
      console.log("PASS: Dọn fixture, đối chiếu đủ 8 collection trước/sau.");
    }
    await mongoose.disconnect();
  }
}
main().catch((error) => { console.error(error.name === "AssertionError" ? error.message : error.name); process.exitCode = 1; });

