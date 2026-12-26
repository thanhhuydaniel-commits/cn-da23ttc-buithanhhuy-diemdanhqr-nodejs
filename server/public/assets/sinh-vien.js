(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const auth = window.AttendanceAuth;
  const api = auth.request;
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const date = (value) => value ? new Date(value).toLocaleString("vi-VN", { hour12: false }) : "—";
  const fold = (value) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  const labels = { PRESENT: ["Có mặt", "present"], ABSENT: ["Vắng", "absent"], NOT_RECORDED: ["Chưa điểm danh", "pending"] };
  const badge = (result) => `<span class="badge ${labels[result][1]}">${labels[result][0]}</span>`;
  let data = null, view = "home", selectedSession = null, loading = false, epoch = 0;
  let initializing = false, authReady = false, scanUnavailable = false;
  let historyTarget = null, latestReceipt = null;
  let scanner = null, running = false, starting = false, cameraEpoch = 0, stopping = null;
  let submitting = false, lastText = "", lastAttempt = 0, cachedFingerprint = null;

  function getDeviceFingerprint() {
    if (cachedFingerprint) return cachedFingerprint;
    cachedFingerprint = (async () => {
      let tz = "";
      try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { tz = ""; }
      const raw = [
        navigator.userAgent || "",
        navigator.platform || "",
        navigator.language || "",
        String(navigator.hardwareConcurrency || ""),
        String(navigator.maxTouchPoints ?? ""),
        `${window.screen?.width || 0}x${window.screen?.height || 0}`,
        String(window.devicePixelRatio || 1),
        tz,
      ].join("|");
      if (window.crypto?.subtle) {
        try {
          const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
          return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
        } catch {}
      }
      let h1 = 0xdeadbeef ^ raw.length, h2 = 0x41c6ce57 ^ raw.length;
      for (let i = 0; i < raw.length; i += 1) {
        const ch = raw.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
      }
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
      return `fb_${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
    })();
    return cachedFingerprint;
  }

  function notice(id, message = "", kind = "") {
    $(id).textContent = message;
    $(id).className = `notice ${kind}`;
  }

  function showInitialProblem(message) {
    notice("global-status", message, "error");
    $("retry-student").hidden = false;
  }

  function updateScanControls() {
    $("scan-view").toggleAttribute("data-session-unavailable", scanUnavailable);
    $("start-camera").disabled = scanUnavailable || running || starting || submitting;
    $("submit-qr").disabled = scanUnavailable || submitting;
  }

  async function stopCamera() {
    cameraEpoch += 1;
    if (stopping) return stopping;
    stopping = (async () => {
      if (running && scanner) {
        try {
          await scanner.stop();
          scanner.clear();
        } catch {
          // Dừng sớm có thể xảy ra trước khi thư viện tạo xong canvas.
          const reader = $("reader");
          const stream = reader.querySelector("video")?.srcObject;
          stream?.getTracks().forEach((track) => track.stop());
          reader.replaceChildren();
          scanner = null;
        }
        running = false;
      }
      $("camera-placeholder").hidden = false;
      $("stop-camera").hidden = true;
      updateScanControls();
    })();
    try { await stopping; } finally { stopping = null; }
  }

  function signedOut() {
    epoch += 1; data = null; selectedSession = null;
    authReady = false; latestReceipt = null;
    void stopCamera();
    $("student-content").hidden = true; $("student-nav").hidden = true;
    auth.showLogin();
  }

  function options(id, values, allText) {
    const previous = $(id).value;
    $(id).innerHTML = `<option value="">${allText}</option>` + values.map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join("");
    if (values.some(([value]) => value === previous)) $(id).value = previous;
  }

  function hienThiHocPhan() {
    if (!data) return;
    const query = fold($("course-search").value.trim()), semester = $("semester-filter").value;
    const danhSachHocPhanChon = data.courses.filter((c) => (!semester || c.semester === semester) && fold(`${c.subjectCode} ${c.subjectName} ${c.name} ${c.lecturerName}`).includes(query));
    $("course-count").textContent = `${danhSachHocPhanChon.length} / ${data.courses.length} lớp`;
    $("course-list").innerHTML = danhSachHocPhanChon.length ? danhSachHocPhanChon.map((c) => {
      const open = c.sessions.find((s) => s.status === "OPEN");
      const present = c.sessions.filter((s) => s.result === "PRESENT").length;
      const attendance = c.sessions.length
        ? `Có mặt ${present} / ${c.sessions.length} buổi trong danh sách của bạn`
        : "Chưa có buổi điểm danh dành cho bạn.";
      return `<article class="course-card" data-course-id="${esc(c.id)}">
        <header>
          <p class="course-meta">${esc(c.subjectCode || "Môn học")} · ${esc(c.semester)}</p>
          <h3>${esc(c.subjectName)}</h3>
          <p class="course-group">${esc(c.name)}</p>
        </header>
        <div class="course-details">
          <p>Giảng viên: ${esc(c.lecturerName)}</p>
          <p class="muted">${esc(c.scheduleNote || "Chưa có ghi chú lịch học")}</p>
          <p class="small muted">${attendance}</p>
        </div>
        ${open ? badge(open.result) : c.hasPendingOpenSession ? '<p class="course-note small">Bạn tham gia từ buổi sau. Nếu cần điểm danh buổi đang mở, hãy liên hệ giảng viên.</p>' : ""}
        <div class="card-actions">
          ${open && open.result !== "PRESENT" ? `<button class="primary" data-scan="${esc(open.id)}">Quét điểm danh</button>` : ""}
          <button data-history="${esc(c.id)}">Xem lịch sử</button>
        </div>
      </article>`;
    }).join("") : `<p class="empty">${data.courses.length ? "Không có lớp phù hợp bộ lọc." : "Bạn chưa được thêm vào lớp học phần. Hãy liên hệ giảng viên để được thêm vào lớp."}</p>`;
  }

  function renderHistory() {
    if (!data) return;
    $("history-filters").hidden = Boolean(historyTarget);
    $("history-all").hidden = !historyTarget;
    if (historyTarget) {
      const confirmation = latestReceipt?.sessionId === historyTarget ? latestReceipt : null;
      const found = lookup(historyTarget) || confirmation?.found;
      const session = confirmation ? {
        ...found?.session,
        id: historyTarget,
        result: "PRESENT",
        attendedAt: confirmation.record.attendedAt,
        method: confirmation.record.method,
      } : found?.session;
      $("history-count").textContent = session ? "1 buổi đang xem" : "";
      $("history-list").innerHTML = session
        ? historyRow(found?.course, session, true)
        : '<p class="empty">Không tìm thấy buổi điểm danh này trong lịch sử của bạn.</p>';
      return;
    }
    const semester = $("history-semester").value;
    const danhSachHocPhanChon = data.courses.filter((c) => !semester || c.semester === semester);
    options("history-course", danhSachHocPhanChon.map((c) => [c.id, `${c.subjectName} · ${c.name}`]), "Tất cả lớp học phần");
    const courseId = $("history-course").value, result = $("history-result").value;
    const rows = danhSachHocPhanChon.filter((c) => !courseId || c.id === courseId)
      .flatMap((hocPhanChon) => hocPhanChon.sessions.map((session) => ({ course: hocPhanChon, session })))
      .filter(({ session }) => !result || session.result === result)
      .sort((a, b) => new Date(b.session.openedAt) - new Date(a.session.openedAt));
    $("history-count").textContent = `${rows.length} buổi phù hợp`;
    $("history-list").innerHTML = rows.length
      ? rows.map(({ course, session }) => historyRow(course, session)).join("")
      : '<p class="empty">Chưa có buổi học phù hợp để hiển thị.</p>';
  }

  function historyRow(course, session, highlighted = false) {
    return `<article class="history-row${highlighted ? " history-row--highlighted" : ""}" data-history-session="${esc(session.id)}"${highlighted ? ' tabindex="-1" aria-label="Buổi điểm danh đang xem"' : ""}>
      <div>
        ${highlighted ? '<p class="history-highlight-label">Buổi điểm danh đang xem</p>' : ""}
        <h3>${esc(course?.subjectName || "Buổi điểm danh")}</h3>
        ${course ? `<p>${esc(session.title)} · ${esc(course.name)}</p>
        <p class="muted">${esc(course.semester)} · ${session.status === "OPEN" ? "Đang mở" : "Đã đóng"}</p>
        <p class="muted">Mở lúc ${esc(date(session.openedAt))}</p>` : ""}
      </div>
      <div class="result">
        ${badge(session.result)}
        <p class="muted">${session.attendedAt ? `${esc(date(session.attendedAt))}<br>${session.method === "MANUAL" ? "Giảng viên ghi nhận" : "Quét QR"}` : "Chưa có thời gian ghi nhận"}</p>
      </div>
    </article>`;
  }

  function lookup(sessionId) {
    for (const hocPhanChon of data?.courses || []) {
      const session = hocPhanChon.sessions.find((s) => s.id === sessionId);
      if (session) return { course: hocPhanChon, session };
    }
    return null;
  }

  function focusHistoryTarget() {
    const target = $("history-list").querySelector(".history-row--highlighted") || $("history-title");
    target.focus();
  }

  function visibleAttendanceControl() {
    return $("open-sessions").querySelector("button[data-scan]")
      || ($("no-open-sessions").hidden ? $("refresh") : $("refresh-sessions"));
  }

  function restoreOverviewFocus(previous, region, courseId) {
    if (document.activeElement === previous && !previous.closest("[hidden]")) return;
    if (previous === $("refresh-sessions")) {
      visibleAttendanceControl().focus();
      return;
    }
    if (!region) return;
    const attribute = ["data-scan", "data-history", "data-history-session"].find((name) => previous.hasAttribute(name));
    const replacement = attribute && region.querySelector(`[${attribute}="${CSS.escape(previous.getAttribute(attribute))}"]`);
    const courseHistory = courseId && region.querySelector(`[data-history="${CSS.escape(courseId)}"]`);
    const fallback = {
      "open-sessions": visibleAttendanceControl(),
      "course-list": $("course-search"),
      "history-list": historyTarget ? $("history-all") : $("history-semester"),
    }[region.id];
    (replacement || courseHistory || fallback).focus({ preventScroll: Boolean(replacement) });
  }

  function blockSelectedScan(message) {
    if (scanUnavailable) return;
    const needsFocus = document.activeElement.closest(".scan-actions, .test-input");
    scanUnavailable = true;
    $("choose-session").hidden = false;
    notice("scan-status", message, "error");
    updateScanControls();
    void stopCamera();
    if (needsFocus) $("choose-session").focus();
  }

  function checkSelectedScan() {
    if (!selectedSession) return;
    const found = lookup(selectedSession);
    if (found?.session.status !== "OPEN") {
      blockSelectedScan(found
        ? "Buổi đã đóng. Hãy chọn buổi điểm danh khác."
        : "Bạn không còn trong danh sách của buổi này. Hãy chọn buổi điểm danh khác.");
    }
  }

  function render() {
    const focused = document.activeElement;
    const focusedRegion = focused.closest("#open-sessions, #course-list, #history-list");
    const focusedCourse = focused.closest("[data-course-id]")?.dataset.courseId;
    const { student: s, summary } = data;
    $("profile").textContent = `${s.fullName} · MSSV ${s.studentCode}${s.studentClass ? ` · ${s.studentClass.code}` : ""}`;
    const stats = [
      [summary.courses, "Lớp học phần", "courses"],
      [summary.open, "Buổi đang mở", "open"],
      [summary.present, "Buổi có mặt", "present"],
      [summary.absent, "Buổi vắng", "absent"],
    ];
    $("stats").innerHTML = stats.map(([value, label, kind]) => `<div class="stat stat--${kind}"><span>${label}</span><strong>${esc(value)}</strong></div>`).join("");
    const semesters = [...new Set(data.courses.map((c) => c.semester))].map((s) => [s, s]);
    options("semester-filter", semesters, "Tất cả học kỳ");
    options("history-semester", semesters, "Tất cả học kỳ");
    const open = data.courses.flatMap((hocPhanChon) => hocPhanChon.sessions.filter((s) => s.status === "OPEN").map((session) => ({ course: hocPhanChon, session })));
    $("open-panel").hidden = !open.length;
    $("no-open-sessions").hidden = Boolean(open.length);
    $("open-sessions").innerHTML = open.map(({ course: c, session: s }) => `<article class="open-row">
      <div>
        <h4>${esc(c.subjectName)} · ${esc(c.name)}</h4>
        <p>${esc(s.title)} · ${esc(date(s.openedAt))}</p>
      </div>
      ${s.result === "PRESENT" ? badge(s.result) : `<button class="primary" data-scan="${esc(s.id)}">Quét điểm danh</button>`}
    </article>`).join("");
    hienThiHocPhan(); renderHistory();
    $("updated-at").textContent = `Cập nhật lúc ${new Date(data.serverTime).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
    checkSelectedScan();
    restoreOverviewFocus(focused, focusedRegion, focusedCourse);
  }

  async function load(silent = false) {
    if (loading) return;
    loading = true;
    const refreshButtons = [$("refresh"), $("refresh-sessions")];
    if (!silent) refreshButtons.forEach((button) => button.setAttribute("aria-disabled", "true"));
    const current = epoch;
    const initial = $("student-content").hidden;
    const previousData = data;
    try {
      const result = await api("/api/student/overview");
      if (current !== epoch) return;
      data = result; render();
      $("student-content").hidden = false; $("student-nav").hidden = false;
      $("retry-student").hidden = true;
      notice("global-status"); route();
      if (initial && historyTarget) focusHistoryTarget();
    } catch (error) {
      if (current !== epoch) return;
      data = previousData;
      if (error.status === 401) signedOut();
      else if (error.status === 403) auth.openHome();
      else if (initial) showInitialProblem("Chưa tải được dữ liệu điểm danh. Hãy kiểm tra kết nối rồi chọn Thử lại.");
      else notice("global-status", silent ? "Chưa cập nhật được dữ liệu mới. Kiểm tra kết nối hoặc bấm Tải lại." : error.message, "error");
    } finally {
      loading = false;
      if (!silent) refreshButtons.forEach((button) => button.removeAttribute("aria-disabled"));
    }
  }

  function route() {
    const [path, query] = location.hash.split("?");
    const next = path === "#/scan" ? "scan" : path === "#/history" ? "history" : "home";
    const nextHistoryTarget = next === "history" ? new URLSearchParams(query).get("session") : null;
    const historyChanged = next === "history" && (view !== next || historyTarget !== nextHistoryTarget);
    const returningToFilters = !nextHistoryTarget && document.activeElement === $("history-all");
    if (next !== "scan" && view === "scan") void stopCamera();
    view = next; historyTarget = nextHistoryTarget;
    for (const item of ["home", "scan", "history"]) $(`${item}-view`).hidden = item !== view;
    $("page-title").textContent = { home: "Tổng quan điểm danh", scan: "Quét QR điểm danh", history: "Lịch sử điểm danh" }[view];
    document.querySelectorAll("#student-nav a").forEach((a) => {
      if (a.dataset.view === view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    if (historyChanged && data) {
      renderHistory();
      if (historyTarget) focusHistoryTarget();
      else if (returningToFilters) $("history-semester").focus();
    }
  }

  function selectScan(sessionId = null) {
    selectedSession = sessionId; $("receipt").hidden = true;
    scanUnavailable = false; $("choose-session").hidden = true;
    const found = lookup(sessionId);
    $("scan-context").textContent = found ? `${found.course.subjectName} · ${found.course.name} — ${found.session.title}` : "";
    notice("scan-status");
    location.hash = "/scan"; route();
    checkSelectedScan();
    updateScanControls();
  }

  function parseQr(text) {
    if (typeof text !== "string" || text.length > 1000) throw new Error("Dữ liệu QR không hợp lệ.");
    let qr;
    try { qr = JSON.parse(text); } catch { throw new Error("Đây không phải mã QR điểm danh. Hãy quét mã đang chiếu trong lớp."); }
    if (!qr || qr.type !== "attendance" || qr.version !== 1 || typeof qr.attendanceSessionId !== "string" || !/^[a-f0-9]{24}$/i.test(qr.attendanceSessionId) || typeof qr.token !== "string" || qr.token.length > 100 || !/^v1\.(?:0|[1-9][0-9]{0,12})\.[a-f0-9]{64}$/i.test(qr.token)) throw new Error("Dữ liệu QR điểm danh không hợp lệ.");
    if (selectedSession && qr.attendanceSessionId !== selectedSession) throw new Error("Mã QR thuộc buổi học khác. Hãy kiểm tra môn và nhóm trước khi quét.");
    return qr;
  }

  async function submit(text) {
    if (!data || scanUnavailable || submitting || view !== "scan" || document.hidden) return;
    if (text === lastText && Date.now() - lastAttempt < 2200) return;
    lastText = text; lastAttempt = Date.now();
    $("receipt").hidden = true;
    let qr;
    try { qr = parseQr(text); } catch (error) { notice("scan-status", error.message, "error"); return; }
    submitting = true; updateScanControls();
    const current = epoch;
    notice("scan-status", "Đang chờ máy chủ xác nhận…");
    try {
      const deviceFingerprint = await getDeviceFingerprint();
      const result = await api(`/api/attendance-sessions/${qr.attendanceSessionId}/records`, "POST", { token: qr.token, deviceFingerprint });
      if (current !== epoch) return;
      const found = lookup(qr.attendanceSessionId);
      await stopCamera();
      if (current !== epoch) return;
      const ketQua = result.attendanceRecord;
      latestReceipt = { sessionId: qr.attendanceSessionId, found, record: ketQua };
      $("receipt").innerHTML = `<div class="receipt-icon" aria-hidden="true">✓</div><h2>${result.alreadyRecorded ? "Bạn đã điểm danh buổi này" : "Điểm danh thành công"}</h2><p>${result.alreadyRecorded ? "Kết quả trước đó được giữ nguyên." : "Kết quả đã được lưu trên hệ thống."}</p><dl><dt>Môn / nhóm</dt><dd>${esc(found ? `${found.course.subjectName} · ${found.course.name}` : "Xem môn và nhóm trong lịch sử")}</dd><dt>Buổi học</dt><dd>${esc(found?.session.title || qr.attendanceSessionId)}</dd><dt>Thời gian ghi nhận</dt><dd>${esc(date(ketQua.attendedAt))}</dd><dt>Hình thức</dt><dd>${ketQua.method === "MANUAL" ? "Giảng viên ghi nhận" : "Quét QR"}</dd></dl><a class="button primary" href="#/history?session=${esc(qr.attendanceSessionId)}">Xem lịch sử của tôi</a>`;
      $("receipt").hidden = false;
      if (!scanUnavailable) notice("scan-status", result.message, "success");
      $("qr-text").value = "";
      await load(true);
      if (view === "scan" && !document.hidden) $("receipt").scrollIntoView({ block: "start", behavior: "smooth" });
    } catch (error) {
      if (current !== epoch) return;
      if (error.status === 401) signedOut();
      else if (qr.attendanceSessionId === selectedSession && (error.status === 409 || error.status === 404)) {
        blockSelectedScan(`${error.message} Hãy chọn buổi điểm danh khác.`);
      }
      else {
        if (error.code !== "EXPIRED_TOKEN" && error.status) await stopCamera();
        const message = error.status ? error.message : "Chưa nhận được xác nhận từ máy chủ. Kiểm tra lịch sử hoặc quét lại; hệ thống chỉ ghi nhận một lần cho mỗi buổi.";
        if (!scanUnavailable) notice("scan-status", message, "error");
      }
    } finally {
      submitting = false; updateScanControls();
    }
  }

  async function startScanner(onScan, onPlaybackError) {
    const reader = $("reader");
    const append = reader.append;
    // html5-qrcode 2.3.8 gọi play() ngay sau append và bỏ qua Promise.
    // Theo dõi riêng video của bộ quét để xử lý cả khi người dùng rời màn hình.
    reader.append = (...children) => {
      const video = children.find((child) => child instanceof HTMLVideoElement);
      if (video) {
        const play = video.play.bind(video);
        video.play = () => {
          const playback = play();
          void playback.catch(onPlaybackError);
          return playback;
        };
      }
      append.apply(reader, children);
    };
    try {
      await scanner.start({ facingMode: "environment" }, { fps: 10 }, onScan, () => {});
    } finally {
      delete reader.append;
    }
  }

  async function startCamera() {
    if (!data || scanUnavailable || running || starting || submitting || view !== "scan" || document.hidden) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      notice("scan-status", "Camera cần đường dẫn HTTPS trên điện thoại. Hãy mở đường dẫn HTTPS tạm của hệ thống.", "error"); return;
    }
    if (!window.Html5Qrcode) { notice("scan-status", "Chưa tải được máy quét QR. Hãy tải lại trang.", "error"); return; }
    starting = true; updateScanControls(); $("receipt").hidden = true;
    notice("scan-status", "Đang mở camera… Hãy cho phép sử dụng camera nếu trình duyệt hỏi.");
    const initialStop = stopCamera();
    const current = cameraEpoch;
    try {
      await initialStop;
      if (current !== cameraEpoch || scanUnavailable || view !== "scan" || document.hidden || !data) return;
      scanner ||= new Html5Qrcode("reader", { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
      await startScanner((text) => {
        if (current === cameraEpoch) void submit(text);
      }, () => {
        if (current !== cameraEpoch) return;
        void stopCamera();
        notice("scan-status", "Không hiển thị được video camera. Hãy bật camera lại.", "error");
      });
      running = true;
      if (current !== cameraEpoch || scanUnavailable || view !== "scan" || document.hidden || !data) { await stopCamera(); return; }
      $("camera-placeholder").hidden = true; $("stop-camera").hidden = false;
      notice("scan-status", "Camera đã sẵn sàng. Hướng vào mã QR đang chiếu trong lớp.");
    } catch (error) {
      if (current === cameraEpoch) notice("scan-status", /NotAllowed|Permission|denied/i.test(String(error)) ? "Chưa được phép sử dụng camera. Mở quyền camera trong trình duyệt rồi thử lại." : "Không mở được camera. Kiểm tra camera có đang được ứng dụng khác sử dụng rồi thử lại.", "error");
    } finally { starting = false; updateScanControls(); }
  }

  async function initialize() {
    if (initializing) return;
    const retry = $("retry-student");
    const fromRetry = document.activeElement === retry;
    initializing = true;
    retry.setAttribute("aria-disabled", "true");
    notice("global-status", "Đang tải dữ liệu điểm danh…");
    try {
      if (!authReady) {
        const user = await auth.sync();
        if (!user) { signedOut(); return; }
        if (user.role !== "STUDENT") { auth.openHome(); return; }
        authReady = true;
      }
      await load();
    } catch {
      showInitialProblem("Chưa xác minh được phiên đăng nhập. Hãy kiểm tra kết nối rồi chọn Thử lại.");
    } finally {
      initializing = false;
      retry.removeAttribute("aria-disabled");
      if (fromRetry && retry.hidden && data && document.activeElement === document.body) $("page-title").focus();
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("retry-student").addEventListener("click", () => void initialize());
    for (const id of ["refresh", "refresh-sessions"]) $(id).addEventListener("click", () => void load());
    $("course-search").addEventListener("input", hienThiHocPhan);
    $("semester-filter").addEventListener("change", hienThiHocPhan);
    for (const id of ["history-semester", "history-course", "history-result"]) $(id).addEventListener("change", renderHistory);
    $("student-content").addEventListener("click", (event) => {
      const scan = event.target.closest("[data-scan]");
      if (scan) { selectScan(scan.dataset.scan); window.scrollTo({ top: 0 }); }
      const history = event.target.closest("[data-history]");
      if (history) {
        $("history-semester").value = ""; renderHistory();
        $("history-course").value = history.dataset.history; $("history-result").value = ""; renderHistory();
        location.hash = "/history"; window.scrollTo({ top: 0 });
      }
    });
    $("student-nav").addEventListener("click", (event) => { if (event.target.closest('[data-view="scan"]')) selectScan(); window.scrollTo({ top: 0 }); });
    $("start-camera").addEventListener("click", () => void startCamera());
    $("stop-camera").addEventListener("click", () => {
      void stopCamera();
      if (!scanUnavailable) notice("scan-status", "Đã dừng camera.");
    });
    $("choose-session").addEventListener("click", (event) => {
      event.preventDefault();
      location.hash = "/";
      route();
      visibleAttendanceControl().focus();
    });
    $("submit-qr").addEventListener("click", () => void submit($("qr-text").value.trim()));
    window.addEventListener("hashchange", route);
    window.addEventListener("pagehide", () => { epoch += 1; void stopCamera(); });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (running || starting) {
          void stopCamera();
          if (!scanUnavailable) notice("scan-status", "Camera đã dừng khi rời trang. Bấm Bật camera để tiếp tục.");
        }
      }
      else if (data) void load(true);
    });
    setInterval(() => { if (data && !document.hidden && !submitting) void load(true); }, 15000);
    route(); void initialize();
  });
})();
