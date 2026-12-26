const bcrypt = require("bcryptjs");
const NguoiDung = require("../models/NguoiDung");
const LopSinhVien = require("../models/LopSinhVien");

const { docExcelSinhVien, loiDuLieuNhap } = require("./docExcelSinhVien");
const { giuKhoaLopSinhVien, giuKhoaNhapMssv } = require("./khoaDiemDanhSession");

function summarize(rows) {
  return {
    total: rows.length,
    readyCount: rows.filter((row) => row.status === "READY").length,
    createdCount: rows.filter((row) => row.status === "CREATED").length,
    skippedCount: rows.filter((row) => row.status === "SKIPPED").length,
    errorCount: rows.filter((row) => row.status === "ERROR").length,
    classesToCreateCount: new Set(rows.filter((row) => row.status === "READY" && !row.studentClassId)
      .map((row) => row.studentClassCode)).size,
  };
}

// Không gửi ID lớp nội bộ phục vụ nhập liệu ra bảng xem trước.
function dongHienThi(rows) {
  return rows.map(({ studentClassId, account, duplicate, ...row }) => row);
}

async function lapKeHoachNhapSinhVien(excelRows) {
  const rows = excelRows.map((row) => ({
    ...row,
    email: row.studentCode ? `${row.studentCode}@st.tvu.edu.vn` : "",
  }));

  const validRows = rows.filter((row) => row.errors.length === 0);

  const codes = [...new Set(validRows.map((row) => row.studentCode))];
  const emails = [...new Set(validRows.map((row) => row.email))];
  const classCodes = [
    ...new Set(validRows.map((row) => row.studentClassCode)),
  ];

  const [classes, accounts] = await Promise.all([
    LopSinhVien.find({
      code: { $in: classCodes },
    }).select("_id code isActive closure.phase").lean(),

    NguoiDung.find({
      $or: [
        { role: "STUDENT", studentCode: { $in: codes } },
        { email: { $in: emails } },
      ],
    }).select("_id role studentCode email isActive isDeleted").lean(),
  ]);

  const classesByCode = new Map(
    classes.map((item) => [item.code, item])
  );

  const studentsByCode = new Map(
    accounts
      .filter((item) => item.role === "STUDENT")
      .map((item) => [item.studentCode, item])
  );

  const accountsByEmail = new Map(
    accounts.map((item) => [item.email, item])
  );

  const checkedRows = rows.map(({ errors, ...row }) => {
    if (errors.length) {
      return {
        ...row,
        status: "ERROR",
        message: [...new Set(errors)].join("; "),
      };
    }

    const account = studentsByCode.get(row.studentCode);
    if (row.duplicate || account) {
      return {
        ...row,
        account,
        status: "SKIPPED",
        message: row.duplicate
          ? "MSSV đã có ở dòng khác trong tệp; bỏ qua dòng trùng"
          : "MSSV đã có tài khoản; giữ nguyên thông tin và mật khẩu",
      };
    }

    if (accountsByEmail.has(row.email)) {
      return {
        ...row,
        status: "ERROR",
        message: "Email dự kiến đã thuộc tài khoản khác",
      };
    }

    const existingClass = classesByCode.get(row.studentClassCode);
    if (existingClass && (!existingClass.isActive || existingClass.closure)) {
      return { ...row, status: "ERROR", message: "Lớp sinh viên đã ngừng hoặc đang xử lý kết thúc lớp" };
    }

    return {
      ...row,
      studentClassId: existingClass?._id.toString(),
      status: "READY",
      message: existingClass ? "Có thể tạo tài khoản" : "Sẽ tạo lớp sinh viên và tài khoản",
    };
  });

  return {
    rows: checkedRows,
    summary: summarize(checkedRows),
  };
}

async function chuanBiNhapSinhVien(buffer) {
  return lapKeHoachNhapSinhVien(await docExcelSinhVien(buffer));
}

async function bamMatKhauNhapSinhVien(rows) {
  const hashes = new Map();
  for (const row of rows) {
    if (row.status === "READY") hashes.set(row.studentCode, await bcrypt.hash(row.studentCode, 12));
  }
  return hashes;
}

