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
const { createQrToken } = require("../services/qrTokenService");
const models = [NguoiDung, LopSinhVien, LopHocPhan, GhiDanh, DiemDanhSession, KetQuaDiemDanh];
const base = `http://localhost:${Number(process.env.PORT || 3000)}`;

function client() {
  let cookie = "", csrf = "";
  return { async request(path, method = "GET", body) {
    if (method !== "GET" && !csrf) await this.request("/api/auth/csrf-token");
    const response = await fetch(base + path, {
      method, headers: { Cookie: cookie, ...(method !== "GET" ? { "Content-Type": "application/json", "x-csrf-token": csrf } : {}) },
      body: method === "GET" ? undefined : JSON.stringify(typeof body === "function" ? body() : body || {}), signal: AbortSignal.timeout(15000),
    });
    for (const value of response.headers.getSetCookie()) if (value.startsWith("qr_attendance.sid=")) cookie = value.split(";")[0];
    const data = response.headers.get("content-type")?.includes("spreadsheetml")
      ? Buffer.from(await response.arrayBuffer()) : await response.json();
    if (data.csrfToken) csrf = data.csrfToken;
    return { status: response.status, data };
  } };
}

async function snapshot() {
  return Promise.all(models.map(async (model) => ({
    name: model.modelName, hash: crypto.createHash("sha256").update(JSON.stringify(await model.collection.find({}).sort({ _id: 1 }).toArray())).digest("hex"),
  })));
}

