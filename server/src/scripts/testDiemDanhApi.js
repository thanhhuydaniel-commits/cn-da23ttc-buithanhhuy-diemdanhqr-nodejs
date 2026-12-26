const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { setTimeout: wait } = require("node:timers/promises");

const NguoiDung = require("../models/NguoiDung");
const LopHocPhan = require("../models/LopHocPhan");
const GhiDanh = require("../models/GhiDanh");
const DiemDanhSession = require("../models/DiemDanhSession");
const KetQuaDiemDanh = require("../models/KetQuaDiemDanh");
const KhoaThietBiSession = require("../models/KhoaThietBiSession");
const { createQrToken } = require("../services/qrTokenService");

const baseUrl = "http://localhost:" + Number(process.env.PORT || 3000);

// Mỗi client giữ cookie riêng (gồm cả cookie phiên và cookie thiết bị).
function createClient() {
  const cookies = new Map();
  let csrfToken = "";

  async function request(path, method = "GET", body) {
    if (method !== "GET" && !csrfToken) {
      const csrf = await request("/api/auth/csrf-token");
      assert.equal(csrf.status, 200);
      csrfToken = csrf.data.csrfToken;
    }

    const headers = {};
    if (cookies.size > 0) {
      headers.Cookie = Array.from(cookies.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
    }

    let payload;
    if (method !== "GET") {
      headers["Content-Type"] = "application/json";
      headers["x-csrf-token"] = csrfToken;
      payload = JSON.stringify(typeof body === "function" ? await body() : (body || {}));
    }

    const response = await fetch(baseUrl + path, { method, headers, body: payload, signal: AbortSignal.timeout(10000) });
    for (const value of response.headers.getSetCookie()) {
      const pair = value.split(";")[0];
      const eqIdx = pair.indexOf("=");
      if (eqIdx === -1) continue;
      const name = pair.slice(0, eqIdx).trim();
      const val = pair.slice(eqIdx + 1);
      if (val === "") cookies.delete(name);
      else cookies.set(name, val);
    }

    const data = await response.json();
    if (path === "/api/auth/logout" && response.ok) csrfToken = "";
    else if (data.csrfToken) csrfToken = data.csrfToken;
    return { status: response.status, data };
  }

  return { request };
}

async function main() {
  const clients = [];
  const userIds = [];
  let hocPhan, session;

  try {
    const health = await fetch(baseUrl + "/api/health", { signal: AbortSignal.timeout(10000) });
    assert.equal(health.status, 200, "Backend chưa hoạt động.");

    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    await Promise.all([NguoiDung, LopHocPhan, GhiDanh, DiemDanhSession, KetQuaDiemDanh, KhoaThietBiSession].map((m) => m.init()));

    const tag = crypto.randomBytes(6).toString("hex");
    const password = crypto.randomBytes(16).toString("hex");
    const passwordHash = await bcrypt.hash(password, 12);
    const danhSachNguoiDung = [];

    // Tạo một giảng viên và ba sinh viên thử.
    for (let index = 0; index < 4; index += 1) {
      const id = new mongoose.Types.ObjectId();
      const nguoiDung = await NguoiDung.create({
        _id: id,
        fullName: "TEST điểm danh " + index,
        email: `attendance-test-${tag}-${index}@example.com`,
        passwordHash,
        role: index === 0 ? "LECTURER" : "STUDENT",
        ...(index === 0 ? {} : { studentCode: BigInt("0x" + id.toString()).toString() }),
      });
      danhSachNguoiDung.push(nguoiDung);
      userIds.push(nguoiDung._id);
    }

    hocPhan = await LopHocPhan.create({ name: "TEST API điểm danh " + tag, subjectName: "TEST", semester: "TEST", lecturerId: danhSachNguoiDung[0]._id });
    session = await DiemDanhSession.create({ courseSectionId: hocPhan._id, title: "TEST API", createdBy: danhSachNguoiDung[0]._id });
    await GhiDanh.create([
      { courseSectionId: hocPhan._id, studentId: danhSachNguoiDung[1]._id, addedBy: danhSachNguoiDung[0]._id },
      { courseSectionId: hocPhan._id, studentId: danhSachNguoiDung[2]._id, addedBy: danhSachNguoiDung[0]._id },
    ]);

    for (const nguoiDung of danhSachNguoiDung) {
      const client = createClient();
      clients.push(client);
      assert.equal((await client.request("/api/auth/login", "POST", { email: nguoiDung.email, password })).status, 200, "Đăng nhập tài khoản thử thất bại.");
    }

    const [giangVien, studentA, studentB, outsider] = clients;
    const id = session._id.toString();
    const path = `/api/attendance-sessions/${id}/records`;
    const loginAs = async (client, user) => {
      assert.equal((await client.request("/api/auth/login", "POST", { email: user.email, password })).status, 200);
    };

    async function freshBody() {
      const remaining = 5000 - (Date.now() % 5000);
      if (remaining < 1000) await wait(remaining + 20);
      return { token: createQrToken(id).token };
    }

    assert.equal((await createClient().request(path, "POST", freshBody)).status, 401);
    console.log("PASS 1: Chặn người chưa đăng nhập.");

    assert.equal((await giangVien.request(path, "POST", freshBody)).status, 403);
    console.log("PASS 2: Giảng viên không dùng API điểm danh sinh viên.");

    assert.equal((await outsider.request(path, "POST", freshBody)).status, 403);
    console.log("PASS 3: Chặn sinh viên không thuộc lớp.");

    let result = await studentA.request(path, "POST", { token: createQrToken(id, Date.now() - 10000).token });
    assert.equal(result.status, 400); assert.equal(result.data.code, "EXPIRED_TOKEN");
    console.log("PASS 4: Chặn QR hết hạn.");

    const original = createQrToken(id).token;
    result = await studentA.request(path, "POST", { token: original.slice(0, -1) + (original.endsWith("0") ? "1" : "0") });
    assert.equal(result.status, 400); assert.equal(result.data.code, "INVALID_TOKEN");
    console.log("PASS 5: Chặn QR bị sửa.");

    const attempts = await Promise.all(
      Array.from({ length: 3 }, () =>
        studentA.request(path, "POST", async () => ({
          ...(await freshBody()),
          // Thử gửi ID người khác. Server phải lấy sinh viên từ tài khoản đăng nhập.
          studentId: danhSachNguoiDung[3]._id.toString(),
        }))
      )
    );
    assert.deepEqual(attempts.map((item) => item.status).sort(), [200, 200, 201]);
    for (const item of attempts) assert.equal(item.data.attendanceRecord.studentId, danhSachNguoiDung[1]._id.toString());
    console.log("PASS 6: Ba request đồng thời chỉ ghi một lần, đúng sinh viên.");

    // SV A đăng xuất rồi đăng nhập SV B trên cùng trình duyệt (giữ nguyên qr_device.id).
    assert.equal((await studentA.request("/api/auth/logout", "POST")).status, 200);
    await loginAs(studentA, danhSachNguoiDung[2]);
    result = await studentA.request(path, "POST", freshBody);
    assert.equal(result.status, 403); assert.equal(result.data.code, "DEVICE_ALREADY_USED_FOR_SESSION");
    console.log("PASS 6b: Chặn SV A đăng xuất để đăng nhập SV B quét QR hộ trên cùng trình duyệt.");

    // Đăng nhập lại SV A trên thiết bị của A và SV B trên thiết bị riêng của B.
    await studentA.request("/api/auth/logout", "POST");
    await loginAs(studentA, danhSachNguoiDung[1]);
    await loginAs(studentB, danhSachNguoiDung[2]);
    assert.equal((await studentB.request(path, "POST", freshBody)).status, 201);
    console.log("PASS 7: Sinh viên khác vẫn điểm danh được cùng phiên.");

    result = await studentA.request(path, "POST", { token: createQrToken(new mongoose.Types.ObjectId().toString()).token });
    assert.equal(result.status, 400); assert.equal(result.data.code, "INVALID_TOKEN");
    console.log("PASS 8: QR của phiên khác bị từ chối.");

    // Thêm sinh viên thứ ba để thử gửi cùng lúc đóng phiên.
    await GhiDanh.create({ courseSectionId: hocPhan._id, studentId: danhSachNguoiDung[3]._id, addedBy: danhSachNguoiDung[0]._id });
    const [racingRecord, closed] = await Promise.all([
      outsider.request(path, "POST", freshBody),
      giangVien.request(`/api/course-sections/${hocPhan._id}/attendance-sessions/${id}/close`, "PATCH"),
    ]);
    assert.equal(closed.status, 200);
    assert.ok([201, 409].includes(racingRecord.status));

    const storedSession = await DiemDanhSession.findById(session._id).lean();
    const racingRow = await KetQuaDiemDanh.findOne({ attendanceSessionId: session._id, studentId: danhSachNguoiDung[3]._id }).lean();
    if (racingRecord.status === 201) assert.ok(racingRow.attendedAt <= storedSession.closedAt);
    else assert.equal(racingRow, null);
    console.log("PASS 9: Điểm danh và đóng phiên được xử lý theo thứ tự.");

    assert.equal((await studentA.request(path, "POST", freshBody)).status, 409);
    assert.equal(await KetQuaDiemDanh.countDocuments({ attendanceSessionId: session._id }), racingRecord.status === 201 ? 3 : 2);
    console.log("PASS 10: Phiên đã đóng bị chặn, số bản ghi trong DB đúng.");
    console.log("ĐẠT: API điểm danh sinh viên vượt qua 10 kiểm thử.");
  } catch (error) {
    console.error("Chi tiết:", error.message);
    console.error("Nguyên nhân:", error.cause?.code || error.cause?.message || "Không có");
    console.error("Kiểm thử thất bại:", error.name === "AssertionError" ? error.message : error.name, error.code || "");
    process.exitCode = 1;
  } finally {
    try {
      for (const client of clients) await client.request("/api/auth/logout", "POST").catch(() => {});
      if (mongoose.connection.readyState === 1) {
        if (session) {
          await KhoaThietBiSession.deleteMany({ attendanceSessionId: session._id });
          await KetQuaDiemDanh.deleteMany({ attendanceSessionId: session._id });
          await DiemDanhSession.deleteOne({ _id: session._id });
        }
        if (hocPhan) {
          await GhiDanh.deleteMany({ courseSectionId: hocPhan._id });
          await LopHocPhan.deleteOne({ _id: hocPhan._id });
        }
        if (userIds.length) await NguoiDung.deleteMany({ _id: { $in: userIds } });
        console.log("Đã dọn tài khoản, lớp, phiên và bản ghi kiểm thử.");
      }
    } catch (error) {
      console.error("Lỗi dọn dữ liệu kiểm thử:", error.name);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
    }
  }
}

main();