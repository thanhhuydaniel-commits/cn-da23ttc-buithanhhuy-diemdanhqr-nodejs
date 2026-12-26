const MonHoc = require("../models/MonHoc");
const Nganh = require("../models/Nganh");
const base = require("../../public/assets/danh-muc-mon-cntt.json");
const extra = require("../../public/assets/danh-muc-nganh-demo.json");

// Danh mục có sẵn là dữ liệu nền chỉ đọc. Môn/ngành Admin nhập và các
// chỉnh sửa được lưu trong MongoDB; không chạy seed hay sửa dữ liệu khi GET.
async function layDanhMuc({ includeInactive = false } = {}) {
  const [savedMajors, savedSubjects] = await Promise.all([
    Nganh.find({}).select("code name demo").sort({ name: 1 }).lean(),
    MonHoc.find({}).lean(),
  ]);
  const majorMap = new Map(extra.majors.map((item) => [item.id, { ...item }]));
  for (const item of savedMajors) majorMap.set(item.code, { id: item.code, name: item.name, demo: item.demo });
  const majors = [...majorMap.values()];
  const ids = majors.map((item) => item.id);
  const subjects = new Map([
    ...base.subjects.map((item) => [item.code, {
      ...item, majorIds: extra.sharedSubjectCodes.includes(item.code) ? ids : ["cntt"],
      isActive: true, revision: 0,
    }]),
    ...extra.subjects.map((item) => [item.code, { ...item, credits: null, periods: [], isActive: true, revision: 0 }]),
  ]);
  for (const item of savedSubjects) subjects.set(item.code, {
    code: item.code, name: item.name, majorIds: item.majorIds, credits: item.credits,
    periods: item.periods.map((period) => ({ year: period.year, term: period.term })),
    demo: item.demo, isActive: item.isActive, revision: item.revision,
  });
  return { majors, subjects: [...subjects.values()].filter((item) => includeInactive || item.isActive) };
}

module.exports = { layDanhMuc };