async function timHoacTaoLop(row, createdClasses) {
  const filter = { code: row.studentClassCode };
  if (!row.studentClassId) {
    try {
      const now = new Date();
      const result = await LopSinhVien.updateOne(filter, {
        $setOnInsert: {
          name: row.studentClassName || row.studentClassCode, isActive: true, createdAt: now, updatedAt: now,
        },
      }, { upsert: true, runValidators: true, timestamps: false });
      if (result.upsertedCount) createdClasses.add(row.studentClassCode);
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  return LopSinhVien.findOne(filter).select("_id").lean();
}

async function taoSinhVien(rows, hashes = new Map()) {
  await Promise.all([NguoiDung.init(), LopSinhVien.init()]);
  const createdClasses = new Set();

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];

    if (row.status !== "READY") continue;

    try {
      const passwordHash = hashes.get(row.studentCode) ?? await bcrypt.hash(row.studentCode, 12);
      const studentKey = { role: "STUDENT", studentCode: row.studentCode };
      const result = await giuKhoaNhapMssv(row.studentCode, async () => {
        if (await NguoiDung.exists(studentKey)) return { upsertedCount: 0 };
        if (await NguoiDung.exists({ email: row.email })) {
          throw loiDuLieuNhap("Email vừa được sử dụng bởi tài khoản khác", 409);
        }
        const studentClass = await timHoacTaoLop(row, createdClasses);
        if (!studentClass) return null;
        return giuKhoaLopSinhVien(studentClass._id, async () => {
          if (!await LopSinhVien.exists({ _id: studentClass._id, isActive: true, closure: null })) return null;
          const now = new Date();
          return NguoiDung.updateOne(
            studentKey,
            {
              $setOnInsert: {
                fullName: row.fullName,
                studentCode: row.studentCode,
                email: row.email,
                studentClassId: studentClass._id,
                role: "STUDENT",
                passwordHash,
                usesInitialPassword: true,
                isActive: true,
                authVersion: 0,
                createdAt: now,
                updatedAt: now,
              },
            },
            {
              upsert: true,
              runValidators: true,
              setDefaultsOnInsert: true,
              timestamps: false,
            },
          );
        });
      });

      if (!result) {
        row.status = "ERROR";
        row.message = "Lớp vừa kết thúc trong lúc nhập.";
        continue;
      }

      row.status = result.upsertedCount ? "CREATED" : "SKIPPED";
      row.message = result.upsertedCount
        ? "Đã tạo tài khoản"
        : "Tài khoản vừa được tạo ở thao tác khác; giữ nguyên dữ liệu";
    } catch (error) {
      if (error.status === 409) {
        row.status = "ERROR";
        row.message = error.message;
        continue;
      }
      if (error.code === 11000) {
        const existing = await NguoiDung.exists({
          role: "STUDENT",
          studentCode: row.studentCode,
        });

        row.status = existing ? "SKIPPED" : "ERROR";
        row.message = existing
          ? "MSSV đã tồn tại; giữ nguyên tài khoản"
          : "Email vừa được sử dụng bởi tài khoản khác";

        continue;
      }

      console.error("Lỗi nhập tài khoản:", error.name);

      row.status = "ERROR";
      row.message = "Không hoàn tất dòng này. Hãy xem trước lại để kiểm tra.";

      for (const remaining of rows.slice(index + 1)) {
        if (remaining.status === "READY") {
          remaining.status = "ERROR";
          remaining.message =
            "Chưa xử lý do tác vụ bị gián đoạn. Hãy xem trước lại.";
        }
      }

      break;
    }
  }

  return {
    rows: dongHienThi(rows),
    summary: { ...summarize(rows), classesCreatedCount: createdClasses.size },
  };
}

module.exports = {
  chuanBiNhapSinhVien,
  lapKeHoachNhapSinhVien,
  bamMatKhauNhapSinhVien,
  taoSinhVien,
  dongHienThi,
  loiDuLieuNhap,
};
