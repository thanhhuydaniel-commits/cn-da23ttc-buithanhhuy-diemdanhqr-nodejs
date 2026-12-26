const { createHash, randomBytes } = require("node:crypto");

const {
  chuanBiNhapSinhVien,
  taoSinhVien,
  dongHienThi,
  loiDuLieuNhap,
} = require("../services/nhapSinhVienService");

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function fileHash(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function endpoint(handler) {
  return async (req, res, next) => {
    res.set("Cache-Control", "no-store");

    try {
      if (!Buffer.isBuffer(req.body) || !req.body.length) {
        throw loiDuLieuNhap("Chưa nhận được file Excel hợp lệ.");
      }

      await handler(req, res);
    } catch (error) {
      if (error.status === 400 || error.status === 409) {
        return res.status(error.status).json({
          message: error.message,
        });
      }

      next(error);
    }
  };
}

const xemTruocNhapSinhVien = endpoint(async (req, res) => {
  const plan = await chuanBiNhapSinhVien(req.body);
  const previewId = randomBytes(24).toString("hex");

  // Chỉ lưu mã nhận diện file, không lưu cả file vào session.
  req.session.studentImportPreview = {
    id: previewId,
    hash: fileHash(req.body),
    expiresAt: Date.now() + 10 * 60 * 1000,
  };

  await saveSession(req);

  res.json({
    message: "Đã kiểm tra file. Chưa tạo tài khoản.",
    previewId,
    rows: dongHienThi(plan.rows),
    summary: plan.summary,
  });
});

const xacNhanNhapSinhVien = endpoint(async (req, res) => {
  const preview = req.session.studentImportPreview;
  const previewId = req.get("x-import-preview-id");

  if (
    !preview ||
    preview.id !== previewId ||
    preview.expiresAt <= Date.now() ||
    preview.hash !== fileHash(req.body)
  ) {
    throw loiDuLieuNhap(
      "Bản xem trước không còn hợp lệ. Hãy bấm Xem trước lại.",
      409
    );
  }

  // Kiểm tra lại database vì dữ liệu có thể thay đổi sau khi xem trước.
  const plan = await chuanBiNhapSinhVien(req.body);

  if (plan.summary.errorCount > 0) {
    throw loiDuLieuNhap(
      "File hiện có dòng lỗi hoặc dữ liệu vừa thay đổi. Hãy xem trước lại.",
      409
    );
  }

  // Dùng xong bản xem trước; muốn nhập lần nữa phải xem trước lại.
  delete req.session.studentImportPreview;
  await saveSession(req);

  const result = await taoSinhVien(plan.rows);

  res.json({
    message: "Đã xử lý nhập sinh viên. Hãy kiểm tra kết quả từng dòng.",
    ...result,
  });
});

module.exports = {
  xemTruocNhapSinhVien,
  xacNhanNhapSinhVien,
};