const DiemDanhSession = require("../models/DiemDanhSession");
const { taoQrDiemDanh } = require("../services/taoMaQrService");
const { isValidId, timHocPhanCuaToi } = require("./ghiDanhController");

async function layMaQrDiemDanh(req, res) {
  res.set("Cache-Control", "no-store");

  const { sessionId } = req.params;
  if (!isValidId(sessionId)) {
    return res.status(400).json({ message: "ID lớp học phần hoặc phiên điểm danh không hợp lệ." });
  }

  const hocPhan = await timHocPhanCuaToi(req, res);
  if (!hocPhan) return;

  const session = await DiemDanhSession.findOne({ _id: sessionId, courseSectionId: hocPhan._id }).lean();
  if (!session) return res.status(404).json({ message: "Không tìm thấy phiên điểm danh trong lớp học phần này." });
  if (session.status !== "OPEN") return res.status(409).json({ message: "Phiên đã đóng, không thể tạo QR." });

  try {
    const qr = await taoQrDiemDanh(session._id.toString());
    return res.json({
      message: "Tạo QR thành công.",
      courseSectionId: hocPhan._id.toString(),
      sessionTitle: session.title,
      qr,
    });
  } catch (error) {
    if (error.code === "QR_GENERATION_DELAY") return res.status(503).json({ message: error.message });
    throw error;
  }
}

module.exports = { layMaQrDiemDanh };