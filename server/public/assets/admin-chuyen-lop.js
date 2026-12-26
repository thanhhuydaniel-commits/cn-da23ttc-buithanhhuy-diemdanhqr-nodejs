"use strict";

window.QuanLyChuyenLop = function ({ $, auth, fold, message, error, busy, getClasses, refresh }) {
  const el = (key) => $("class-transfer-" + key);
  const dialog = el("dialog");
  const pageSize = 25;
  let current = null;
  const selectable = (student) => !student.stoppedByClassClosure;

  const say = (text, kind) => message("class-transfer-message", text, kind);
  const destinations = () => getClasses().filter((item) => item.isActive && item.id !== current.source.id);
  const target = () => destinations().find((item) => item.code === el("target").value.trim().toUpperCase());
  const isBusy = () => dialog.dataset.busy === "true";

  function updateButtons() {
    const reviewing = Boolean(current?.preview);
    const loaded = Boolean(current?.students);
    const locked = isBusy();
    el("preview").hidden = reviewing;
    el("preview").disabled = locked || !loaded || !current.selected.size || !target();
    el("confirm").hidden = !reviewing;
    el("confirm").disabled = locked || !reviewing;
    el("back").hidden = !reviewing;
    el("reload").hidden = reviewing;
    el("prev").disabled = locked || !loaded || current.page <= 1;
    el("next").disabled = locked || !loaded || current.page >= current.pages;
  }

  function setBusy(value) {
    busy("class-transfer-dialog", value);
    el("content").inert = value;
    updateButtons();
  }

  function summary() {
    const { preview, selected, students } = current;
    el("summary").textContent = preview
      ? `Chuyển ${preview.students.length} sinh viên từ ${preview.source.code} sang ${preview.target.code}. Còn ${preview.remainingCount} hồ sơ ở lớp nguồn.`
      : `Đã chọn ${selected.size} / ${students.length} sinh viên.`;
  }

  function render() {
    if (!current?.students) return;
    const { preview, selected, students } = current;
    el("selection").hidden = Boolean(preview);
    el("review").hidden = !preview;
    el("choice-heading").hidden = Boolean(preview);
    const query = fold(el("search").value.trim());
    const reviewedRows = el("review-list").value === "remaining" ? preview?.remainingStudents : preview?.students;
    const rows = preview ? reviewedRows : students.filter((item) =>
      (!el("only-selected").checked || selected.has(item.id)) &&
      fold(item.studentCode + " " + item.fullName).includes(query)
    );
    current.pages = Math.max(1, Math.ceil(rows.length / pageSize));
    current.page = Math.min(current.page, current.pages);
    const start = (current.page - 1) * pageSize;
    const body = el("rows");
    body.replaceChildren();
    for (const student of rows.slice(start, start + pageSize)) {
      const row = body.insertRow();
      if (!preview) {
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = selected.has(student.id);
        checkbox.disabled = !selectable(student);
        checkbox.setAttribute("aria-label", `Chọn ${student.fullName}, MSSV ${student.studentCode}`);
        checkbox.onchange = () => {
          if (checkbox.checked) selected.add(student.id); else selected.delete(student.id);
          if (el("only-selected").checked) render();
          else { summary(); updateButtons(); }
        };
        row.insertCell().append(checkbox);
      }
      const status = student.stoppedByClassClosure ? "Ngừng do kết thúc lớp" : student.isActive ? "Hoạt động" : "Đã khóa";
      for (const value of [student.studentCode, student.fullName, status]) row.insertCell().textContent = value;
    }
    if (!rows.length) {
      const empty = body.insertRow().insertCell();
      empty.colSpan = preview ? 3 : 4; empty.textContent = "Không có sinh viên phù hợp.";
    }
    el("page").textContent = `Trang ${current.page} / ${current.pages}`;
    summary();
    updateButtons();
  }

  async function load({ conflict = false } = {}) {
    const previousSelectionSize = current.selected.size;
    current.students = null;
    current.preview = null;
    el("content").hidden = true;
    say("Đang tải danh sách lớp…");
    setBusy(true);
    try {
      await refresh();
      const result = await auth.request(current.path);
      current.source = result.source;
      current.students = result.students;
      const eligibleIds = new Set(result.students.filter(selectable).map((item) => item.id));
      current.selected = new Set([...current.selected].filter((id) => eligibleIds.has(id)));
      el("options").replaceChildren(...destinations().map((item) => new Option(item.name, item.code)));
      el("source").textContent = `Lớp nguồn ${result.source.code} · ${result.source.name}`;
      el("content").hidden = false;
      current.page = 1;
      const hasDestination = destinations().length > 0;
      let feedback = hasDestination ? "" : "Hãy tạo một lớp đích đang hoạt động trước.";
      if (conflict && hasDestination) {
        const removed = previousSelectionSize - current.selected.size;
        const nextStep = el("target").value.trim() && !target()
          ? "Hãy chọn một lớp đích đang hoạt động rồi xem trước lại."
          : "Kiểm tra lựa chọn rồi xem trước lại.";
        feedback = "Danh sách vừa thay đổi và đã được tải lại. " +
          (removed ? `Đã bỏ chọn ${removed} sinh viên không còn đủ điều kiện. ` : "") + nextStep;
      }
      say(feedback);
      render();
    } catch (value) {
      error("class-transfer-message", value);
    } finally {
      setBusy(false);
      if (dialog.open) el(current.students ? "target" : "reload").focus();
    }
  }

  async function open(item) {
    current = { source: item, path: "/api/admin/student-classes/" + item.id + "/transfer", selected: new Set(), page: 1 };
    el("source").textContent = `Lớp nguồn ${item.code} · ${item.name}`;
    for (const key of ["target", "search", "paste"]) el(key).value = "";
    el("only-selected").checked = false;
    el("selection").querySelector("details").open = false;
    message("class-transfer-paste-result", "");
    dialog.showModal();
    await load();
  }

  el("reload").onclick = () => void load();
  el("target").oninput = updateButtons;
  function resetPage() { current.page = 1; render(); }
  el("search").oninput = resetPage;
  el("only-selected").onchange = resetPage;
  el("review-list").onchange = resetPage;
  el("prev").onclick = () => { current.page--; render(); };
  el("next").onclick = () => { current.page++; render(); };
  el("match").onclick = () => {
    const codes = [...new Set(el("paste").value.trim().split(/[\s,;]+/).filter(Boolean))];
    if (!codes.length) {
      message("class-transfer-paste-result", "Hãy dán danh sách MSSV.", "error");
      return;
    }
    const byCode = new Map(current.students.map((student) => [student.studentCode, student]));
    const unmatched = [];
    let matched = 0;
    for (const code of codes) {
      const student = byCode.get(code);
      if (student && selectable(student)) { current.selected.add(student.id); matched++; }
      else unmatched.push(code);
    }
    const missing = unmatched.length ? ` Không tìm thấy hoặc không thể chuyển: ${unmatched.slice(0, 8).join(", ")}${unmatched.length > 8 ? "…" : "."}` : "";
    message("class-transfer-paste-result", `Khớp ${matched} / ${codes.length} MSSV.` + missing, unmatched.length ? "error" : "success");
    render();
  };
  el("back").onclick = () => {
    current.preview = null;
    current.page = 1;
    say("");
    render();
    el("target").focus();
  };

  el("preview").onclick = async () => {
    const destination = target();
    if (isBusy() || !destination || !current.selected.size) return;
    const body = { targetClassId: destination.id, studentIds: [...current.selected] };
    setBusy(true);
    say("Đang kiểm tra danh sách…");
    try {
      current.preview = await auth.request(current.path + "/preview", "POST", body);
      current.page = 1;
      el("review-list").value = "moving";
      say("Kiểm tra lớp đích và danh sách trước khi xác nhận.");
      render();
    } catch (value) {
      if (value.status === 409) await load({ conflict: true });
      else error("class-transfer-message", value);
    } finally {
      setBusy(false);
      if (dialog.open && current.preview) el("review-list").focus();
    }
  };

  el("confirm").onclick = async () => {
    const preview = current.preview;
    if (isBusy() || !preview) return;
    setBusy(true);
    say("Đang chuyển lớp…");
    try {
      const result = await auth.request(current.path + "/confirm", "POST", {
        targetClassId: preview.target.id, studentIds: preview.students.map((student) => student.id), revision: preview.revision,
      });
      dialog.close();
      message("class-message", result.message);
      try { await refresh(); }
      catch (value) { error("class-message", value); }
    } catch (value) {
      if (value.status === 409) {
        await load({ conflict: true });
        return;
      }
      current.preview = null;
      current.page = 1;
      if (value.status === 400 || value.status === 401) {
        render();
        error("class-transfer-message", value);
      } else {
        current.students = null;
        el("content").hidden = true;
        say("Chưa xác nhận được kết quả. Bấm Tải lại danh sách để kiểm tra.", "error");
      }
    } finally {
      setBusy(false);
      if (dialog.open) el(current.students ? "target" : "reload").focus();
    }
  };

  return { open };
};
