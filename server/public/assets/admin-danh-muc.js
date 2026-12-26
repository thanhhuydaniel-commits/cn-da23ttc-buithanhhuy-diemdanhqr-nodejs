document.addEventListener("DOMContentLoaded", async () => {
  "use strict";
  const $ = (id) => document.getElementById(id), auth = window.AttendanceAuth;
  const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").toLowerCase();
  let catalog = { majors: [], subjects: [] }, editing = null, chosenMajors = new Set(), page = 1, pendingStatus = null, loadingRevision = 0;
  const majorRequiredMessage = "Chọn ít nhất một ngành sử dụng môn.";
  const message = (id, text, kind = "success") => { $(id).textContent = text; $(id).dataset.kind = kind; };
  function error(id, value) { message(id, window.AdminUI.errorText(value), "error"); if (value.status === 401) auth.showLogin(); }
  function busy(id, value) { $(id).dataset.busy = String(value); $(id).querySelectorAll("button").forEach((b) => { b.disabled = value; }); }
  function cell(row, text) { const td = document.createElement("td"); td.textContent = text; row.append(td); return td; }
  function renderMajorOptions() {
    const query = fold($("subject-major-search").value.trim());
    $("subject-major-options").replaceChildren();
    const matches = catalog.majors.filter((m) => fold(m.id.replaceAll("-", " ") + " " + m.name).includes(query));
    for (const major of matches) {
      const label = document.createElement("label"), check = document.createElement("input"); check.type = "checkbox"; check.value = major.id; check.checked = chosenMajors.has(major.id);
      check.onchange = () => {
        if (check.checked) chosenMajors.add(major.id); else chosenMajors.delete(major.id);
        if (check.checked && $("subject-form-message").textContent === majorRequiredMessage) message("subject-form-message", "");
        $("subject-major-count").textContent = "Đã chọn " + chosenMajors.size + " ngành";
      };
      const text = document.createElement("span"); text.textContent = major.name; label.append(check, text); $("subject-major-options").append(label);
    }
    if (!matches.length) $("subject-major-options").textContent = "Không có ngành phù hợp.";
    $("subject-major-count").textContent = "Đã chọn " + chosenMajors.size + " ngành";
  }
  function openSubject(item = null) {
    editing = item; chosenMajors = new Set(item?.majorIds || []); $("subject-form").reset();
    $("subject-dialog-title").textContent = item ? "Sửa môn học" : "Thêm môn học";
    $("subject-code").value = item?.code || ""; $("subject-code").disabled = Boolean(item);
    $("subject-name").value = item?.name || ""; $("subject-credits").value = item?.credits ?? "";
    message("subject-form-message", ""); renderMajorOptions(); $("subject-dialog").showModal();
  }
  function openStatus(item) {
    pendingStatus = item; $("subject-action-title").textContent = item.isActive ? "Ngừng sử dụng môn" : "Sử dụng lại môn";
    $("subject-action-name").textContent = item.code + " · " + item.name;
    message("subject-action-message", ""); $("subject-action-dialog").showModal();
  }
  function renderSubjects() {
    const query = fold($("admin-subject-search").value.trim()), major = $("admin-subject-major").value, status = $("admin-subject-status").value;
    const items = catalog.subjects.filter((s) => fold(s.code + " " + s.name).includes(query) && (!major || s.majorIds.includes(major)) && (!status || (status === "active") === s.isActive))
      .sort((a, b) => a.name.localeCompare(b.name, "vi") || a.code.localeCompare(b.code));
    const totalPages = Math.max(1, Math.ceil(items.length / 20)); page = Math.max(1, Math.min(page, totalPages));
    const names = new Map(catalog.majors.map((m) => [m.id, m.name]));
    $("subject-rows").replaceChildren();
    for (const item of items.slice((page - 1) * 20, page * 20)) {
      const row = document.createElement("tr"); cell(row, item.code);
      const name = cell(row, item.name);
      if (item.demo) { const note = document.createElement("div"); note.className = "muted"; note.textContent = "Dữ liệu minh họa"; name.append(note); }
      const tags = document.createElement("div"); tags.className = "subject-majors";
      item.majorIds.forEach((id) => { const tag = document.createElement("span"); tag.textContent = names.get(id) || id; tags.append(tag); }); cell(row, "").append(tags);
      cell(row, item.credits === null || item.credits === undefined ? "—" : item.credits.toLocaleString("vi-VN"));
      const badge = document.createElement("span"); badge.className = "admin-status"; badge.dataset.state = item.isActive ? "active" : "locked"; badge.textContent = item.isActive ? "Đang dùng" : "Ngừng dùng"; cell(row, "").append(badge);

      const menuWrapper = document.createElement("div");
      menuWrapper.className = "custom-action-menu-wrapper";

      const triggerBtn = document.createElement("button");
      triggerBtn.type = "button";
      triggerBtn.className = "btn-row-action-trigger";
      triggerBtn.setAttribute("aria-label", "Thao tác môn " + item.code);
      triggerBtn.innerHTML = `<span>Thao tác…</span><svg class="chevron-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`;

      const dropdown = document.createElement("div");
      dropdown.className = "custom-action-dropdown";
      dropdown.hidden = true;
      const closeMenu = window.AdminUI.bindRowMenu(triggerBtn, dropdown);

      const actionList = [
        {
          label: "Sửa môn học",
          action: () => openSubject(item),
          icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`
        },
        {
          label: item.isActive ? "Ngừng sử dụng" : "Sử dụng lại",
          action: () => openStatus(item),
          isDanger: item.isActive,
          icon: item.isActive
            ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>`
            : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`
        }
      ];

      actionList.forEach((act) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "custom-action-item" + (act.isDanger ? " danger-action" : "");
        btn.innerHTML = `${act.icon}<span>${act.label}</span>`;
        btn.onclick = (e) => {
          e.stopPropagation();
          closeMenu();
          act.action();
        };
        dropdown.append(btn);
      });

      menuWrapper.append(triggerBtn, dropdown);
      cell(row, "").append(menuWrapper);
      $("subject-rows").append(row);
    }
    if (!items.length) { const row = document.createElement("tr"); cell(row, "Không có môn phù hợp.").colSpan = 6; $("subject-rows").append(row); }
    $("subjects-count").textContent = items.length + " môn phù hợp"; $("subjects-page").textContent = "Trang " + page + " / " + totalPages;
    $("subjects-previous").disabled = page <= 1; $("subjects-next").disabled = page >= totalPages;
  }
  async function loadCatalog() {
    const revision = ++loadingRevision; message("subjects-message", "Đang tải danh mục…");
    try {
      const data = await auth.request("/api/admin/subjects"); if (revision !== loadingRevision) return;
      catalog = data; const value = $("admin-subject-major").value;
      $("admin-subject-major").replaceChildren(new Option("Tất cả ngành", ""), ...catalog.majors.map((m) => new Option(m.name, m.id)));
      if (catalog.majors.some((m) => m.id === value)) $("admin-subject-major").value = value;
      renderSubjects(); message("subjects-message", "");
    } catch (e) { error("subjects-message", e); throw e; }
  }
  $("new-subject").onclick = () => openSubject();
  $("subject-major-search").oninput = renderMajorOptions;
  $("subject-major-search").onkeydown = (e) => { if (e.key === "Enter") e.preventDefault(); };
  for (const id of ["admin-subject-search", "admin-subject-major", "admin-subject-status"]) {
    $(id).addEventListener(id === "admin-subject-search" ? "input" : "change", () => { page = 1; renderSubjects(); });
  }
  $("subjects-reload").onclick = () => void loadCatalog().catch(() => {});
  $("subjects-previous").onclick = () => { page--; renderSubjects(); };
  $("subjects-next").onclick = () => { page++; renderSubjects(); };
  $("subject-form").onsubmit = async (event) => {
    event.preventDefault(); if ($("subject-dialog").dataset.busy === "true") return;
    const data = { name: $("subject-name").value.trim(), majorIds: [...chosenMajors], credits: $("subject-credits").value === "" ? null : Number($("subject-credits").value) };
    if (!data.majorIds.length) { message("subject-form-message", majorRequiredMessage, "error"); return; }
    let path = "/api/admin/subjects", method = "POST";
    if (editing) { path += "/" + encodeURIComponent(editing.code); method = "PATCH"; data.expectedRevision = editing.revision; }
    else data.code = $("subject-code").value.trim();
    busy("subject-dialog", true); message("subject-form-message", "Đang lưu…");
    try { const result = await auth.request(path, method, data); await loadCatalog(); $("subject-dialog").close(); message("subjects-message", result.message); }
    catch (e) { error("subject-form-message", e); }
    finally { busy("subject-dialog", false); }
  };
  $("major-form").onsubmit = async (event) => {
    event.preventDefault(); if ($("major-dialog").dataset.busy === "true") return;
    busy("major-dialog", true);
    try { const result = await auth.request("/api/admin/majors", "POST", Object.fromEntries(new FormData(event.target))); await loadCatalog(); $("major-dialog").close(); message("subjects-message", result.message); }
    catch (e) { error("major-form-message", e); }
    finally { busy("major-dialog", false); }
  };
  $("subject-action-form").onsubmit = async (event) => {
    event.preventDefault(); if (!pendingStatus || $("subject-action-dialog").dataset.busy === "true") return;
    const item = pendingStatus; busy("subject-action-dialog", true);
    try {
      const result = await auth.request("/api/admin/subjects/" + encodeURIComponent(item.code), "PATCH", { isActive: !item.isActive, expectedRevision: item.revision });
      await loadCatalog(); $("subject-action-dialog").close(); message("subjects-message", result.message);
    } catch (e) { error("subject-action-message", e); }
    finally { busy("subject-action-dialog", false); }
  };
  try { const user = await auth.sync(); if (user?.role === "ADMIN") await loadCatalog(); } catch {}
});

