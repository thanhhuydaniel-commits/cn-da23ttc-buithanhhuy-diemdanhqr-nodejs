document.addEventListener("DOMContentLoaded", async () => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const auth = window.AttendanceAuth;
  const state = {
    user: null, courses: [], classes: [], students: [], sessions: [],
    course: null, session: null, roster: null, epoch: 0, authEpoch: 0,
    courseReady: false,
    rosterSeq: 0, sourceSeq: 0, sourceReady: false, mutation: false,
    socket: null, qr: null, qrAt: 0, wantQr: true,
    openSession: null, sourceStudents: [],
    individualResults: [], individualSelected: new Map(), individualSeq: 0, individualLoading: false,
  };
  let manualTarget = null;
  let deleteCourseTarget = null;
  let exportBusy = false;
  let formLopHocPhan = null;
  let projectionFullscreen = false;
  const courseStatuses = new Map();
  const courseStatusQueue = new Set();
  const sessionFilters = new Map();
  let courseStatusRevision = 0, checkingCourseStatuses = 0;
  const courseStatusObserver = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        courseStatusObserver.unobserve(entry.target);
        courseStatusQueue.add(entry.target.dataset.courseId);
      }
      checkCourseStatuses();
    }, { rootMargin: "180px" })
    : null;
  const zone = "Asia/Ho_Chi_Minh";
  const day = () => new Date().toLocaleDateString("vi-VN", { timeZone: zone });
  const time = (value) => value ? new Date(value).toLocaleString("vi-VN", { timeZone: zone, hour12: false }) : "—";
  const rosterHour = new Intl.DateTimeFormat("vi-VN", { timeZone: zone, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  const rosterDate = new Intl.DateTimeFormat("vi-VN", { timeZone: zone });
  const fold = (value) => String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  const matchesSearch = (values, query) => fold(values.join(" ")).includes(fold(query.trim()));
  const coursePath = (id) => "/api/course-sections/" + encodeURIComponent(id);
  const sessionPath = (courseId, sessionId) => coursePath(courseId) + "/attendance-sessions/" + encodeURIComponent(sessionId);
  const currentPath = () => sessionPath(state.course.id, state.session.id);

  function message(id, text, kind = "success") {
    $(id).textContent = text;
    $(id).dataset.kind = kind;
  }
  function connectionMessage(text, kind = "info", presentationText = text) {
    message("connection-status", text, kind);
    message("presentation-connection", presentationText, kind);
    const canReconnect = state.session?.status === "OPEN" && kind === "error";
    $("reconnect").hidden = !canReconnect;
    $("presentation-reconnect").hidden = !canReconnect;
  }
  function notify(text, kind = "success") { message("teacher-message", text, kind); }
  function button(label, action, primary = false) {
    const element = document.createElement("button");
    element.type = "button"; element.textContent = label;
    if (primary) element.className = "primary";
    element.addEventListener("click", action);
    return element;
  }
  function cell(row, value) {
    const item = document.createElement("td");
    if (value instanceof Node) item.append(value);
    else item.textContent = String(value ?? "—");
    row.append(item); return item;
  }
  function empty(bodyId, columns, text) {
    const row = document.createElement("tr"); const item = cell(row, text);
    item.colSpan = columns; item.className = "empty-cell"; $(bodyId).append(row);
  }
  function badge(status) {
    const item = document.createElement("span");
    item.className = "status-badge"; item.dataset.state = status;
    item.textContent = { OPEN: "Đang mở", CLOSED: "Đã đóng", PRESENT: "Có mặt", ABSENT: "Vắng", NOT_RECORDED: "Chưa điểm danh" }[status] || status;
    return item;
  }
  function go(path = "/", notice = "") {
    state.navigationNotice = notice;
    if (location.hash === "#" + path) void navigate();
    else location.hash = "#" + path;
  }
  function stopSocket() {
    const socket = state.socket; state.socket = null;
    socket?.disconnect();
  }
  function clearQr(text = "Đang chờ QR mới…") {
    state.qr = null;
    for (const id of ["attendance-qr", "presentation-qr"]) { $(id).hidden = true; $(id).removeAttribute("src"); }
    $("qr-placeholder").textContent = text; $("qr-placeholder").hidden = false;
    $("presentation-placeholder").textContent = text; $("presentation-placeholder").hidden = false;
    $("qr-payload").value = ""; $("copy-payload").disabled = true;
    $("qr-countdown").textContent = ""; $("presentation-countdown").textContent = "";
  }
  function closeDialogs() {
    for (const dialog of document.querySelectorAll("dialog[open]:not(.qa-reminder)")) dialog.close();
  }
  function expire() {
    formLopHocPhan?.reset();
    state.authEpoch++; state.epoch++; state.user = null;
    stopSocket(); clearQr("Vui lòng đăng nhập lại."); closeDialogs();
    state.courses = []; state.classes = []; state.students = []; state.sessions = [];
    resetCourseStatuses();
    sessionFilters.clear();
    state.course = null; state.session = null; state.roster = null;
    for (const id of ["course-rows", "student-rows", "session-rows", "roster-rows", "source-rows"]) $(id).replaceChildren();
    $("teacher-app").hidden = true;
    $("teacher-nav").hidden = true;
    auth.showLogin();
  }
  async function api(path, method = "GET", body, options) {
    const generation = state.authEpoch;
    try { return await auth.request(path, method, body, options); }
    catch (error) { if (error.status === 401 && generation === state.authEpoch && state.user) expire(); throw error; }
  }
  function controls() {
    for (const item of document.querySelectorAll("[data-write], [data-mutable]")) item.disabled = state.mutation;
    for (const item of document.querySelectorAll("[data-close]:not([data-close='presentation-dialog'])")) item.disabled = state.mutation;
    $("new-session").disabled = state.mutation || !state.courseReady || state.sessions.some((item) => item.status === "OPEN");
    $("import-submit").disabled = state.mutation || !state.sourceReady;
    $("individual-submit").disabled = state.mutation || !state.individualSelected.size;
    $("individual-search-button").disabled = state.mutation || state.individualLoading;
    const open = state.session?.status === "OPEN";
    $("import-attendance-excel").hidden = !open;
    $("close-session").disabled = state.mutation || !open;
    for (const id of ["toggle-qr", "presentation-toggle-qr"]) {
      $(id).disabled = !open;
      $(id).textContent = state.wantQr ? "Ẩn QR" : "Hiển thị QR";
    }
    $("presentation-toggle-qr").hidden = !open;
    $("present-qr").disabled = !open;
    $("reconnect").hidden = !open || $("connection-status").dataset.kind !== "error";
    $("presentation-reconnect").hidden = !open || $("connection-status").dataset.kind !== "error";
    $("export-excel").disabled = exportBusy || !state.session || !state.roster;
    const deleteConfirmed =
  $("delete-course-confirm").value
    .trim()
    .normalize("NFC") === "XÓA";

$("delete-course-submit").disabled =
  state.mutation ||
  !deleteCourseTarget?.counts ||
  deleteCourseTarget.hasOpenSession ||
  !deleteConfirmed;
    formLopHocPhan?.syncControls();
  }
  async function mutate(messageId, work) {
    if (state.mutation) return;
    state.mutation = true; controls(); message(messageId, "Đang xử lý…");
    try { await work(); }
    catch (error) { message(messageId, error.message || "Không kết nối được máy chủ.", "error"); }
    finally { state.mutation = false; controls(); }
  }

  const courseClasses = (hocPhanChon) => hocPhanChon.studentClasses || [];
  const tomTatLopSinhVien = (hocPhanChon) => courseClasses(hocPhanChon).map((item) => item.code).join(", ") || "Chưa thêm lớp sinh viên";
  function hienThiTieuDeHocPhan() {
    if (!state.course) return;
    $("course-title").textContent = state.course.subjectName + " — " + state.course.name;
    $("course-classes").textContent = "Lớp sinh viên: " + tomTatLopSinhVien(state.course);
    $("course-subtitle").textContent = state.course.semester + (state.course.scheduleNote ? " · " + state.course.scheduleNote : "");
  }
  async function moHopXoaHocPhan(hocPhanChon) {
  if (state.mutation) return;

  const target = {
    id: hocPhanChon.id,
    authEpoch: state.authEpoch,
    counts: null,
    hasOpenSession: false,
  };

  deleteCourseTarget = target;

  $("delete-course-form").reset();

  $("delete-course-context").textContent = [
    "Môn học: " + hocPhanChon.subjectName,
    "Mã môn: " + (hocPhanChon.subjectCode || "Chưa có"),
    "Nhóm học phần: " + hocPhanChon.name,
    "Học kỳ: " + hocPhanChon.semester,
    "Lớp sinh viên: " + tomTatLopSinhVien(hocPhanChon),
  ].join("\n");

  $("delete-course-preview").textContent =
    "Đang kiểm tra dữ liệu của học phần…";

  message("delete-course-message", "");

  $("delete-course-dialog").showModal();
  controls();

  try {
    const data = await api(
      coursePath(hocPhanChon.id) + "/deletion-preview"
    );

    // Bỏ kết quả nếu người dùng đã đóng hộp hoặc đổi phiên đăng nhập.
    if (
      deleteCourseTarget !== target ||
      target.authEpoch !== state.authEpoch ||
      !$("delete-course-dialog").open
    ) {
      return;
    }

    target.counts = data.counts;
    target.hasOpenSession = data.hasOpenSession;

    const hocPhan = data.courseSection;

    $("delete-course-context").textContent = [
      "Môn học: " + hocPhan.subjectName,
      "Mã môn: " + (hocPhan.subjectCode || "Chưa có"),
      "Nhóm học phần: " + hocPhan.name,
      "Học kỳ: " + hocPhan.semester,
      "Lớp sinh viên: " + tomTatLopSinhVien(hocPhanChon),
    ].join("\n");

    $("delete-course-preview").textContent = [
      "Dữ liệu sẽ bị xóa:",
      "• " + data.counts.sessions + " buổi điểm danh",
      "• " + data.counts.records + " kết quả điểm danh",
      "• " + data.counts.enrollments + " ghi danh vào học phần",
    ].join("\n");

    if (data.hasOpenSession) {
      message(
        "delete-course-message",
        "Học phần còn buổi đang mở. Hãy Hủy, kết thúc buổi rồi bấm Xóa lại.",
        "error"
      );
    }
  } catch (error) {
    if (
      deleteCourseTarget === target &&
      target.authEpoch === state.authEpoch
    ) {
      $("delete-course-preview").textContent =
        "Chưa lấy được thông tin dữ liệu sẽ xóa.";

      message(
        "delete-course-message",
        error.message,
        "error"
      );
    }
  } finally {
    controls();
  }
}
  function resetCourseStatuses() {
    courseStatusRevision++;
    courseStatuses.clear();
    courseStatusQueue.clear();
    courseStatusObserver?.disconnect();
  }

  function paintCourseStatus(element, status) {
    element.dataset.state = status || "UNKNOWN";
    element.textContent = {
      OPEN: "Có buổi đang mở",
      CLOSED: "Buổi gần nhất đã đóng",
      EMPTY: "Chưa có buổi điểm danh",
      LOADING: "Đang kiểm tra buổi…",
      ERROR: "Chưa tải được trạng thái",
      UNKNOWN: "Chưa kiểm tra buổi",
    }[element.dataset.state];
  }

  function checkCourseStatuses() {
    while (!$("home-view").hidden && courseStatusQueue.size && checkingCourseStatuses < 4) {
      const id = courseStatusQueue.values().next().value;
      courseStatusQueue.delete(id);
      if (courseStatuses.has(id)) continue;
      const revision = courseStatusRevision;
      const update = (status) => {
        if (revision !== courseStatusRevision) return;
        courseStatuses.set(id, status);
        const statusTag = $("course-rows").querySelector("[data-course-id='" + CSS.escape(id) + "'] .course-status");
        if (statusTag) paintCourseStatus(statusTag, status);
      };
      checkingCourseStatuses++;
      update("LOADING");
      void api(coursePath(id) + "/attendance-sessions").then(({ attendanceSessions }) => {
        update(attendanceSessions.some((session) => session.status === "OPEN") ? "OPEN" : attendanceSessions.length ? "CLOSED" : "EMPTY");
      }).catch(() => update("ERROR")).finally(() => {
        checkingCourseStatuses--;
        checkCourseStatuses();
      });
    }
  }

  function hienThiHocPhan() {
    const query = $("course-search").value;
    const semester = $("semester-filter").value;
    const studentClassId = $("course-class-filter").value;
    const rows = state.courses.filter((course) =>
      (!semester || course.semester === semester) &&
      (!studentClassId || courseClasses(course).some((item) => item.id === studentClassId)) &&
      matchesSearch([course.subjectCode, course.subjectName, course.name, ...courseClasses(course).flatMap((item) => [item.code, item.name])], query));
    $("course-count").textContent = rows.length + " / " + state.courses.length + " lớp học phần";
    courseStatusObserver?.disconnect();
    courseStatusQueue.clear();
    $("course-rows").replaceChildren();
    for (const course of rows) {
      const item = document.createElement("article");
      item.className = "course-tile";
      item.dataset.courseId = course.id;
      item.innerHTML = '<header><p class="course-semester"></p><h2></h2><p class="course-code muted"></p></header>'
        + '<dl><div><dt>Nhóm học phần</dt><dd class="course-group"></dd></div>'
        + '<div><dt>Lớp sinh viên</dt><dd class="course-class-tags"></dd></div></dl>'
        + '<p class="course-schedule muted"></p><p class="status-badge course-status"></p>'
        + '<div class="course-tile-actions"><details class="teacher-more"><summary>Thao tác khác</summary><div class="teacher-more-content"></div></details></div>';
      item.querySelector(".course-semester").textContent = course.semester;
      item.querySelector("h2").textContent = course.subjectName;
      const code = item.querySelector(".course-code");
      code.hidden = !course.subjectCode;
      code.textContent = course.subjectCode ? "Mã môn " + course.subjectCode : "";
      item.querySelector(".course-group").textContent = course.name;
      const schedule = item.querySelector(".course-schedule");
      schedule.hidden = !course.scheduleNote;
      schedule.textContent = course.scheduleNote || "";
      const classes = item.querySelector(".course-class-tags");
      for (const studentClass of courseClasses(course)) {
        const tag = document.createElement("span");
        tag.className = "course-class-tag";
        tag.textContent = studentClass.code;
        tag.title = studentClass.name;
        classes.append(tag);
      }
      if (!classes.childElementCount) classes.textContent = "Chưa thêm lớp";
      paintCourseStatus(item.querySelector(".course-status"), courseStatuses.get(course.id));

      const enter = button("Vào học phần", () => go("/course/" + course.id + "/sessions"), true);
      const remove = button("Xóa học phần", () => moHopXoaHocPhan(course));
      remove.className = "danger-button";
      remove.dataset.write = "";
      remove.disabled = state.mutation;
      item.querySelector(".teacher-more-content").append(remove);
      item.querySelector(".course-tile-actions").prepend(enter);
      $("course-rows").append(item);
      if (!$("home-view").hidden && !courseStatuses.has(course.id)) {
        if (courseStatusObserver) courseStatusObserver.observe(item);
        else courseStatusQueue.add(course.id);
      }
    }
    if (!rows.length) {
      const notice = document.createElement("p");
      notice.className = "empty-courses";
      notice.textContent = state.courses.length ? "Không có lớp phù hợp với tìm kiếm và bộ lọc." : "Bạn chưa có lớp học phần. Bấm Tạo lớp học phần để bắt đầu.";
      $("course-rows").append(notice);
    }
    checkCourseStatuses();
  }
  async function taiDanhSachHocPhan() {
    const generation = state.authEpoch;
    const data = await api("/api/course-sections");
    if (generation !== state.authEpoch) return;
    state.courses = data.courseSections;
    resetCourseStatuses();
    if (state.course) state.course = state.courses.find((item) => item.id === state.course.id) || state.course;
    const selected = $("semester-filter").value;
    $("semester-filter").replaceChildren(new Option("Tất cả học kỳ", ""));
    for (const value of [...new Set(state.courses.map((hocPhanChon) => hocPhanChon.semester))]) $("semester-filter").add(new Option(value, value));
    $("semester-filter").value = [...$("semester-filter").options].some((option) => option.value === selected) ? selected : "";
    const selectedClass = $("course-class-filter").value;
    const classes = new Map();
    for (const hocPhanChon of state.courses) for (const item of courseClasses(hocPhanChon)) classes.set(item.id, item);
    $("course-class-filter").replaceChildren(new Option("Tất cả lớp", ""));
    for (const item of [...classes.values()].sort((a, b) => a.code.localeCompare(b.code, "vi"))) $("course-class-filter").add(new Option(item.code, item.id));
    $("course-class-filter").value = classes.has(selectedClass) ? selectedClass : "";
    hienThiHocPhan();
  }
  function maLopSinhVien(sinhVien) { return sinhVien.studentClassCode || state.classes.find((item) => item.id === sinhVien.studentClassId)?.code || "—"; }
  function hienThiSinhVien() {
    const rows = state.students.filter((sinhVien) => matchesSearch([sinhVien.studentCode, sinhVien.fullName, maLopSinhVien(sinhVien)], $("student-search").value));
    $("student-count").textContent = state.students.length + " sinh viên đang hoạt động trong lớp học phần";
    $("student-rows").replaceChildren();
    for (const sinhVien of rows) {
      const row = document.createElement("tr");
      for (const value of [sinhVien.studentCode, sinhVien.fullName, maLopSinhVien(sinhVien), sinhVien.email]) cell(row, value);
      $("student-rows").append(row);
    }
    if (!rows.length) empty("student-rows", 4, state.students.length ? "Không có sinh viên phù hợp." : "Chưa có sinh viên trong học phần.");
  }
  function hienThiDanhSachSession() {
    const query = $("session-search").value;
    const status = $("session-filter").value;
    const rows = state.sessions.filter((session) =>
      (!status || session.status === status) && matchesSearch([session.title, time(session.openedAt), time(session.closedAt)], query));
    $("session-count").textContent = rows.length + " / " + state.sessions.length + " buổi";
    $("session-rows").replaceChildren();
    for (const session of rows) {
      const row = document.createElement("tr");
      row.dataset.sessionId = session.id;
      const heading = document.createElement("strong"); heading.textContent = session.title;
      const stamp = document.createElement("span");
      const opened = time(session.openedAt);
      stamp.className = "session-date-inline"; stamp.textContent = opened;
      cell(row, heading).append(stamp);
      cell(row, opened).className = "session-date-column";
      cell(row, badge(session.status));
      cell(row, button(session.status === "OPEN" ? "Vào điểm danh" : "Xem kết quả", () => go("/course/" + state.course.id + "/session/" + session.id), session.status === "OPEN"));
      $("session-rows").append(row);
    }
    if (!rows.length) empty("session-rows", 4, state.sessions.length ? "Không có buổi phù hợp bộ lọc." : "Chưa có buổi điểm danh.");
  }
  function hienThiMoBuoi() {
    const open = state.sessions.find((session) => session.status === "OPEN");
    $("new-session").hidden = Boolean(open);
    $("session-launch-note").textContent = state.courseReady
      ? open ? "" : "Chưa có buổi đang mở."
      : "Đang kiểm tra buổi điểm danh…";
    $("open-session-notice").hidden = !open; $("open-session-notice").replaceChildren();
    if (open) {
      const title = document.createElement("strong"); title.textContent = open.title;
      $("open-session-notice").append(badge("OPEN"), title, button("Tiếp tục điểm danh", () => go("/course/" + state.course.id + "/session/" + open.id), true));
    }
    controls();
  }
  async function taiDuLieuHocPhan(courseId, epoch) {
    const [danhSachSinhVien, sessions] = await Promise.all([api(coursePath(courseId) + "/students"), api(coursePath(courseId) + "/attendance-sessions")]);
    if (epoch !== state.epoch) return false;
    state.students = danhSachSinhVien.students; state.sessions = sessions.attendanceSessions;
    state.openSession = danhSachSinhVien.openSession;
    state.courseReady = true;
    hienThiTieuDeHocPhan(); hienThiSinhVien(); hienThiDanhSachSession(); hienThiMoBuoi(); return true;
  }
  async function navigate() {
    if (state.user?.role !== "LECTURER") return;
    const epoch = ++state.epoch;
    state.rosterSeq++; state.sourceSeq++; state.sourceReady = false;
    state.courseReady = false;
    courseStatusObserver?.disconnect(); courseStatusQueue.clear();
    stopSocket(); clearQr(); closeDialogs(); manualTarget = null;
    state.course = null; state.session = null; state.roster = null; state.students = []; state.sessions = [];
    connectionMessage("");
    for (const id of ["home-view", "course-view", "attendance-view"]) $(id).hidden = true;
    notify(state.navigationNotice || ""); state.navigationNotice = ""; controls();
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    $("home-link").setAttribute("aria-current", parts[0] ? "false" : "page");
    if (!parts[0]) { resetCourseStatuses(); $("home-view").hidden = false; hienThiHocPhan(); return; }
    const hocPhanChon = parts[0] === "course" && state.courses.find((item) => item.id === parts[1]);
    if (!hocPhanChon) {
      $("home-link").setAttribute("aria-current", "page");
      $("home-view").hidden = false; hienThiHocPhan();
      notify("Không tìm thấy lớp học phần thuộc quyền quản lý của bạn.", "error");
      return;
    }
    state.course = hocPhanChon;
    hienThiTieuDeHocPhan();
    $("students-tab").href = "#/course/" + hocPhanChon.id + "/students";
    $("sessions-tab").href = "#/course/" + hocPhanChon.id + "/sessions";
    const attendance = parts[2] === "session" && /^[a-f0-9]{24}$/i.test(parts[3] || "");
    $("course-view").hidden = Boolean(attendance);
    $("students-panel").hidden = parts[2] === "sessions";
    $("sessions-panel").hidden = parts[2] !== "sessions";
    $("students-tab").setAttribute("aria-current", parts[2] === "sessions" ? "false" : "page");
    $("sessions-tab").setAttribute("aria-current", parts[2] === "sessions" ? "page" : "false");
    const filters = sessionFilters.get(hocPhanChon.id);
    $("session-search").value = filters?.query || "";
    $("session-filter").value = filters?.status || "";
    $("session-count").textContent = "";
    hienThiMoBuoi();
    $("student-rows").replaceChildren(); empty("student-rows", 4, "Đang tải…");
    $("session-rows").replaceChildren(); empty("session-rows", 4, "Đang tải…");
    try {
      if (!await taiDuLieuHocPhan(hocPhanChon.id, epoch)) return;
      if (!attendance) return;
      const session = state.sessions.find((item) => item.id === parts[3]);
      if (!session) throw new Error("Không tìm thấy buổi điểm danh của lớp này.");
      state.session = session; state.wantQr = session.status === "OPEN";
      $("attendance-view").hidden = false;
      $("roster-search").value = ""; $("roster-filter").value = "";
      $("roster-count").textContent = "";
      $("roster-rows").replaceChildren(); empty("roster-rows", 8, "Đang tải danh sách…");
      hienThiDiemDanh();
      await taiLaiDanhSachDiemDanh();
      if (epoch === state.epoch && state.session?.status === "OPEN") connectSocket();
    } catch (error) {
      if (epoch === state.epoch) {
        if (!state.courseReady) $("session-launch-note").textContent = "Chưa kiểm tra được buổi điểm danh. Hãy tải lại lớp.";
        notify(error.message, "error");
      }
    }
  }

  function hienThiDiemDanh() {
    const { course: hocPhanChon, session, roster: danhSachDiemDanh } = state;
    if (!hocPhanChon || !session) return;
    const closed = session.status === "CLOSED";
    $("attendance-view").dataset.sessionState = session.status;
    $("qr-card").hidden = closed;
    $("finish-session").hidden = closed;
    const sessionClasses = danhSachDiemDanh
      ? [...new Set(danhSachDiemDanh.students.map((s) => s.studentClassCode).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi")).join(", ") || "Chưa có lớp sinh viên trong buổi"
      : "Đang tải danh sách lớp của buổi…";
    $("roster-history-note").hidden = danhSachDiemDanh?.attendanceSession.historyMode !== "LEGACY";
    $("roster-history-note").textContent = "Buổi cũ dùng tên hiện tại và mã lớp theo lịch sử chuyển lớp (nếu có). Sinh viên ghi danh muộn chỉ xuất hiện nếu được thêm vào buổi.";
    $("attendance-course").textContent = hocPhanChon.subjectName + " — " + hocPhanChon.name;
    $("attendance-classes").textContent = "Lớp sinh viên: " + sessionClasses;
    $("attendance-title").textContent = session.title;
    $("export-context").textContent = "Kết quả buổi “" + session.title + "”";
    $("attendance-date").textContent = "Mở: " + time(session.openedAt) + (session.closedAt ? " · Đóng: " + time(session.closedAt) : "") + " · " + hocPhanChon.semester;
    $("session-badge").replaceWith(Object.assign(badge(session.status), { id: "session-badge" }));
    $("back-to-sessions").href = "#/course/" + hocPhanChon.id + "/sessions";
    $("missing-label").textContent = closed ? "Vắng" : "Chưa điểm danh";
    $("roster-filter").options[2].textContent = closed ? "Vắng" : "Chưa điểm danh";
    $("closed-note").hidden = !closed;
    $("presentation-title").textContent = hocPhanChon.subjectName + " — " + hocPhanChon.name;
    $("presentation-subtitle").textContent = "Lớp sinh viên " + sessionClasses + " · " + session.title + " · " + time(session.openedAt);
    for (const [id, value] of [["total-students", danhSachDiemDanh?.summary.totalStudents], ["present-students", danhSachDiemDanh?.summary.presentCount], ["missing-students", danhSachDiemDanh?.summary.notRecordedCount]]) $(id).textContent = value ?? "—";
    if (closed) {
      connectionMessage("Buổi đã đóng.");
      clearQr("Buổi đã đóng. Không còn mã QR để quét.");
    } else if (!state.socket && $("connection-status").dataset.kind !== "error") {
      connectionMessage("Chưa kết nối trực tiếp.");
    }
    $("roster-updated").textContent = danhSachDiemDanh ? "Cập nhật lúc " + new Date(danhSachDiemDanh.serverTime).toLocaleTimeString("vi-VN", { timeZone: zone, hour: "2-digit", minute: "2-digit", hour12: false }) : "";
    if (danhSachDiemDanh) {
      hienThiDanhSachDiemDanh();
    }
    controls();
  }
  function hienThiDanhSachDiemDanh() {
    if (!state.roster) return;
    const focusedStudent = document.activeElement.closest("#roster-rows tr")?.dataset.studentId;
    const query = $("roster-search").value; const status = $("roster-filter").value;
    const rows = state.roster.students.filter((sinhVien) => matchesSearch([sinhVien.studentCode, sinhVien.fullName, sinhVien.studentClassCode], query) && (!status || (status === "MISSING" ? sinhVien.status !== "PRESENT" : sinhVien.status === status)));
    $("roster-count").textContent = "Hiển thị " + rows.length + " / " + state.roster.students.length;
    $("roster-rows").replaceChildren();
    for (const sinhVien of rows) {
      const row = document.createElement("tr"); row.dataset.studentId = sinhVien.studentId;
      cell(row, sinhVien.studentCode).className = "roster-code-column";
      const identity = cell(row, sinhVien.fullName);
      identity.className = "roster-identity-column";
      const studentCode = document.createElement("span");
      studentCode.className = "roster-mobile-code";
      studentCode.textContent = sinhVien.studentCode;
      identity.append(studentCode);
      cell(row, sinhVien.studentClassCode || "—").className = "roster-class-column";
      cell(row, badge(sinhVien.status)).className = "roster-status-column";
      const attended = sinhVien.attendedAt && new Date(sinhVien.attendedAt);
      cell(row, attended ? rosterHour.format(attended) + "\n" + rosterDate.format(attended) : "—").className = "roster-time-column";
      cell(row, sinhVien.method === "QR" ? "Quét QR" : sinhVien.method === "MANUAL" ? "Thủ công" : "—");
      cell(row, sinhVien.note || "—").className = "roster-note-column";
      if (sinhVien.status === "PRESENT") cell(row, "Đã có mặt");
      else if (!sinhVien.isActive) cell(row, "Tài khoản đã khóa");
      else {
        const mark = button("Bổ sung có mặt", () => {
          manualTarget = { studentId: sinhVien.studentId, courseId: state.course.id, sessionId: state.session.id, epoch: state.epoch };
          $("manual-form").reset(); message("manual-message", "");
          $("manual-student").textContent = sinhVien.fullName + " · " + sinhVien.studentCode + "\n" + state.session.title;
          $("manual-dialog").showModal();
        });
        mark.dataset.write = ""; mark.disabled = state.mutation; cell(row, mark);
      }
      $("roster-rows").append(row);
    }
    if (!rows.length) empty("roster-rows", 8, state.roster.students.length ? "Không có sinh viên phù hợp bộ lọc." : "Lớp học phần chưa có sinh viên. Quay về mục Sinh viên để thêm danh sách.");
    if (focusedStudent) {
      const action = $("roster-rows").querySelector("[data-student-id='" + CSS.escape(focusedStudent) + "'] button");
      (action || $("roster-search")).focus({ preventScroll: Boolean(action) });
    }
  }
  async function taiLaiDanhSachDiemDanh() {
    if (!state.course || !state.session) return;
    const epoch = state.epoch; const sequence = ++state.rosterSeq; const path = currentPath();
    try {
      const data = await api(path + "/records");
      if (epoch !== state.epoch || sequence !== state.rosterSeq) return;
      state.roster = data; state.session = data.attendanceSession;
      if (state.session.status === "CLOSED") { stopSocket(); state.wantQr = false; }
      hienThiDiemDanh();
    } catch (error) { if (epoch === state.epoch && sequence === state.rosterSeq) notify("Chưa tải được danh sách: " + error.message, "error"); }
  }
  function remaining() {
    return state.qr ? state.qr.expiresAt - state.qr.serverTime - (performance.now() - state.qrAt) : 0;
  }
  function acceptQr(data, epoch) {
    if (!state.wantQr || state.session?.status !== "OPEN") return;
    state.qr = data; state.qrAt = performance.now();
    const image = new Image();
    image.onload = () => {
      if (state.epoch !== epoch || state.qr !== data || !state.wantQr || remaining() <= 0 || state.session?.status !== "OPEN") return;
      for (const id of ["attendance-qr", "presentation-qr"]) { $(id).src = data.imageDataUrl; $(id).hidden = false; }
      $("qr-placeholder").hidden = true; $("presentation-placeholder").hidden = true;
      $("qr-payload").value = JSON.stringify({ type: "attendance", version: 1, attendanceSessionId: data.attendanceSessionId, token: data.token });
      $("copy-payload").disabled = false;
    };
    image.src = data.imageDataUrl;
  }
  function connectSocket() {
    if (state.session?.status !== "OPEN") return;
    stopSocket(); clearQr(state.wantQr ? "Đang kết nối và chờ QR mới…" : "QR đang được ẩn trên trang này.");
    if (typeof io !== "function") { connectionMessage("Chưa tải được kết nối trực tiếp. Hãy tải lại trang.", "error"); return; }
    const epoch = state.epoch; const courseId = state.course.id; const sessionId = state.session.id;
    const socket = io({ autoConnect: false, reconnection: false, timeout: 10000 });
    state.socket = socket;
    const active = () => state.socket === socket && state.epoch === epoch;
    const matches = (data) => active() && String(data.attendanceSessionId) === sessionId && (!data.courseSectionId || String(data.courseSectionId) === courseId);
    connectionMessage("Đang kết nối trực tiếp…");
    socket.on("connect", () => {
      if (!active()) return;
      socket.timeout(12000).emit("attendance:join", { courseSectionId: courseId, attendanceSessionId: sessionId }, (error, result) => {
        if (!active()) return;
        if (error || !result?.ok) {
          const text = error ? "Chưa nhận được phản hồi. Bấm Kết nối lại để thử." : result.message;
          stopSocket(); clearQr(text); connectionMessage(text, "error");
          if (result?.code === 401 || result?.code === 403) expire();
          else void taiLaiDanhSachDiemDanh();
          return;
        }
        connectionMessage("Đang cập nhật trực tiếp", "success");
        void taiLaiDanhSachDiemDanh();
      });
    });
    socket.on("attendance:qr", (data) => { if (matches(data)) acceptQr(data, epoch); });
    socket.on("attendance:records-changed", (data) => { if (matches(data)) void taiLaiDanhSachDiemDanh(); });
    socket.on("attendance:closed", (data) => {
      if (!matches(data)) return;
      state.session.status = "CLOSED"; state.wantQr = false;
      stopSocket(); hienThiDiemDanh(); void taiLaiDanhSachDiemDanh();
    });
    socket.on("attendance:error", (data) => { if (active()) { clearQr(data.message); connectionMessage(data.message, "error"); } });
    socket.on("auth:error", (data) => {
      if (!active()) return;
      if (data.code === 401 || data.code === 403) expire();
      else { stopSocket(); clearQr(data.message); connectionMessage(data.message, "error"); }
    });
    socket.on("connect_error", (error) => {
      if (!active()) return;
      const code = error.data?.code;
      if (code === 401 || code === 403) expire();
      else {
        stopSocket(); clearQr("Chưa kết nối được QR. Bấm Kết nối lại.");
        connectionMessage(
          "Mất kết nối trực tiếp. Danh sách vẫn tự cập nhật.",
          "error",
          "Chưa kết nối trực tiếp. Bấm Kết nối lại để thử nhận mã QR."
        );
      }
    });
    socket.on("disconnect", () => {
      if (!active()) return;
      clearQr(state.session?.status === "CLOSED" ? "Buổi đã đóng." : "Kết nối trực tiếp đã ngắt.");
      connectionMessage(
        "Mất kết nối trực tiếp. Bạn có thể kết nối lại hoặc tải danh sách.",
        "error",
        "Kết nối trực tiếp đã ngắt. Bấm Kết nối lại để nhận mã QR mới."
      );
    });
    socket.connect();
  }

  async function khoiTaoNguoiDung(nguoiDung) {
    if (!nguoiDung) { auth.showLogin(); return; }
    if (nguoiDung.role !== "LECTURER") { auth.openHome(); return; }
    state.user = nguoiDung; state.authEpoch++;
    $("teacher-app").hidden = false;
    $("teacher-nav").hidden = false;
    $("home-view").hidden = false;
    $("course-count").textContent = "Đang tải danh sách lớp học phần…";
    $("today-label").textContent = "Hôm nay · " + day();
    const generation = state.authEpoch;
    try {
      const classes = await api("/api/student-classes");
      if (generation !== state.authEpoch) return;
      state.classes = classes.classes;
      await taiDanhSachHocPhan();
      if (generation === state.authEpoch) await navigate();
    } catch (error) { if (generation === state.authEpoch) notify(error.message, "error"); }
  }
  $("course-search").oninput = hienThiHocPhan; $("semester-filter").onchange = hienThiHocPhan;
  $("course-class-filter").onchange = hienThiHocPhan;
  $("student-search").oninput = hienThiSinhVien;
  const updateSessionFilters = () => {
    if (!state.course) return;
    sessionFilters.set(state.course.id, { query: $("session-search").value, status: $("session-filter").value });
    hienThiDanhSachSession();
  };
  $("session-search").oninput = updateSessionFilters;
  $("session-filter").onchange = updateSessionFilters;
  $("roster-search").oninput = hienThiDanhSachDiemDanh; $("roster-filter").onchange = hienThiDanhSachDiemDanh;
  $("courses-reload").onclick = async () => {
    try {
      const generation = state.authEpoch;
      const classes = await api("/api/student-classes");
      if (generation !== state.authEpoch) return;
      state.classes = classes.classes; await taiDanhSachHocPhan();
      if (location.hash.replace(/^#\/?/, "")) await navigate();
      notify("Đã tải lại danh sách lớp học phần.");
    } catch (error) { notify(error.message, "error"); }
  };
  $("course-reload").onclick = async () => {
    try { await taiDanhSachHocPhan(); await navigate(); }
    catch (error) { notify(error.message, "error"); }
  };
  formLopHocPhan = window.FormLopHocPhan({ $, state, api, taiDanhSachHocPhan, go, notify, message, mutate, fold, button });
  $("new-course").onclick = () => void formLopHocPhan.open();
  const excelImport = window.NhapHocPhanExcel({
    $, api, coursePath, message, notify, expire,
    refresh: async (courseId) => {
      const epoch = state.epoch;
      const classes = await api("/api/student-classes");
      if (epoch !== state.epoch) return;
      state.classes = classes.classes;
      await taiDanhSachHocPhan();
      if (state.course?.id === courseId && state.epoch === epoch) {
        await taiDuLieuHocPhan(courseId, epoch);
        if (state.epoch === epoch && state.session) await taiLaiDanhSachDiemDanh();
      }
    },
  });
  $("import-course-excel").onclick = () => {
    if (state.course) excelImport.open(state.course);
  };
  $("import-attendance-excel").onclick = () => {
    if (state.course && state.session?.status === "OPEN") excelImport.open(state.course);
  };
  $("import-class").onclick = async () => {
    const courseId = state.course.id, epoch = state.epoch;
    $("import-class").disabled = true;
    try {
    if (!await taiDuLieuHocPhan(courseId, epoch)) return;
    state.sourceReady = false; state.sourceSeq++;
    state.sourceStudents = [];
    $("import-form").reset(); $("source-rows").replaceChildren();
    $("source-class").replaceChildren(new Option("Chọn lớp sinh viên", ""));
    for (const item of state.classes) $("source-class").add(new Option(item.code + " · " + item.name, item.id));
    $("source-summary").textContent = state.classes.length ? "Chọn một lớp để xem danh sách trước khi thêm." : "Chưa có lớp sinh viên. Nhờ ADMIN tạo lớp và cấp tài khoản trước.";
    $("import-course-label").textContent = state.course.subjectName + " — " + state.course.name;
    $("history-note").hidden = false;
    $("include-open-session-label").hidden = !state.openSession;
    $("include-open-session-text").textContent = state.openSession ? "Thêm cả vào buổi đang mở: " + state.openSession.title : "";
    message("import-message", ""); controls(); $("import-dialog").showModal();
    } catch (error) { notify(error.message, "error"); }
    finally { controls(); }
  };
  function renderSourcePreview() {
    const enrolled = new Set(state.students.map((s) => s.studentId));
    const inOpen = new Set(state.openSession?.studentIds || []);
    const include = $("include-open-session").checked;
    const danhSachSinhVien = state.sourceStudents;
    $("source-rows").replaceChildren();
    const newCount = danhSachSinhVien.filter((s) => !enrolled.has(s.id)).length;
    const currentCount = danhSachSinhVien.filter((s) => !inOpen.has(s.id)).length;
    $("source-summary").textContent = danhSachSinhVien.length + " sinh viên đang hoạt động · " + newCount + " chưa ghi danh" +
      (include && state.openSession ? " · " + currentCount + " sẽ được bổ sung vào buổi đang mở" : " · Ghi danh mới áp dụng từ buổi sau");
    for (const sinhVien of danhSachSinhVien) {
      const row = document.createElement("tr"); cell(row, sinhVien.studentCode); cell(row, sinhVien.fullName);
      cell(row, inOpen.has(sinhVien.id) ? "Đã có trong buổi đang mở" : include && state.openSession ? "Bổ sung vào buổi đang mở" : enrolled.has(sinhVien.id) ? "Đã ghi danh" + (state.openSession ? " · từ buổi sau" : "") : "Ghi danh mới · từ buổi sau");
      $("source-rows").append(row);
    }
    if (!danhSachSinhVien.length) empty("source-rows", 3, "Lớp nguồn chưa có tài khoản sinh viên đang hoạt động.");
  }
  $("include-open-session").onchange = () => { if (state.sourceReady) renderSourcePreview(); };
  $("source-class").onchange = async () => {
    const classId = $("source-class").value; const epoch = state.epoch; const seq = ++state.sourceSeq;
    state.sourceReady = false; controls(); $("source-rows").replaceChildren(); message("import-message", "");
    if (!classId) { $("source-summary").textContent = "Hãy chọn lớp sinh viên."; return; }
    $("source-summary").textContent = "Đang tải sinh viên của lớp nguồn…";
    try {
      const data = await api("/api/student-classes/" + encodeURIComponent(classId) + "/students");
      if (epoch !== state.epoch || seq !== state.sourceSeq || !$("import-dialog").open) return;
      state.sourceStudents = data.students; renderSourcePreview();
      state.sourceReady = data.total > 0; controls();
    } catch (error) { if (epoch === state.epoch && seq === state.sourceSeq) { $("source-summary").textContent = "Chưa tải được lớp nguồn."; message("import-message", error.message, "error"); } }
  };
  $("import-form").onsubmit = (event) => {
    event.preventDefault(); if (!state.sourceReady) return;
    const classId = $("source-class").value; const courseId = state.course.id; const epoch = state.epoch;
    const include = $("include-open-session").checked;
    const targetSessionId = state.openSession?.id;
    void mutate("import-message", async () => {
      const data = await api(coursePath(courseId) + "/students/import", "POST", {
        studentClassId: classId,
        ...(include ? { includeInOpenSession: true, openSessionId: targetSessionId } : {}),
      });
      $("import-dialog").close();
      // Làm mới nhãn lớp và bộ lọc ngay sau khi thêm lớp nguồn, không cần F5.
      await taiDanhSachHocPhan();
      if (epoch === state.epoch) await taiDuLieuHocPhan(courseId, epoch);
      notify("Lớp " + data.studentClassCode + ": đã ghi danh " + data.addedCount + " sinh viên mới, giữ " + data.skippedCount + " người đã ghi danh. " +
        (data.appliedSessionId ? "Đã bổ sung " + data.openSessionAddedCount + " sinh viên vào buổi đang mở; các buổi cũ giữ nguyên." : "Sinh viên mới tham gia từ buổi sau. Danh sách các buổi đã mở giữ nguyên."));
    });
  };
  function trangThaiSinhVienChon(sinhVien) {
    const enrolled = sinhVien.alreadyEnrolled || state.students.some((s) => s.studentId === sinhVien.id);
    if (state.openSession?.studentIds.includes(sinhVien.id)) return { canSelect: false, text: "Đã có trong buổi đang mở" };
    if (enrolled && !$("individual-include").checked) return { canSelect: false, text: "Đã có trong học phần" + (state.openSession ? " · có thể bổ sung vào buổi đang mở" : "") };
    return { canSelect: true, text: $("individual-include").checked && state.openSession ? "Bổ sung vào buổi đang mở" : "Tham gia từ buổi sau" };
  }
  function hienThiSinhVienChon() {
    for (const [id, sinhVien] of state.individualSelected) if (!trangThaiSinhVienChon(sinhVien).canSelect) state.individualSelected.delete(id);
    $("individual-rows").replaceChildren();
    for (const sinhVien of state.individualResults) {
      const status = trangThaiSinhVienChon(sinhVien), row = document.createElement("tr"), check = document.createElement("input");
      check.type = "checkbox"; check.setAttribute("aria-label", "Chọn " + sinhVien.studentCode + " · " + sinhVien.fullName);
      check.checked = state.individualSelected.has(sinhVien.id); check.disabled = !status.canSelect;
      check.onchange = () => {
        if (check.checked && state.individualSelected.size >= 50) { check.checked = false; message("individual-message", "Mỗi lượt chọn tối đa 50 sinh viên.", "error"); return; }
        if (check.checked) state.individualSelected.set(sinhVien.id, sinhVien); else state.individualSelected.delete(sinhVien.id);
        message("individual-message", ""); hienThiSinhVienChon();
      };
      cell(row, check); cell(row, sinhVien.studentCode); cell(row, sinhVien.fullName); cell(row, sinhVien.studentClassCode || "Chưa có lớp"); cell(row, status.text);
      $("individual-rows").append(row);
    }
    if (!state.individualResults.length) empty("individual-rows", 5, "Chưa có kết quả. Nhập MSSV hoặc họ tên rồi bấm Tìm sinh viên.");
    $("individual-selected").replaceChildren();
    for (const sinhVien of state.individualSelected.values()) {
      const remove = button(sinhVien.studentCode + " · " + sinhVien.fullName + " ×", () => { state.individualSelected.delete(sinhVien.id); hienThiSinhVienChon(); });
      remove.setAttribute("aria-label", "Bỏ chọn " + sinhVien.studentCode + " · " + sinhVien.fullName); $("individual-selected").append(remove);
    }
    $("individual-selected-count").textContent = "Đã chọn: " + state.individualSelected.size + " / 50";
    controls();
  }
  async function timSinhVienRiengLe() {
    if (state.mutation) return;
    const query = $("individual-query").value.trim(), epoch = state.epoch, seq = ++state.individualSeq;
    state.individualLoading = false; controls();
    if (query.length < 2) { message("individual-message", "Nhập ít nhất 2 ký tự MSSV hoặc họ tên.", "error"); return; }
    const courseId = state.course.id;
    state.individualLoading = true; controls(); message("individual-message", "");
    $("individual-search-summary").textContent = "Đang tìm sinh viên…";
    try {
      const data = await api(coursePath(courseId) + "/students/search?q=" + encodeURIComponent(query));
      if (epoch !== state.epoch || seq !== state.individualSeq || !$("individual-dialog").open) return;
      state.individualResults = data.students;
      $("individual-search-summary").textContent = data.students.length ? (data.hasMore ? "Hiện 20 kết quả đầu. Nhập thêm MSSV hoặc họ tên để tìm chính xác hơn." : "Có " + data.students.length + " sinh viên phù hợp.") : "Không tìm thấy sinh viên đang hoạt động. Hãy kiểm tra MSSV/họ tên; tài khoản cần được Admin tạo trước.";
      hienThiSinhVienChon();
    } catch (error) {
      if (epoch === state.epoch && seq === state.individualSeq) { state.individualResults = []; hienThiSinhVienChon(); $("individual-search-summary").textContent = "Chưa tìm được sinh viên."; message("individual-message", error.message, "error"); }
    } finally { if (seq === state.individualSeq) { state.individualLoading = false; controls(); } }
  }
  $("add-individual").onclick = async () => {
    const courseId = state.course.id, epoch = state.epoch;
    $("add-individual").disabled = true;
    try {
      if (!await taiDuLieuHocPhan(courseId, epoch)) return;
      state.individualSeq++; state.individualLoading = false; state.individualResults = []; state.individualSelected.clear();
      $("individual-form").reset(); $("individual-course-label").textContent = state.course.subjectName + " — " + state.course.name;
      $("individual-include-label").hidden = !state.openSession;
      $("individual-include-text").textContent = state.openSession ? "Thêm cả vào buổi đang mở: " + state.openSession.title : "";
      $("individual-search-summary").textContent = "Có thể tìm không dấu. Chọn nhiều sinh viên qua các lượt tìm rồi xác nhận một lần.";
      message("individual-message", ""); hienThiSinhVienChon(); $("individual-dialog").showModal(); $("individual-query").focus();
    } catch (error) { notify(error.message, "error"); }
    finally { controls(); }
  };
  $("individual-search-button").onclick = () => void timSinhVienRiengLe();
  $("individual-query").addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); void timSinhVienRiengLe(); } });
  $("individual-query").oninput = () => {
    state.individualSeq++; state.individualLoading = false; state.individualResults = [];
    $("individual-search-summary").textContent = "Bấm Tìm sinh viên hoặc Enter để tìm. Các sinh viên đã chọn vẫn được giữ lại.";
    hienThiSinhVienChon();
  };
  $("individual-include").onchange = hienThiSinhVienChon;
  $("individual-dialog").addEventListener("close", () => { state.individualSeq++; state.individualLoading = false; state.individualResults = []; state.individualSelected.clear(); controls(); });
  $("individual-form").onsubmit = (event) => {
    event.preventDefault(); if (!state.individualSelected.size) return;
    const courseId = state.course.id, epoch = state.epoch, studentIds = [...state.individualSelected.keys()];
    const include = $("individual-include").checked, openSessionId = state.openSession?.id;
    void mutate("individual-message", async () => {
      const data = await api(coursePath(courseId) + "/students", "POST", { studentIds, ...(include ? { includeInOpenSession: true, openSessionId } : {}) });
      $("individual-dialog").close();
      await taiDanhSachHocPhan(); if (epoch === state.epoch) await taiDuLieuHocPhan(courseId, epoch);
      notify("Đã thêm " + data.addedCount + " sinh viên mới vào học phần; " + data.skippedCount + " người đã có được giữ nguyên. " +
        (data.appliedSessionId ? "Bổ sung " + data.openSessionAddedCount + " sinh viên vào buổi đang mở. Các buổi đã đóng giữ nguyên." : "Sinh viên mới tham gia từ buổi sau; danh sách các buổi đã mở giữ nguyên."));
    });
  };
  $("new-session").onclick = () => {
    $("session-form").reset(); $("session-form").elements.title.value = "Buổi " + (state.sessions.length + 1);
    $("session-context").textContent = "Môn học: " + state.course.subjectName + "\nNhóm học phần: " + state.course.name + "\nLớp sinh viên: " + tomTatLopSinhVien(state.course) + "\nHọc kỳ: " + state.course.semester;
    $("session-day").textContent = "Ngày: " + day() + ". Ngày giờ mở được ghi nhận khi bấm Mở điểm danh.";
    message("session-form-message", ""); $("session-dialog").showModal();
  };
  $("session-form").onsubmit = (event) => {
    event.preventDefault(); const title = event.target.elements.title.value.trim(); const courseId = state.course.id;
    if (!title) { message("session-form-message", "Hãy nhập tên buổi.", "error"); return; }
    void mutate("session-form-message", async () => {
      const data = await api(coursePath(courseId) + "/attendance-sessions", "POST", { title });
      $("session-dialog").close(); go("/course/" + courseId + "/session/" + data.attendanceSession.id);
    });
  };
  $("manual-form").onsubmit = (event) => {
    event.preventDefault(); const target = manualTarget; const note = event.target.elements.note.value.trim();
    if (!target || target.epoch !== state.epoch) return;
    if (!note || note.length > 300) { message("manual-message", "Lý do phải có từ 1 đến 300 ký tự.", "error"); return; }
    void mutate("manual-message", async () => {
      const data = await api(sessionPath(target.courseId, target.sessionId) + "/records/manual", "POST", { studentId: target.studentId, note });
      $("manual-dialog").close();
      if (target.epoch === state.epoch) { await taiLaiDanhSachDiemDanh(); notify(data.message); }
    });
  };
  $("close-session").onclick = () => {
    $("close-context").textContent = state.session.title + " · " + state.course.subjectName + " — " + state.course.name;
    message("close-message", ""); $("close-dialog").showModal();
  };
  $("close-form").onsubmit = (event) => {
    event.preventDefault(); const path = currentPath(); const epoch = state.epoch;
    void mutate("close-message", async () => {
      const data = await api(path + "/close", "PATCH", {});
      $("close-dialog").close();
      if (epoch === state.epoch) {
        state.session = data.attendanceSession; state.wantQr = false;
        stopSocket(); hienThiDiemDanh(); await taiLaiDanhSachDiemDanh(); notify(data.message);
      }
    });
  };
  function toggleQr() {
    if (state.session?.status !== "OPEN") return;
    state.wantQr = !state.wantQr;
    clearQr(state.wantQr ? "Đang chờ QR mới…" : "QR đang được ẩn. Buổi điểm danh vẫn mở.");
    if (state.wantQr && !state.socket?.connected) connectSocket();
    controls();
  }
  $("toggle-qr").onclick = toggleQr;
  $("presentation-toggle-qr").onclick = toggleQr;
  $("present-qr").onclick = () => {
    if (state.session?.status !== "OPEN") return;
    if (state.wantQr && !state.socket?.connected) connectSocket();
    $("presentation-dialog").showModal();
    $("presentation-stage").requestFullscreen?.().catch(() => {});
  };
  $("presentation-dialog").addEventListener("close", () => {
    if (document.fullscreenElement === $("presentation-stage")) void document.exitFullscreen().catch(() => {});
  });
  document.addEventListener("fullscreenchange", () => {
    const dialog = $("presentation-dialog");
    const full = document.fullscreenElement === $("presentation-stage");
    if (projectionFullscreen && !full && dialog.open) dialog.close();
    projectionFullscreen = full;
  });
  $("reconnect").onclick = connectSocket;
  $("presentation-reconnect").onclick = connectSocket;
  $("jump-to-roster").onclick = () => $("attendance-roster").focus();
  $("roster-reload").onclick = () => void taiLaiDanhSachDiemDanh();
  $("copy-payload").onclick = async () => {
    if (!state.qr || remaining() <= 0) return;
    try { await navigator.clipboard.writeText($("qr-payload").value); notify("Đã sao chép dữ liệu QR đang có hiệu lực."); }
    catch { $("qr-payload").focus(); $("qr-payload").select(); notify("Hãy bấm Ctrl+C để sao chép phần dữ liệu đã chọn."); }
  };
  $("export-excel").onclick = async () => {
    if (exportBusy || !state.session) return;
    const epoch = state.epoch; const path = currentPath(); exportBusy = true; controls();
    try {
      const response = await fetch(path + "/export.xlsx", { credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(30000) });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (response.status === 401 && epoch === state.epoch) expire();
        throw new Error(data.message || "Không xuất được Excel.");
      }
      const blob = await response.blob(); if (epoch !== state.epoch) return;
      const disposition = response.headers.get("Content-Disposition") || "";
      const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || "DiemDanh.xlsx";
      const url = URL.createObjectURL(blob); const link = document.createElement("a");
      link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000); notify("Đã tải file " + filename);
    } catch (error) { if (epoch === state.epoch) notify(error.message, "error"); }
    finally { exportBusy = false; controls(); }
  };
  $("delete-course-form").onsubmit = (event) => {
  event.preventDefault();

  const target = deleteCourseTarget;

  if (
    !target ||
    !target.counts ||
    target.authEpoch !== state.authEpoch
  ) {
    return;
  }

  const confirmationText =
    $("delete-course-confirm").value
      .trim()
      .normalize("NFC");

  if (confirmationText !== "XÓA") {
    message(
      "delete-course-message",
      "Hãy nhập đúng chữ XÓA.",
      "error"
    );
    return;
  }

  if (target.hasOpenSession) {
    message(
      "delete-course-message",
      "Hãy kết thúc buổi đang mở trước khi xóa.",
      "error"
    );
    return;
  }

  void mutate("delete-course-message", async () => {
    const data = await api(
      coursePath(target.id),
      "DELETE",
      {
        confirmationText,
        expectedCounts: target.counts,
      }
    );

    if (target.authEpoch !== state.authEpoch) return;

    $("delete-course-dialog").close();

    await taiDanhSachHocPhan();

    if (target.authEpoch === state.authEpoch) {
      notify(
        data.message +
        " Đã xóa " +
        data.deletedCounts.sessions +
        " buổi, " +
        data.deletedCounts.records +
        " kết quả và " +
        data.deletedCounts.enrollments +
        " ghi danh."
      );
    }
  });
};

