const DiemDanhSession = require("../models/DiemDanhSession");
const { taoDanhSachDiemDanh } = require("../services/danhSachDiemDanhService");
const { giuKhoaDiemDanhSession } = require("../services/khoaDiemDanhSession");
const { isValidId, timHocPhanCuaToi } = require("./ghiDanhController");

async function layDanhSachDiemDanh(req, res) {
  res.set("Cache-Control", "no-store");

  const { sessionId } = req.params;
  if (!isValidId(sessionId)) {
    return res.status(400).json({ message: "ID lớp học phần hoặc phiên không hợp lệ." });
  }

  const hocPhan = await timHocPhanCuaToi(req, res);
  if (!hocPhan) return;

  return giuKhoaDiemDanhSession(sessionId, async () => {
    const session = await DiemDanhSession.findOne({ _id: sessionId, courseSectionId: hocPhan._id }).lean();
    if (!session) return res.status(404).json({ message: "Không tìm thấy phiên điểm danh của lớp này." });
    return res.json(await taoDanhSachDiemDanh(hocPhan, session));
  });
}

module.exports = { layDanhSachDiemDanh };