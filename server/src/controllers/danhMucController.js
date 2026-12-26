const MonHoc = require("../models/MonHoc");
const Nganh = require("../models/Nganh");
const { layDanhMuc } = require("../services/danhMucDaoTaoService");
const { giuKhoaDanhMuc } = require("../services/khoaDiemDanhSession");

function invalid(message, status = 400) { throw Object.assign(new Error(message), { status }); }
const text = (value, label, max) => {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) invalid(label + " không hợp lệ.");
  return value.trim();
};
function fields(body, allowed) {
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((key) => !allowed.includes(key))) invalid("Dữ liệu có trường không hợp lệ.");
}
function endpoint(handler) {
  return async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    try { await handler(req, res); }
    catch (error) {
      if ([400, 404, 409].includes(error.status)) return res.status(error.status).json({ message: error.message });
      if (error.code === 11000) return res.status(409).json({ message: "Dữ liệu vừa thay đổi hoặc mã đã tồn tại. Hãy tải lại danh mục." });
      if (error.name === "ValidationError") return res.status(400).json({ message: "Thông tin danh mục không hợp lệ." });
      next(error);
    }
  };
}
const layDanhMucGiangDay = endpoint(async (req, res) => res.json(await layDanhMuc()));
const layDanhMucQuanTri = endpoint(async (req, res) => res.json(await layDanhMuc({ includeInactive: true })));

async function subjectData(body, majors) {
  const name = text(body.name, "Tên môn", 150);
  if (!Array.isArray(body.majorIds) || !body.majorIds.length || body.majorIds.length > 100 ||
    body.majorIds.some((id) => typeof id !== "string" || !majors.some((item) => item.id === id))) invalid("Hãy chọn ngành có trong danh mục.");
  const credits = body.credits === null || body.credits === undefined || body.credits === "" ? null : body.credits;
  if (credits !== null && (typeof credits !== "number" || !Number.isFinite(credits) || credits < 0 || credits > 100)) invalid("Số tín chỉ phải từ 0 đến 100.");
  return { name, majorIds: [...new Set(body.majorIds)], credits };
}

const themMonHoc = endpoint(async (req, res) => {
  fields(req.body, ["code", "name", "majorIds", "credits"]);
  const code = text(req.body.code, "Mã môn", 6);
  if (!/^(?:\d{6}|\d{3}\.\d{2})$/.test(code)) invalid("Mã môn gồm 6 chữ số hoặc dạng 191.00.");
  return giuKhoaDanhMuc(async () => {
    const catalog = await layDanhMuc({ includeInactive: true });
    if (catalog.subjects.some((item) => item.code === code)) invalid("Mã môn đã tồn tại. Có thể sửa hoặc sử dụng lại môn cũ.", 409);
    const data = await subjectData(req.body, catalog.majors);
    await MonHoc.init();
    await MonHoc.create({ code, ...data });
    res.status(201).json({ message: "Đã thêm môn. Giảng viên có thể chọn khi mở lại form tạo học phần." });
  });
});

const suaMonHoc = endpoint(async (req, res) => {
  fields(req.body, ["name", "majorIds", "credits", "isActive", "expectedRevision"]);
  const code = req.params.subjectCode;
  if (!/^(?:\d{6}|\d{3}\.\d{2})$/.test(code)) invalid("Mã môn không hợp lệ.");
  return giuKhoaDanhMuc(async () => {
    const catalog = await layDanhMuc({ includeInactive: true });
    const existing = catalog.subjects.find((item) => item.code === code);
    if (!existing) invalid("Không tìm thấy môn học.", 404);
    if (!Number.isSafeInteger(req.body.expectedRevision) || req.body.expectedRevision !== existing.revision) invalid("Môn học vừa thay đổi. Hãy tải lại rồi sửa.", 409);
    const merged = { ...existing, ...req.body };
    if (typeof merged.isActive !== "boolean") invalid("Trạng thái môn không hợp lệ.");
    const data = await subjectData(merged, catalog.majors);
    const values = { ...data, isActive: merged.isActive, demo: existing.demo === true, periods: existing.periods || [] };
    await MonHoc.init();
    if (existing.revision === 0) await MonHoc.create({ code, ...values, revision: 1 });
    else {
      const updated = await MonHoc.updateOne({ code, revision: existing.revision }, { $set: values, $inc: { revision: 1 } }, { runValidators: true });
      if (!updated.modifiedCount) invalid("Môn học vừa thay đổi. Hãy tải lại danh mục.", 409);
    }
    res.json({ message: "Đã cập nhật môn. Các học phần đã tạo và lịch sử điểm danh giữ nguyên." });
  });
});

const themNganh = endpoint(async (req, res) => {
  fields(req.body, ["code", "name"]);
  const code = text(req.body.code, "Mã ngành", 30).toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code) || code === "all") invalid("Mã ngành dùng chữ không dấu, số và gạch ngang; không dùng all.");
  const name = text(req.body.name, "Tên ngành", 120);
  return giuKhoaDanhMuc(async () => {
    const catalog = await layDanhMuc();
    if (catalog.majors.some((item) => item.id === code || item.name.toLocaleLowerCase("vi") === name.toLocaleLowerCase("vi"))) invalid("Ngành đã có trong danh mục.", 409);
    await Nganh.init(); await Nganh.create({ code, name });
    res.status(201).json({ message: "Đã thêm ngành. Bạn có thể gắn môn học cho ngành này." });
  });
});

module.exports = { layDanhMucGiangDay, layDanhMucQuanTri, themMonHoc, suaMonHoc, themNganh };
