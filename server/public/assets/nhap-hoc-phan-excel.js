"use strict";

window.NhapHocPhanExcel = function ({ $, api, coursePath, message, notify, expire, refresh }) {
  const dialog = $("course-excel-dialog");
  const fileInput = $("course-excel-file");
  const previewButton = $("course-excel-preview");
  const confirmButton = $("course-excel-confirm");
  const cancelButton = $("course-excel-cancel");
  const includeOpen = $("course-excel-include-open");
  let current = null;

  const active = (context) => current === context && dialog.open;
  const say = (text, kind) => message("course-excel-message", text, kind);

  function updateButtons() {
    const busy = Boolean(current?.busy);
    const summary = current?.plan?.summary;
    const canConfirm = summary && (summary.readyCount > 0 || (includeOpen.checked && summary.openSessionCount > 0));
    fileInput.disabled = busy;
    includeOpen.disabled = busy;
    cancelButton.disabled = busy;
    previewButton.disabled = busy || !fileInput.files[0];
    confirmButton.disabled = busy || !canConfirm;
  }

  function clearPreview() {
    if (current) current.plan = null;
    includeOpen.checked = false;
    $("course-excel-results").hidden = true;
    $("course-excel-open-option").hidden = true;
    $("course-excel-rows").replaceChildren();
  }

  function renderPreview(data) {
    const body = $("course-excel-rows");
    for (const item of data.rows) {
      const row = body.insertRow();
      for (const value of [item.rowNumber, item.studentCode, item.fullName, item.studentClassCode, item.message]) {
        row.insertCell().textContent = value;
      }
    }
    const { total, readyCount, enrolledCount, missingCount, unavailableCount, duplicateCount, errorCount, openSessionCount, classesToCreateCount } = data.summary;
    $("course-excel-summary").textContent =
      `${total} dòng · Ghi danh mới: ${readyCount} · Đã ghi danh: ${enrolledCount} · Tạo tài khoản: ${missingCount} · Tạo lớp: ${classesToCreateCount} · Dòng trùng: ${duplicateCount} · Đã khóa hoặc xóa: ${unavailableCount} · Dòng lỗi: ${errorCount}`;
    $("course-excel-open-option").hidden = !data.openSession || !openSessionCount;
    includeOpen.checked = !$("course-excel-open-option").hidden;
    $("course-excel-open-label").textContent = data.openSession
      ? `Bổ sung ${openSessionCount} sinh viên vào buổi đang mở: ${data.openSession.title}`
      : "";
    $("course-excel-results").hidden = false;
  }

  function open(course) {
    current = { courseId: course.id, busy: false, plan: null };
    fileInput.value = "";
    $("course-excel-context").textContent = course.subjectName + " · " + course.name;
    clearPreview();
    say("");
    updateButtons();
    dialog.showModal();
  }

  fileInput.addEventListener("change", () => {
    clearPreview();
    say("");
    updateButtons();
  });
  includeOpen.addEventListener("change", updateButtons);
  cancelButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (current?.busy) event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    clearPreview();
    fileInput.value = "";
    current = null;
  });

  previewButton.addEventListener("click", async () => {
    const context = current;
    const file = fileInput.files[0];
    if (!context || context.busy || !file) return;
    clearPreview();
    if (!/\.xlsx$/i.test(file.name) || file.size > 2 * 1024 * 1024) {
      say("Chọn file .xlsx tối đa 2 MB.", "error");
      updateButtons();
      return;
    }

    context.busy = true;
    updateButtons();
    say("Đang kiểm tra file…");
    try {
      const { csrfToken } = await api("/api/auth/csrf-token");
      const response = await fetch(coursePath(context.courseId) + "/students/excel/preview", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "x-csrf-token": csrfToken,
        },
        body: file,
      });
      if (!active(context)) return;
      if (response.status === 401) { expire(); return; }
      const data = await response.json().catch(() => ({}));
      if (!active(context)) return;
      if (!response.ok) throw new Error(data.message || "Không đọc được file.");
      context.plan = data;
      renderPreview(data);
      say("Kiểm tra danh sách và buổi áp dụng trước khi xác nhận.");
    } catch (error) {
      if (active(context)) say(error.message, "error");
    } finally {
      context.busy = false;
      if (active(context)) updateButtons();
    }
  });

  confirmButton.addEventListener("click", async () => {
    const context = current;
    if (!context || context.busy || !context.plan || confirmButton.disabled) return;
    context.busy = true;
    updateButtons();
    say("Đang tạo lớp, tài khoản còn thiếu và ghi danh…");
    try {
      const { plan, courseId } = context;
      const data = await api(coursePath(courseId) + "/students/excel/confirm", "POST", {
        previewId: plan.previewId,
        includeInOpenSession: includeOpen.checked,
      }, { timeoutMs: 300000 });
      if (!active(context)) return;
      dialog.close();
      const skipped = plan.summary.duplicateCount + plan.summary.unavailableCount + plan.summary.errorCount;
      const failed = data.failedRows.map(row => `dòng ${row.rowNumber} (${row.message})`).join(", ");
      const result = `Đã tạo ${data.createdClassesCount} lớp, ${data.createdAccountsCount} tài khoản và ghi danh ${data.addedCount} sinh viên. Đã có trong học phần: ${data.skippedCount}. Bỏ qua từ file: ${skipped}. ` +
        (data.appliedSessionId ? `Bổ sung ${data.openSessionAddedCount} sinh viên vào “${plan.openSession.title}”.` : "Sinh viên mới tham gia từ buổi sau.") +
        (failed ? " Chưa xử lý: " + failed + "." : "");
      notify(result, failed ? "error" : "success");
      try { await refresh(courseId); }
      catch (error) {
        if (error.status !== 401) notify(result + " Bấm Tải lại lớp để xem danh sách mới.");
      }
    } catch (error) {
      if (!active(context)) return;
      clearPreview();
      say(error.status === 409 || error.status === 400 ? error.message : "Chưa xác nhận được kết quả. Bấm Xem trước lại để kiểm tra danh sách.", "error");
    } finally {
      context.busy = false;
      if (active(context)) updateButtons();
    }
  });

  return { open };
};
