"use strict";

window.QuanLyTenVaMaLop = function ({ $, auth, message, error, busy, getClasses, refresh }) {
  const dialog = $("class-dialog");
  const form = $("class-form");
  const code = $("class-code");
  const name = $("class-name");
  const mode = $("class-mode");
  const major = $("class-major");
  const branch = $("class-branch");
  const group = $("class-group");
  const cohort = $("class-cohort");
  const prefix = $("class-prefix");
  const guide = $("class-code-guide");
  const save = $("class-save");
  const path = "/api/admin/student-classes";
  let editing = null;
  let typedName = false;
  let manualCode = "";

  for (const label of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") group.add(new Option(label, label));
  const codeValue = () => code.value.trim().toUpperCase();

  function updateSave() {
    const normalizedCode = codeValue();
    const validCode = /^[A-Z0-9][A-Z0-9_-]{0,29}$/.test(normalizedCode);
    const clash = !editing && getClasses().find((item) => item.code === normalizedCode);
    let hint = "";
    if (clash) hint = `Mã ${clash.code} đã tồn tại${clash.isActive ? "" : " ở lớp đã kết thúc"}.`;
    else if (!editing && normalizedCode && !validCode) {
      hint = "Mã lớp tối đa 30 ký tự, bắt đầu bằng chữ hoặc số và chỉ dùng chữ, số, dấu gạch ngang hoặc gạch dưới.";
    }
    message("class-code-hint", hint, "error");
    save.disabled = dialog.dataset.busy === "true" || !name.value.trim() || (!editing && (!validCode || Boolean(clash)));
  }

  function updateSuggestion() {
    const guided = !editing && mode.value === "suggested";
    $("class-mode-field").hidden = Boolean(editing);
    guide.hidden = !guided;
    for (const input of guide.querySelectorAll("select, input")) input.disabled = !guided;
    $("class-branch-field").hidden = major.value !== "LA";
    branch.disabled = !guided || major.value !== "LA";
    code.readOnly = Boolean(editing) || guided;

    if (editing) {
      code.value = editing.code;
    } else if (guided) {
      const year = Number(cohort.value);
      const validYear = /^\d{4}$/.test(cohort.value) && year >= 1900 && year <= 2099;
      const start = prefix.value.trim().toUpperCase();
      const validPrefix = /^[A-Z]{1,6}$/.test(start);
      const choice = branch.disabled || !branch.value ? major : branch;
      code.value = validYear && validPrefix ? start + cohort.value.slice(-2) + choice.value + group.value : "";
      if (!typedName) {
        const groupName = group.value ? " " + group.value : "";
        name.value = validYear ? choice.selectedOptions[0].textContent + groupName + " khóa " + year : "";
      }
    } else {
      code.value = manualCode;
      if (!typedName) name.value = "";
    }
    updateSave();
  }

  function open(item) {
    editing = item;
    typedName = Boolean(item);
    manualCode = "";
    form.reset();
    $("class-dialog-title").textContent = item ? "Đổi tên lớp sinh viên" : "Tạo lớp sinh viên";
    save.textContent = item ? "Lưu tên lớp" : "Tạo lớp";
    if (item) name.value = item.name;
    message("class-dialog-message", "");
    updateSuggestion();
    dialog.showModal();
    (item ? name : cohort).focus();
  }

  for (const input of [mode, major, branch, group]) input.addEventListener("change", updateSuggestion);
  for (const input of [cohort, prefix]) input.addEventListener("input", updateSuggestion);
  code.addEventListener("input", () => { if (!code.readOnly) manualCode = code.value; updateSave(); });
  code.addEventListener("blur", () => {
    if (code.readOnly) return;
    manualCode = codeValue();
    code.value = manualCode;
    updateSave();
  });
  name.addEventListener("input", () => { typedName = true; updateSave(); });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    updateSave();
    if (save.disabled) return;
    const item = editing;
    const data = { name: name.value.trim() };
    if (!item) data.code = codeValue();
    busy("class-dialog", true);
    form.inert = true;
    message("class-dialog-message", "Đang lưu…");
    try {
      const result = await auth.request(item ? path + "/" + item.id : path, item ? "PATCH" : "POST", data);
      dialog.close();
      message("class-message", result.message);
      try { await refresh(); }
      catch (value) { error("class-message", value); }
    } catch (value) {
      error("class-dialog-message", value);
    } finally {
      form.inert = false;
      busy("class-dialog", false);
      updateSave();
    }
  });

  return { openCreate: () => open(null), openRename: open };
};
