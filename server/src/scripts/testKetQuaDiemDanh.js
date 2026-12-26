const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const KetQuaDiemDanh = require("../models/KetQuaDiemDanh");

async function main() {
  let connection, TestRecord;
  // Collection riêng, tên mới ở mỗi lần chạy.
  const collectionName = "testAttendanceRecords_" + randomUUID().replaceAll("-", "");

  try {
    if (!process.env.MONGODB_URI) throw new Error("Thiếu MONGODB_URI");
    connection = await mongoose.createConnection(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      autoIndex: true,
    }).asPromise();

    // Dùng đúng schema của ứng dụng, lưu vào collection thử.
    TestRecord = connection.model("AttendanceRecordTest", KetQuaDiemDanh.schema.clone(), collectionName);
    await TestRecord.init();

    // ID giả chỉ dùng trong collection kiểm thử.
    const [sessionA, sessionB, studentA, studentB] = Array.from({ length: 4 }, () => new mongoose.Types.ObjectId());
    const firstRecord = { attendanceSessionId: sessionA, studentId: studentA, method: "QR", markedBy: studentA };

    await TestRecord.create(firstRecord);
    console.log("PASS 1: Ghi nhận lần đầu thành công.");

    await assert.rejects(
      () => TestRecord.create(firstRecord),
      (error) => error.code === 11000 && error.keyPattern?.attendanceSessionId === 1 && error.keyPattern?.studentId === 1
    );
    console.log("PASS 2: Chặn cùng sinh viên điểm danh trùng phiên.");

    await TestRecord.create({ ...firstRecord, attendanceSessionId: sessionB });
    console.log("PASS 3: Cho sinh viên điểm danh ở phiên khác.");

    await TestRecord.create({ ...firstRecord, studentId: studentB, markedBy: studentB });
    console.log("PASS 4: Cho sinh viên khác điểm danh cùng phiên.");

    assert.equal(await TestRecord.countDocuments(), 3);
    console.log("ĐẠT: Có đúng 3 bản ghi, không có bản ghi trùng.");
  } catch (error) {
    console.error("Kiểm thử thất bại:", error.name, error.code || "");
    process.exitCode = 1;
  } finally {
    if (TestRecord) {
      try {
        await TestRecord.collection.drop();
        console.log("Đã xóa collection kiểm thử.");
      } catch (error) {
        if (error.code !== 26) {
          console.error("Không xóa được collection kiểm thử:", collectionName, error.name);
          process.exitCode = 1;
        }
      }
    }
    if (connection) {
      try { await connection.close(); }
      catch (error) { console.error("Không đóng được kết nối kiểm thử:", error.name); process.exitCode = 1; }
    }
  }
}

main();