async function main() {
  const ids = Object.fromEntries(models.map((m) => [m.modelName, []])), clients = [];
  let baseline;
  async function create(model, fields) {
    const _id = new mongoose.Types.ObjectId(); ids[model.modelName].push(_id);
    return model.create({ _id, ...fields });
  }
  try {
    assert.equal((await fetch(base + "/api/health", { signal: AbortSignal.timeout(10000) })).status, 200);
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    baseline = await snapshot();
    const tag = crypto.randomBytes(6).toString("hex"), password = crypto.randomBytes(12).toString("hex");
    const passwordHash = await bcrypt.hash(password, 10);
    const classes = [];
    for (const code of ["A", "B", "C", "D", "E"]) classes.push(await create(LopSinhVien, { code: `TEST-HISTORY-${code}-${tag}`, name: "Lớp thử lịch sử " + code }));
    const danhSachNguoiDung = [];
    for (let i = 0; i < 7; i++) {
      const role = i < 2 ? "LECTURER" : "STUDENT";
      const nguoiDung = await create(NguoiDung, { fullName: "TEST lịch sử " + i, email: `history-${tag}-${i}@example.com`, role, passwordHash,
        ...(i < 2 ? {} : { studentCode: BigInt(`0x${new mongoose.Types.ObjectId()}`).toString(), studentClassId: classes[i - 2]._id }) });
      danhSachNguoiDung.push(nguoiDung); const c = client(); clients.push(c);
      assert.equal((await c.request("/api/auth/login", "POST", { email: nguoiDung.email, password })).status, 200);
    }
    const [teacher, otherTeacher, a, b, c, d, e] = clients;
    const hocPhanChon = await create(LopHocPhan, { name: "TEST nhóm " + tag, subjectName: "TEST lịch sử", semester: "TEST HK1", lecturerId: danhSachNguoiDung[0]._id });
    // Giữ một ghi danh và một buổi thuộc định dạng cũ để kiểm tra tương thích.
    await create(GhiDanh, { courseSectionId: hocPhanChon._id, studentId: danhSachNguoiDung[2]._id, addedBy: danhSachNguoiDung[0]._id });
    const legacy = await create(DiemDanhSession, { courseSectionId: hocPhanChon._id, title: "TEST buổi cũ", createdBy: danhSachNguoiDung[0]._id, status: "CLOSED", openedAt: new Date(Date.now() - 86400000), closedAt: new Date(Date.now() - 80000000) });
    const path = `/api/course-sections/${hocPhanChon._id}`;
    const importClass = (index, extra = {}) => teacher.request(path + "/students/import", "POST", { studentClassId: String(classes[index]._id), ...extra });
    const open = async (title) => {
      const result = await teacher.request(path + "/attendance-sessions", "POST", { title });
      assert.equal(result.status, 201); return result.data.attendanceSession.id;
    };
    const danhSachDiemDanh = async (id) => {
      const result = await teacher.request(`${path}/attendance-sessions/${id}/records`); assert.equal(result.status, 200); return result.data;
    };
    const close = (id) => teacher.request(`${path}/attendance-sessions/${id}/close`, "PATCH", {});
    const scan = (actor, id) => actor.request(`/api/attendance-sessions/${id}/records`, "POST", () => ({ token: createQrToken(id).token }));
    const manual = (id, studentId) => teacher.request(`${path}/attendance-sessions/${id}/records/manual`, "POST", { studentId: String(studentId), note: "Lý do kiểm thử" });
    const s1 = await open("TEST buổi 1");
    assert.equal((await danhSachDiemDanh(s1)).attendanceSession.historyMode, "SNAPSHOT");
    assert.equal((await danhSachDiemDanh(s1)).summary.totalStudents, 1);
    assert.equal((await otherTeacher.request(path + "/students/import", "POST", { studentClassId: String(classes[1]._id) })).status, 404);
    assert.equal((await a.request(path + "/students/import", "POST", { studentClassId: String(classes[1]._id) })).status, 403);
    console.log("PASS 1: Chốt danh sách khi mở buổi; giữ phân quyền học phần.");

    let result = await importClass(1);
    assert.equal(result.status, 200); assert.equal(result.data.attendanceAppliesFrom, "NEXT_SESSION");
    assert.equal(result.data.addedCount, 1); assert.equal(result.data.openSessionAddedCount, 0);
    assert.equal((await danhSachDiemDanh(s1)).summary.totalStudents, 1);
    assert.equal((await danhSachDiemDanh(String(legacy._id))).summary.totalStudents, 1);
    assert.equal((await scan(b, s1)).status, 403); assert.equal((await manual(s1, danhSachNguoiDung[3]._id)).status, 403);
    result = await b.request("/api/student/overview");
    assert.equal(result.data.courses[0].sessions.length, 0);
    assert.equal(result.data.courses[0].hasPendingOpenSession, true);
    assert.deepEqual(result.data.summary, { courses: 1, open: 0, present: 0, absent: 0 });
    console.log("PASS 2: Mặc định từ buổi sau; QR/thủ công bị chặn, không tính vắng buổi trước.");

    assert.equal((await importClass(1)).data.addedCount, 0);
    result = await importClass(1, { includeInOpenSession: true, openSessionId: s1 });
    assert.equal(result.data.addedCount, 0); assert.equal(result.data.openSessionAddedCount, 1);
    assert.equal((await importClass(1, { includeInOpenSession: true, openSessionId: s1 })).data.openSessionAddedCount, 0);
    assert.equal((await danhSachDiemDanh(s1)).summary.totalStudents, 2);
    assert.equal((await scan(b, s1)).status, 201);
    const first = (await b.request("/api/student/overview")).data.courses[0].sessions[0];
    result = await scan(b, s1); assert.equal(result.data.alreadyRecorded, true);
    assert.equal(new Date(result.data.attendanceRecord.attendedAt).toISOString(), new Date(first.attendedAt).toISOString());
    console.log("PASS 3: Chọn bổ sung buổi đang mở sau khi đã ghi danh; nhập lặp không trùng và quét đúng.");

    assert.equal((await importClass(2, { includeInOpenSession: "true", openSessionId: s1 })).status, 400);
    assert.equal((await importClass(2, { includeInOpenSession: true })).status, 400);
    assert.equal(await GhiDanh.countDocuments({ courseSectionId: hocPhanChon._id, studentId: danhSachNguoiDung[4]._id }), 0);
    assert.equal((await close(s1)).status, 200);
    assert.equal((await importClass(2, { includeInOpenSession: true, openSessionId: s1 })).status, 409);
    assert.equal(await GhiDanh.countDocuments({ courseSectionId: hocPhanChon._id, studentId: danhSachNguoiDung[4]._id }), 0);
    await importClass(2);
    assert.equal((await danhSachDiemDanh(s1)).summary.totalStudents, 2);
    assert.equal((await manual(s1, danhSachNguoiDung[4]._id)).status, 403);
    assert.equal((await c.request("/api/student/overview")).data.courses[0].sessions.length, 0);
    console.log("PASS 4: Buổi đóng/ID cũ/lựa chọn sai bị chặn trước khi ghi danh; thêm muộn không đổi buổi đóng.");

    const frozenName = danhSachNguoiDung[2].fullName, frozenClass = classes[0].code;
    await NguoiDung.updateOne({ _id: danhSachNguoiDung[2]._id }, { fullName: "TEST tên đã sửa", studentClassId: classes[2]._id, isActive: false });
    let row = (await danhSachDiemDanh(s1)).students.find((s) => s.studentId === String(danhSachNguoiDung[2]._id));
    assert.equal(row.fullName, frozenName); assert.equal(row.studentClassCode, frozenClass); assert.equal(row.isActive, false);
    const s2 = await open("TEST buổi 2");
    assert.equal((await danhSachDiemDanh(s2)).summary.totalStudents, 3);
    row = (await danhSachDiemDanh(s2)).students.find((s) => s.studentId === String(danhSachNguoiDung[2]._id));
    assert.equal(row.fullName, "TEST tên đã sửa"); assert.equal(row.studentClassCode, classes[2].code);
    await NguoiDung.updateOne({ _id: danhSachNguoiDung[2]._id }, { isActive: true });
    assert.equal((await scan(c, s2)).status, 201);
    assert.equal((await manual(s2, danhSachNguoiDung[2]._id)).status, 201);
    assert.equal((await danhSachDiemDanh(s1)).summary.totalStudents, 2);
    console.log("PASS 5: Tên/lớp của buổi cũ giữ nguyên khi sửa hồ sơ; khóa không xóa danh sách, buổi mới nhận đúng người.");

    const exported = await teacher.request(`${path}/attendance-sessions/${s1}/export.xlsx`);
    assert.equal(exported.status, 200);
    const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(exported.data);
    const sheet = workbook.worksheets[0];
    const row12Name = `${sheet.getCell("C12").value || ""} ${sheet.getCell("D12").value || ""}`.trim();
    const row13Name = `${sheet.getCell("C13").value || ""} ${sheet.getCell("D13").value || ""}`.trim();
    assert.equal(row12Name === frozenName || row13Name === frozenName, true);
    const bodyValues = workbook.worksheets[0].getSheetValues().flat().join(" ");
    assert.ok(bodyValues.includes(frozenClass)); assert.ok(!bodyValues.includes(danhSachNguoiDung[4].studentCode));
    console.log("PASS 6: Excel dùng cùng danh sách buổi, không thêm người tham gia muộn.");

    const race = await Promise.all([close(s2), importClass(3, { includeInOpenSession: true, openSessionId: s2 })]);
    assert.equal(race[0].status, 200); assert.ok([200,409].includes(race[1].status));
    const joined = (await danhSachDiemDanh(s2)).students.some((s) => s.studentId === String(danhSachNguoiDung[5]._id));
    assert.equal(joined, race[1].status === 200);
    assert.equal(await GhiDanh.countDocuments({ courseSectionId: hocPhanChon._id, studentId: danhSachNguoiDung[5]._id }), joined ? 1 : 0);
    console.log("PASS 7: Đóng buổi đồng thời với bổ sung được xử lý nhất quán.");

    const racingOpen = await Promise.all([open("TEST buổi 3"), importClass(4)]);
    const s3 = racingOpen[0]; assert.equal(racingOpen[1].status, 200);
    const eIncluded = (await danhSachDiemDanh(s3)).students.some((s) => s.studentId === String(danhSachNguoiDung[6]._id));
    const eOverview = (await e.request("/api/student/overview")).data;
    assert.equal(eOverview.courses[0].sessions.some((s) => s.id === s3), eIncluded);
    assert.equal((await scan(e, s3)).status, eIncluded ? 201 : 403);
    const oldStored = await DiemDanhSession.findById(legacy._id).lean();
    assert.equal(oldStored.rosterVersion, undefined); assert.equal(oldStored.participants, undefined);
    console.log("PASS 8: Mở buổi/ghi danh đồng thời nhất quán; không tự migration buổi cũ.");

    const oldCourse = await create(LopHocPhan, { name: "TEST học phần cũ " + tag, subjectName: "TEST tương thích", semester: "TEST", lecturerId: danhSachNguoiDung[0]._id });
    await create(GhiDanh, { courseSectionId: oldCourse._id, studentId: danhSachNguoiDung[2]._id, addedBy: danhSachNguoiDung[0]._id });
    const oldOpen = await create(DiemDanhSession, { courseSectionId: oldCourse._id, title: "TEST buổi đang mở kiểu cũ", createdBy: danhSachNguoiDung[0]._id });
    const oldPath = `/api/course-sections/${oldCourse._id}`;
    assert.equal((await teacher.request(oldPath + "/students/import", "POST", { studentClassId: String(classes[1]._id) })).status, 200);
    assert.equal((await scan(b, String(oldOpen._id))).status, 403);
    assert.equal((await DiemDanhSession.findById(oldOpen._id).lean()).rosterVersion, undefined);
    result = await teacher.request(oldPath + "/students/import", "POST", { studentClassId: String(classes[1]._id), includeInOpenSession: true, openSessionId: String(oldOpen._id) });
    assert.equal(result.status, 200); assert.equal(result.data.openSessionAddedCount, 1);
    assert.equal((await DiemDanhSession.findById(oldOpen._id).lean()).rosterVersion, 1);
    assert.equal((await scan(b, String(oldOpen._id))).status, 201);
    console.log("PASS 9: Buổi đang mở kiểu cũ chỉ chốt danh sách khi GV chủ động bổ sung; mặc định vẫn từ buổi sau.");

    const individualCourse = await create(LopHocPhan, { name: "TEST thêm lẻ " + tag, subjectName: "CNPM", semester: "TEST", lecturerId: danhSachNguoiDung[0]._id });
    const individualPath = `/api/course-sections/${individualCourse._id}`;
    const add = (studentIds, extra = {}) => teacher.request(individualPath + "/students", "POST", { studentIds: studentIds.map(String), ...extra });
    const individualRoster = async (id) => (await teacher.request(`${individualPath}/attendance-sessions/${id}/records`)).data;
    await NguoiDung.updateOne({ _id: danhSachNguoiDung[3]._id }, { fullName: "Nguyễn Đặng Hồng " + tag });
    const searchPath = individualPath + "/students/search?q=";
    result = await teacher.request(searchPath + encodeURIComponent("nguyen dang hong " + tag));
    assert.equal(result.status, 200); assert.equal(result.data.students.length, 1);
    assert.equal(result.data.students[0].id, String(danhSachNguoiDung[3]._id));
    assert.equal(result.data.students[0].studentClassCode, classes[1].code);
    assert.equal(result.data.students[0].alreadyEnrolled, false);
    assert.deepEqual(Object.keys(result.data.students[0]).sort(), ["id", "fullName", "studentCode", "studentClassCode", "alreadyEnrolled"].sort());
    assert.equal((await teacher.request(searchPath + danhSachNguoiDung[3].studentCode)).data.students[0].id, String(danhSachNguoiDung[3]._id));
    assert.equal((await teacher.request(searchPath + encodeURIComponent(".*["))).data.students.length, 0);
    assert.equal((await teacher.request(searchPath + "a")).status, 400);
    assert.equal((await teacher.request(searchPath + "xx&q=yy")).status, 400);
    assert.equal((await otherTeacher.request(searchPath + tag)).status, 404);
    assert.equal((await a.request(searchPath + tag)).status, 403);
    assert.equal((await client().request(searchPath + tag)).status, 401);
    assert.equal((await teacher.request(searchPath + encodeURIComponent(danhSachNguoiDung[0].fullName))).data.students.some((s) => s.id === String(danhSachNguoiDung[0]._id)), false);
    console.log("PASS 10: Tìm thêm lẻ theo MSSV/tên không dấu, hiện lớp gốc, không lộ dữ liệu tài khoản và giữ phân quyền.");

    result = await add([danhSachNguoiDung[2]._id]); assert.equal(result.status, 200); assert.equal(result.data.addedCount, 1);
    const createIndividualSession = async (title) => {
      const response = await teacher.request(individualPath + "/attendance-sessions", "POST", { title });
      assert.equal(response.status, 201); return response.data.attendanceSession.id;
    };
    const oldIndividual = await createIndividualSession("TEST lẻ buổi đã đóng");
    await teacher.request(`${individualPath}/attendance-sessions/${oldIndividual}/close`, "PATCH", {});
    const currentIndividual = await createIndividualSession("TEST lẻ buổi đang mở");
    result = await add([danhSachNguoiDung[3]._id, danhSachNguoiDung[3]._id]);
    assert.equal(result.status, 200); assert.equal(result.data.totalStudents, 1); assert.equal(result.data.addedCount, 1);
    assert.equal(result.data.attendanceAppliesFrom, "NEXT_SESSION");
    assert.equal((await individualRoster(currentIndividual)).summary.totalStudents, 1);
    assert.equal((await individualRoster(oldIndividual)).summary.totalStudents, 1);
    assert.equal((await scan(b, currentIndividual)).status, 403);
    const bCourse = (await b.request("/api/student/overview")).data.courses.find((item) => item.id === String(individualCourse._id));
    assert.equal(bCourse.sessions.length, 0); assert.equal(bCourse.hasPendingOpenSession, true);
    assert.equal((await add([danhSachNguoiDung[3]._id])).data.addedCount, 0);
    assert.equal((await teacher.request(searchPath + danhSachNguoiDung[3].studentCode)).data.students[0].alreadyEnrolled, true);
    result = await add([danhSachNguoiDung[3]._id, danhSachNguoiDung[4]._id], { includeInOpenSession: true, openSessionId: currentIndividual });
    assert.equal(result.status, 200); assert.equal(result.data.addedCount, 1); assert.equal(result.data.openSessionAddedCount, 2);
    assert.equal((await individualRoster(currentIndividual)).summary.totalStudents, 3);
    assert.equal((await individualRoster(oldIndividual)).summary.totalStudents, 1);
    assert.equal((await scan(b, currentIndividual)).status, 201);
    assert.equal((await add([danhSachNguoiDung[3]._id], { includeInOpenSession: true, openSessionId: currentIndividual })).data.openSessionAddedCount, 0);
    assert.equal(String((await NguoiDung.findById(danhSachNguoiDung[3]._id).lean()).studentClassId), String(classes[1]._id));
    console.log("PASS 11: Thêm lẻ mặc định từ buổi sau, học ghép giữ lớp gốc; bổ sung người cũ/mới vào đúng buổi, không trùng/không sửa buổi đóng.");

    for (const studentIds of [[], ["invalid"], Array(51).fill(String(danhSachNguoiDung[5]._id)), [danhSachNguoiDung[5]._id, danhSachNguoiDung[0]._id], [danhSachNguoiDung[5]._id, new mongoose.Types.ObjectId()]]) {
      assert.equal((await add(studentIds)).status, 400);
    }
    await NguoiDung.updateOne({ _id: danhSachNguoiDung[6]._id }, { isActive: false });
    assert.equal((await teacher.request(searchPath + danhSachNguoiDung[6].studentCode)).data.students.length, 0);
    assert.equal((await add([danhSachNguoiDung[5]._id, danhSachNguoiDung[6]._id])).status, 400);
    await NguoiDung.updateOne({ _id: danhSachNguoiDung[6]._id }, { isActive: true });
    assert.equal((await add([danhSachNguoiDung[5]._id], { includeInOpenSession: "true" })).status, 400);
    assert.equal((await add([danhSachNguoiDung[5]._id], { includeInOpenSession: true })).status, 400);
    assert.equal((await add([danhSachNguoiDung[5]._id], { includeInOpenSession: true, openSessionId: s3 })).status, 409);
    assert.equal((await otherTeacher.request(individualPath + "/students", "POST", { studentIds: [String(danhSachNguoiDung[5]._id)] })).status, 404);
    assert.equal((await a.request(individualPath + "/students", "POST", { studentIds: [String(danhSachNguoiDung[5]._id)] })).status, 403);
    await teacher.request(`${individualPath}/attendance-sessions/${currentIndividual}/close`, "PATCH", {});
    assert.equal((await add([danhSachNguoiDung[5]._id], { includeInOpenSession: true, openSessionId: currentIndividual })).status, 409);
    assert.equal(await GhiDanh.countDocuments({ courseSectionId: individualCourse._id, studentId: danhSachNguoiDung[5]._id }), 0);
    const nextIndividual = await createIndividualSession("TEST lẻ buổi kế tiếp");
    assert.equal((await individualRoster(nextIndividual)).summary.totalStudents, 3);
    console.log("PASS 12: Chặn dữ liệu sai/tài khoản khóa/GV/ID không tồn tại/buổi đóng trước khi ghi danh; buổi sau đủ danh sách.");
  } finally {
    try {
      for (const actor of clients) await actor.request("/api/auth/logout", "POST").catch(() => {});
      if (mongoose.connection.readyState === 1) {
        const sessions = await DiemDanhSession.find({ courseSectionId: { $in: ids.LopHocPhan } }).select("_id").lean();
        await KetQuaDiemDanh.deleteMany({ attendanceSessionId: { $in: sessions.map((s) => s._id) } });
        await DiemDanhSession.deleteMany({ courseSectionId: { $in: ids.LopHocPhan } });
        await GhiDanh.deleteMany({ courseSectionId: { $in: ids.LopHocPhan } });
        for (const model of [...models].reverse()) if (ids[model.modelName].length) await model.deleteMany({ _id: { $in: ids[model.modelName] } });
        if (baseline) assert.deepEqual(await snapshot(), baseline, "Dữ liệu có trước kiểm thử phải giữ nguyên.");
        console.log("PASS: Dọn fixture và đối chiếu 6 collection nghiệp vụ, dữ liệu gốc giữ nguyên.");
      }
    } finally { await mongoose.disconnect(); }
  }
}
main().catch((error) => { console.error("FAIL:", error.message, error.cause?.code || ""); process.exitCode = 1; });
