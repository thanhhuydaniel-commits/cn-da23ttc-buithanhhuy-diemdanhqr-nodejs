const queues = new Map();

async function withLock(key, task) {
  const previous = queues.get(key) || Promise.resolve();

  let release;

  const current = new Promise((resolve) => {
    release = resolve;
  });

  queues.set(key, current);

  await previous;

  try {
    return await task();
  } finally {
    release();

    if (queues.get(key) === current) {
      queues.delete(key);
    }
  }
}

function giuKhoaDiemDanhSession(sessionId, task) {
  return withLock("session:" + sessionId.toString().toLowerCase(), task);
}

// Thứ tự nếu cần nhiều khóa: học phần → buổi → MSSV nhập → lớp sinh viên.
function giuKhoaHocPhan(courseSectionId, task) {
  return withLock("course:" + courseSectionId.toString().toLowerCase(), task);
}

// Giữ khóa của nhiều phiên theo cùng một thứ tự.
function giuKhoaNhieuSession(sessionIds, task) {
  const ids = [
    ...new Set(
      sessionIds.map((id) => id.toString().toLowerCase())
    ),
  ].sort();

  function run(index) {
    if (index >= ids.length) {
      return task();
    }

    return giuKhoaDiemDanhSession(
      ids[index],
      () => run(index + 1)
    );
  }

  return run(0);
}

// Hai yêu cầu tạo học phần của cùng giảng viên xử lý lần lượt.
function giuKhoaTaoHocPhan(lecturerId, task) {
  return withLock(
    "lecturer-create:" + lecturerId.toString().toLowerCase(),
    task
  );
}

function giuKhoaLopSinhVien(id, task) {
  return withLock("student-class:" + String(id).toLowerCase(), task);
}

function giuKhoaHaiLopSinhVien(firstId, secondId, task) {
  const [first, second] = [String(firstId).toLowerCase(), String(secondId).toLowerCase()].sort();
  if (first === second) return giuKhoaLopSinhVien(first, task);
  return giuKhoaLopSinhVien(first, () => giuKhoaLopSinhVien(second, task));
}

module.exports = {
  giuKhoaNhapMssv: (mssv, task) => withLock("import-student:" + mssv, task),
  giuKhoaLopSinhVien,
  giuKhoaHaiLopSinhVien,
  giuKhoaDanhMuc: (task) => withLock("catalog", task),
  giuKhoaDiemDanhSession,
  giuKhoaHocPhan,
  giuKhoaNhieuSession,
  giuKhoaTaoHocPhan,
};
