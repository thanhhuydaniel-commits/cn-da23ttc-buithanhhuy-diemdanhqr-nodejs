"use strict";

window.QuanLyTrangThaiLop = function ({ $, auth, fold, message, error, refresh }) {
  const el = (id) => $("class-lifecycle-" + id);
  const dialog = el("dialog");
  const pageSize = 25;
  let context;

  function setBusy(busy) {
    dialog.dataset.busy = String(busy);
    for (const control of dialog.querySelectorAll("button, input")) control.disabled = busy;
    if (!busy) updateConfirm();
  }

  function updateConfirm() {
    el("confirm").disabled = dialog.dataset.busy === "true" || !context?.data ||
      el("code").value.trim().toUpperCase() !== context.data.code;
  }

  function renderSummary() {
    const { data, kept } = context;
    if (data.phase === "ACTIVE") {
      const openAffected = data.students.filter((row) => row.openSessionCount && !kept.has(row.id)).length;
      el("summary").textContent = `Sẽ ngừng ${data.students.length - kept.size} tài khoản. Giữ hoạt động ${kept.size}. Đang ngừng hoặc đã khóa trước đó: ${data.inactiveCount}.` +
        (openAffected ? ` Có ${openAffected} sinh viên sẽ ngừng dù đang thuộc buổi điểm danh mở.` : "");
    } else if (data.phase === "CLOSED") {
      el("summary").textContent = `Mở lại lớp và khôi phục ${data.canRestoreCount} tài khoản đã ngừng trong đợt kết thúc lớp.`;
    } else {
      el("summary").textContent = data.phase === "CLOSING"
        ? `Tiếp tục xử lý ${data.latest.plannedCount} tài khoản trong danh sách đã xác nhận.`
        : "Tiếp tục mở lại lớp và khôi phục các tài khoản thuộc đợt này.";
    }
  }

  function renderStudents() {
    const { data, kept } = context;
    const query = fold(el("search").value.trim());
    const students = data.students.filter((row) => (!el("kept-only").checked || kept.has(row.id)) &&
      fold(row.studentCode + " " + row.fullName).includes(query));
    const pages = Math.max(1, Math.ceil(students.length / pageSize));
    context.page = Math.min(context.page, pages);
    const start = (context.page - 1) * pageSize;
    const body = el("rows");
    body.replaceChildren();
    for (const student of students.slice(start, start + pageSize)) {
      const row = body.insertRow();
      const c = document.createElement("input");
      c.type = "checkbox"; c.checked = kept.has(student.id);
      c.setAttribute("aria-label", "Giữ hoạt động cho " + student.fullName + ", MSSV " + student.studentCode);
      c.onchange = () => {
        if (c.checked) kept.add(student.id); else kept.delete(student.id);
        renderSummary();
        if (el("kept-only").checked) renderStudents();
      };
      row.insertCell().append(c);
      for (const value of [student.studentCode, student.fullName, student.openSessionCount ? student.openSessionCount + " buổi đang mở" : "—"]) {
        row.insertCell().textContent = value;
      }
    }
    if (!students.length) {
      const empty = body.insertRow().insertCell();
      empty.colSpan = 4; empty.textContent = "Không có sinh viên trong danh sách này.";
    }
    el("page").textContent = `Trang ${context.page} / ${pages} · ${students.length} sinh viên`;
    el("prev").disabled = context.page <= 1;
    el("next").disabled = context.page >= pages;
  }

  function renderHistory(data) {
    const events = data.latest?.closedAt ? [data.latest, ...data.history] : data.history;
    el("history").hidden = !events.length;
    el("history").open = data.phase === "CLOSED" && events.length > 0;
    el("events").replaceChildren(...events.map((event) => {
      const item = document.createElement("li");
      const date = (value) => new Date(value).toLocaleString("vi-VN");
      item.textContent = `Kết thúc ${date(event.closedAt)} · Ngừng ${event.stoppedCount} tài khoản · Giữ ${event.keptCount} ngoại lệ` +
        (event.reopenedAt ? ` · Mở lại ${date(event.reopenedAt)}, khôi phục ${event.restoredCount} tài khoản` : "");
      return item;
    }));
  }

  async function load() {
    const current = context;
    current.data = null;
    el("content").hidden = true;
    el("code").value = "";
    setBusy(true);
    message("class-lifecycle-message", "Đang tải danh sách…");
    try {
      const data = await auth.request(current.path);
      current.data = data;
      current.page = 1;
      current.kept = new Set((data.students || []).filter((s) => s.openSessionCount).map((s) => s.id));
      const title = { ACTIVE: "Kết thúc lớp", CLOSED: "Mở lại lớp", CLOSING: "Tiếp tục kết thúc lớp", REOPENING: "Tiếp tục mở lại lớp" }[data.phase];
      el("title").textContent = title;
      el("confirm").textContent = title;
      el("students").hidden = data.phase !== "ACTIVE";
      el("content").hidden = false;
      el("search").value = "";
      el("kept-only").checked = false;
      renderSummary();
      renderHistory(data);
      message("class-lifecycle-message", "");
    } catch (value) {
      error("class-lifecycle-message", value);
    } finally {
      setBusy(false);
      if (current.data?.phase === "ACTIVE") renderStudents();
    }
  }

  async function open(item) {
    context = { path: "/api/admin/student-classes/" + encodeURIComponent(item.id) + "/lifecycle" };
    el("name").textContent = item.code + " · " + item.name;
    el("title").textContent = "Trạng thái lớp";
    dialog.showModal();
    await load();
  }

  el("code").addEventListener("input", updateConfirm);
  el("reload").onclick = () => void load();
  el("cancel").onclick = () => dialog.close();
  for (const [id, delta] of [["prev", -1], ["next", 1]]) el(id).onclick = () => { context.page += delta; renderStudents(); };
  function resetSearch() { context.page = 1; renderStudents(); }
  el("search").oninput = resetSearch;
  el("kept-only").onchange = resetSearch;

  el("confirm").onclick = async () => {
    if (el("confirm").disabled) return;
    const { path, data, kept } = context;
    const body = { confirmationText: el("code").value.trim().toUpperCase() };
    let action;
    if (data.phase === "ACTIVE") {
      action = "close";
      Object.assign(body, { revision: data.revision, keepIds: [...kept] });
    } else {
      action = data.phase === "CLOSED" ? "reopen" : "resume";
      Object.assign(body, { phase: data.phase, operationId: data.operationId });
    }
    setBusy(true);
    message("class-lifecycle-message", "Đang xử lý…");
    try {
      const result = await auth.request(path + "/" + action, "POST", body);
      dialog.close();
      message("class-message", result.message);
      try { await refresh(); }
      catch (value) { error("class-message", value); }
    } catch (value) {
      context.data = null;
      el("content").hidden = true;
      error("class-lifecycle-message", value);
    } finally {
      setBusy(false);
    }
  };

  return { open };
};