$("delete-course-confirm").oninput = controls;

$("delete-course-dialog").addEventListener("close", () => {
  deleteCourseTarget = null;
  $("delete-course-confirm").value = "";
  controls();
});
  for (const item of document.querySelectorAll("[data-close]")) item.addEventListener("click", () => $(item.dataset.close).close());
  for (const dialog of document.querySelectorAll("dialog:not(.presentation)")) dialog.addEventListener("cancel", (event) => { if (state.mutation) event.preventDefault(); });
  window.addEventListener("hashchange", () => {
    window.scrollTo({ top: 0 });
    void navigate();
  });
  window.addEventListener("pagehide", stopSocket);
  document.addEventListener("visibilitychange", () => {
    if (!state.session || !state.user) return;
    clearQr(document.hidden ? "QR tạm ẩn khi rời trang." : state.wantQr ? "Đang chờ QR mới…" : "QR đang được ẩn.");
    if (!document.hidden) { void taiLaiDanhSachDiemDanh(); if (state.wantQr && !state.socket?.connected) connectSocket(); }
  });
  setInterval(() => {
    if (!state.qr) return;
    const milliseconds = remaining();
    if (milliseconds <= 0) { clearQr("Đang chờ QR mới…"); return; }
    const text = "Mã còn hiệu lực khoảng " + Math.ceil(milliseconds / 1000) + " giây";
    $("qr-countdown").textContent = text; $("presentation-countdown").textContent = text;
  }, 250);
  // Kiểm tra bổ sung cả phiên đã đóng để nhận bổ sung thủ công từ tab khác.
  setInterval(() => { if (state.user && state.session && !document.hidden) void taiLaiDanhSachDiemDanh(); }, 15000);

  try { await khoiTaoNguoiDung(await auth.sync()); }
  catch (error) { message("qa-auth-status", error.message, "error"); }
});
