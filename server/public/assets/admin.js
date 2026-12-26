document.addEventListener("DOMContentLoaded", async () => {
  "use strict";
  const $ = (id) => document.getElementById(id), auth = window.AttendanceAuth;
  const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").toLowerCase();
  let page = 1, pageSize = 20, totalPages = 0, revision = 0, classes = [], editingId, action, actionBusy = false;
  const filters = { q: "", role: "", studentClassId: "", status: "" };
  let activeRowMenu = null;
  let searchTimer = null, suggestionRevision = 0;
  const searchInput = $("search");
  const searchSuggestions = $("search-suggestions");
  const suggestionsList = $("suggestions-list");
  const searchRegion = searchInput?.closest(".search-input-wrapper");

  const message = (id, text, kind = "success") => {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.dataset.kind = kind;
  };

  function errorText(e) {
    if (e.status) return e.message || "Không thực hiện được yêu cầu.";
    return "Không kết nối được máy chủ. Hãy kiểm tra kết nối rồi thử lại.";
  }

  const error = (id, e) => {
    message(id, errorText(e), "error");
    if (e.status === 401) auth.showLogin();
  };

  const refreshClasses = async () => {
    await loadClasses();
    await loadAccounts();
    void loadKpiMetrics();
  };

  const lifecycle = window.QuanLyTrangThaiLop({ $, auth, fold, message, error, refresh: refreshClasses });
  const classEditor = window.QuanLyTenVaMaLop({ $, auth, message, error, busy, getClasses: () => classes, refresh: refreshClasses });
  const transfer = window.QuanLyChuyenLop({ $, auth, fold, message, error, busy, getClasses: () => classes, refresh: refreshClasses });

  function showPanel(name) {
    closeRowMenu();
    if (!["tai-khoan", "lop-sinh-vien", "nhap-excel", "mon-hoc"].includes(name)) name = "tai-khoan";
    if (name !== "tai-khoan") closeSuggestions();
    document.querySelectorAll("[data-admin-panel]").forEach((p) => { p.hidden = p.dataset.adminPanel !== name; });
    document.querySelectorAll("[data-admin-nav]").forEach((a) => {
      if (a.dataset.adminNav === name) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  window.AdminUI = { showPanel, bindRowMenu, errorText, refreshClasses };
  window.addEventListener("hashchange", () => {
    showPanel(location.hash.slice(1));
    window.scrollTo({ top: 0 });
  });
  showPanel(location.hash.slice(1));

  function busy(id, value) {
    const el = $(id);
    if (!el) return;
    el.dataset.busy = String(value);
    el.querySelectorAll("button").forEach((b) => { b.disabled = value; });
  }

  function closeRowMenu(restoreFocus = false) {
    if (!activeRowMenu) return;
    const { trigger, dropdown } = activeRowMenu;
    activeRowMenu = null;
    dropdown.hidden = true;
    trigger.classList.remove("active");
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
  }

  function bindRowMenu(trigger, dropdown) {
    trigger.setAttribute("aria-expanded", "false");
    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      closeSuggestions();
      const willOpen = dropdown.hidden;
      closeRowMenu();
      if (!willOpen) return;

      dropdown.hidden = false;
      const anchor = trigger.getBoundingClientRect();
      const { width, height } = dropdown.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const below = anchor.bottom + 6;
      const preferredTop = below + height <= viewportHeight - 8 ? below : anchor.top - height - 6;
      const top = Math.max(8, Math.min(preferredTop, viewportHeight - height - 8));
      const left = Math.max(8, Math.min(anchor.right - width, viewportWidth - width - 8));
      dropdown.style.top = top + "px";
      dropdown.style.left = left + "px";
      activeRowMenu = { trigger, dropdown };
      trigger.classList.add("active");
      trigger.setAttribute("aria-expanded", "true");
      dropdown.querySelector("button")?.focus({ preventScroll: true });
    });
    return () => closeRowMenu(true);
  }

  document.addEventListener("click", () => closeRowMenu());
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !activeRowMenu) return;
    event.preventDefault();
    closeRowMenu(true);
  });
  document.addEventListener("scroll", (event) => {
    if (event.target !== activeRowMenu?.dropdown) closeRowMenu();
  }, { capture: true, passive: true });
  window.addEventListener("resize", () => closeRowMenu());

  function studentFields() {
    const roleEl = $("create-role");
    if (!roleEl) return;
    const student = roleEl.value === "STUDENT";
    for (const id of ["student-code-label", "student-class-label"]) {
      const el = $(id);
      if (el) el.hidden = !student;
    }
    for (const id of ["create-code", "create-class"]) {
      const el = $(id);
      if (el) { el.disabled = !student; el.required = student; }
    }
  }

  document.querySelectorAll("[data-open-admin]").forEach((button) => {
    button.onclick = () => {
      const dialog = $(button.dataset.openAdmin);
      if (!dialog) return;
      dialog.querySelector("form")?.reset();
      dialog.querySelectorAll(".message").forEach((p) => { p.textContent = ""; });
      studentFields();
      dialog.showModal();
    };
  });

  document.querySelectorAll("[data-close-admin]").forEach((button) => {
    button.onclick = () => {
      const dialog = $(button.dataset.closeAdmin);
      if (dialog && dialog.dataset.busy !== "true") dialog.close();
    };
  });

  document.querySelectorAll("dialog").forEach((d) => d.addEventListener("cancel", (e) => {
    if (d.dataset.busy === "true") e.preventDefault();
  }));

  function renderClasses() {
    const searchEl = $("admin-class-search");
    const statusEl = $("admin-class-status");
    const q = fold(searchEl ? searchEl.value.trim() : "");
    const status = statusEl ? statusEl.value : "";
    const phaseOf = (item) => item.phase === "ACTIVE" || item.phase === "CLOSED" ? item.phase : "PENDING";
    const items = classes.filter((c) => fold(c.code + " " + c.name).includes(q) && (!status || phaseOf(c) === status));
    const listEl = $("class-list");
    if (!listEl) return;
    listEl.replaceChildren();

    if (!items.length) {
      cell(listEl.insertRow(), "Không có lớp phù hợp.").colSpan = 3;
    }

    for (const item of items) {
      const row = listEl.insertRow();
      const name = cell(row, item.code + " · " + item.name);
      name.style.fontWeight = "600";
      const phase = phaseOf(item);
      const badge = document.createElement("span");
      badge.className = "admin-status";
      badge.dataset.state = { ACTIVE: "active", CLOSED: "ended", PENDING: "locked" }[phase];
      badge.textContent = { ACTIVE: "Hoạt động", CLOSED: "Đã kết thúc", PENDING: "Đang xử lý" }[phase];
      cell(row, "").append(badge);

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "btn-row-action-trigger";
      trigger.textContent = "Thao tác";
      trigger.setAttribute("aria-label", `Thao tác lớp ${item.code}`);
      const dropdown = document.createElement("div");
      dropdown.className = "custom-action-dropdown";
      dropdown.hidden = true;
      const closeMenu = bindRowMenu(trigger, dropdown);
      function addAction(label, perform) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "custom-action-item";
        button.textContent = label;
        button.onclick = (event) => {
          event.stopPropagation();
          closeMenu();
          perform();
        };
        dropdown.append(button);
      }
      addAction("Xem sinh viên", () => {
        if ($("filter-role")) $("filter-role").value = "STUDENT";
        if ($("filter-class")) { $("filter-class").value = item.id; $("filter-class").disabled = false; }
        if ($("search")) $("search").value = "";
        if ($("filter-status")) $("filter-status").value = "";
        syncTabRole("STUDENT");
        location.hash = "tai-khoan";
        showPanel("tai-khoan");
        applyFilters();
      });
      const lifecycleLabel = { ACTIVE: "Kết thúc lớp", CLOSED: "Mở lại lớp", PENDING: "Tiếp tục xử lý" }[phase];
      addAction(lifecycleLabel, () => void lifecycle.open(item));
      addAction("Đổi tên", () => classEditor.openRename(item));
      if (phase !== "PENDING") addAction("Chuyển sinh viên", () => void transfer.open(item));
      cell(row, "").append(trigger, dropdown);
    }

    if ($("kpi-classes-count")) {
      const activeCount = classes.filter((c) => c.isActive).length;
      $("kpi-classes-count").textContent = String(activeCount);
    }
  }

  async function loadClasses() {
    classes = (await auth.request("/api/admin/student-classes?includeClosed=1")).classes;
    for (const id of ["create-class", "filter-class"]) {
      const el = $(id);
      if (!el) continue;
      const selected = el.value;
      el.replaceChildren(new Option(id === "create-class" ? "Chọn lớp sinh viên" : "Tất cả các lớp", ""));
      const available = id === "create-class" ? classes.filter((c) => c.isActive) : classes;
      available.forEach((c) => el.add(new Option(c.code + " · " + c.name + (c.isActive ? "" : " (đã ngừng)"), c.id)));
      if (available.some((c) => c.id === selected)) el.value = selected;
    }
    renderClasses();
  }

  function cell(row, text) {
    const td = document.createElement("td");
    td.textContent = text;
    row.append(td);
    return td;
  }

  function openEdit(user) {
    editingId = user.id;
    const form = $("edit-form");
    if (!form) return;
    form.elements.fullName.value = user.fullName;
    form.elements.email.value = user.email;
    if ($("edit-description")) {
      $("edit-description").textContent = user.role === "STUDENT"
        ? "Sinh viên · MSSV " + user.studentCode
        : "Giảng viên bộ môn";
    }
    message("edit-message", "");
    $("edit-dialog").showModal();
  }

  // Cập nhật thanh Thao tác hàng loạt (Bulk Actions Bar)
  function updateBulkBar() {
    const checked = document.querySelectorAll(".account-row-checkbox:checked");
    const bulkBar = $("bulk-actions-bar");
    const countEl = $("bulk-selected-count");
    const selectAll = $("select-all-accounts");

    if (bulkBar) {
      if (checked.length > 0) {
        bulkBar.hidden = false;
        if (countEl) countEl.textContent = `Đã chọn ${checked.length} tài khoản`;
      } else {
        bulkBar.hidden = true;
      }
    }

    const allCheckboxes = document.querySelectorAll(".account-row-checkbox");
    if (selectAll && allCheckboxes.length > 0) {
      selectAll.checked = checked.length === allCheckboxes.length;
      selectAll.indeterminate = checked.length > 0 && checked.length < allCheckboxes.length;
    }
  }

  async function loadAccounts() {
    const requestId = ++revision;
    const recovery = $("accounts-recovery");
    const retry = $("accounts-retry");
    if (!recovery.hidden) retry.setAttribute("aria-disabled", "true");
    if ($("previous")) $("previous").disabled = true;
    if ($("next")) $("next").disabled = true;
    if ($("first-page")) $("first-page").disabled = true;
    if ($("last-page")) $("last-page").disabled = true;

    message("accounts-message", "Đang tải danh sách tài khoản…");

    try {
      const data = await auth.request("/api/admin/users?" + new URLSearchParams({ ...filters, page, pageSize }));
      if (requestId !== revision) return;

      totalPages = data.totalPages;
      if (page > Math.max(1, totalPages)) {
        page = Math.max(1, totalPages);
        return loadAccounts();
      }

      const rowsContainer = $("account-rows");
      if (!rowsContainer) return;
      const retryFocused = document.activeElement === retry;
      rowsContainer.replaceChildren();

      const selectAll = $("select-all-accounts");
      if (selectAll) { selectAll.checked = false; selectAll.indeterminate = false; }

      for (const user of data.users) {
        const row = document.createElement("tr");

        // Cột 1: Checkbox chọn dòng
        const checkTd = cell(row, "");
        checkTd.className = "th-checkbox";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "account-row-checkbox";
        cb.value = user.id;
        cb.setAttribute("aria-label", "Chọn " + user.fullName);
        cb.onchange = updateBulkBar;
        checkTd.append(cb);

        // Cột 2: Họ tên & Email
        const td = cell(row, "");
        const name = document.createElement("strong");
        const email = document.createElement("div");
        name.textContent = user.fullName;
        name.className = "account-user-name";
        email.textContent = user.email;
        email.className = "muted account-user-email";
        td.append(name, email);

        // Cột 3: Vai trò
        const roleCell = cell(row, "");
        const roleBadge = document.createElement("span");
        roleBadge.className = user.role === "STUDENT" ? "badge badge-student" : "badge badge-lecturer";
        roleBadge.textContent = user.role === "STUDENT" ? "Sinh viên" : "Giảng viên";
        roleCell.append(roleBadge);

        // Cột 4: MSSV
        const codeTd = cell(row, user.studentCode || "—");
        if (user.studentCode) codeTd.className = "cell-student-code";

        // Cột 5: Lớp sinh viên
        const classCell = cell(row, user.studentClass?.code || "—");
        if (user.lastClassTransfer) {
          const transferInfo = user.lastClassTransfer;
          const note = document.createElement("div");
          note.className = "muted transfer-history-tag";
          note.textContent = `${transferInfo.fromClassCode} → ${transferInfo.toClassCode} · ${new Date(transferInfo.transferredAt).toLocaleDateString("vi-VN")}`;
          classCell.append(note);
        }

        // Cột 6: Trạng thái (Pill Badge)
        const badgeTd = cell(row, "");
        const badge = document.createElement("span");
        badge.className = "admin-status";
        badge.dataset.state = user.isDeleted ? "deleted" : user.isActive ? "active" : user.stoppedByClassClosure ? "ended" : "locked";
        badge.textContent = { deleted: "Đã xóa", active: "Hoạt động", ended: "Ngừng do kết thúc lớp", locked: "Đã khóa" }[badge.dataset.state];
        badgeTd.append(badge);

        // Cột 7: Thao tác tinh gọn
        const actions = cell(row, "");
        actions.className = "cell-actions";
        if (user.isDeleted) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "btn-restore";
          b.textContent = "Khôi phục";
          b.onclick = () => openAction("restore", user);
          actions.append(b);
        } else {
          const menuWrapper = document.createElement("div");
          menuWrapper.className = "custom-action-menu-wrapper";

          const triggerBtn = document.createElement("button");
          triggerBtn.type = "button";
          triggerBtn.className = "btn-row-action-trigger";
          triggerBtn.setAttribute("aria-label", "Thao tác cho " + user.fullName);
          triggerBtn.innerHTML = `<span>Thao tác…</span><svg class="chevron-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`;

          const dropdown = document.createElement("div");
          dropdown.className = "custom-action-dropdown";
          dropdown.hidden = true;
          const closeMenu = bindRowMenu(triggerBtn, dropdown);

          const actionList = [
            {
              label: "Sửa thông tin",
              action: () => openEdit(user),
              icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`
            },
            {
              label: user.isActive ? "Khóa tài khoản" : "Mở lại tài khoản",
              action: () => openAction("status", user),
              icon: user.isActive
                ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>`
                : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>`
            },
            {
              label: "Đặt lại mật khẩu",
              action: () => openAction("reset", user),
              icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-1.5 1.5L16 7l-4 4-2-2-4 4 1.5 1.5L6 17l4-4 2 2 4-4 1.5-1.5L22 4l-1-2z"></path><circle cx="8" cy="8" r="4"></circle></svg>`
            },
            ...(user.role === "STUDENT" ? [{
              label: "Xóa sinh viên",
              isDanger: true,
              action: () => openAction("delete", user),
              icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`
            }] : [])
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
          actions.append(menuWrapper);
        }
        rowsContainer.append(row);
      }

      if (!data.users.length) {
        const row = document.createElement("tr");
        cell(row, "Không có tài khoản phù hợp với điều kiện tìm kiếm.").colSpan = 7;
        rowsContainer.append(row);
      }

      message("accounts-message", `Có ${data.total.toLocaleString("vi-VN")} tài khoản phù hợp.`);
      if ($("page-info")) $("page-info").textContent = `Trang ${page} / ${Math.max(1, totalPages)}`;

      if ($("previous")) $("previous").disabled = page <= 1;
      if ($("next")) $("next").disabled = page >= totalPages;
      if ($("first-page")) $("first-page").disabled = page <= 1;
      if ($("last-page")) $("last-page").disabled = page >= totalPages;

      // Cập nhật nhãn tiến trình phân trang doanh nghiệp
      if ($("pagination-summary")) {
        const from = data.total ? (page - 1) * pageSize + 1 : 0;
        const to = Math.min(page * pageSize, data.total);
        $("pagination-summary").textContent = data.total
          ? `Hiển thị ${from} – ${to} trong tổng số ${data.total.toLocaleString("vi-VN")} tài khoản`
          : "Không có tài khoản phù hợp";
      }

      updateBulkBar();
      recovery.hidden = true;
      message("accounts-recovery-message", "");
      if (retryFocused) searchInput.focus();
    } catch (e) {
      if (requestId !== revision) return;
      if (e.status === 401 || $("account-rows").childElementCount) error("accounts-message", e);
      else {
        message("accounts-message", "");
        recovery.hidden = false;
        message("accounts-recovery-message", "Chưa tải được danh sách tài khoản. " + errorText(e), "error");
      }
    } finally {
      if (requestId === revision) retry.removeAttribute("aria-disabled");
    }
  }

  // Tải thống kê KPI Cards và cập nhật số lượng Tab
  async function loadKpiMetrics() {
    try {
      const [allRes, studentRes, lecturerRes, lockedRes, deletedRes] = await Promise.all([
        auth.request("/api/admin/users?pageSize=1"),
        auth.request("/api/admin/users?role=STUDENT&status=active&pageSize=1"),
        auth.request("/api/admin/users?role=LECTURER&pageSize=1"),
        auth.request("/api/admin/users?status=locked&pageSize=1"),
        auth.request("/api/admin/users?status=deleted&pageSize=1"),
      ]);

      const totalAccounts = allRes.total || 0;
      const activeStudents = studentRes.total || 0;
      const totalLecturers = lecturerRes.total || 0;
      const attentionAccounts = (lockedRes.total || 0) + (deletedRes.total || 0);

      if ($("kpi-total-accounts")) $("kpi-total-accounts").textContent = totalAccounts.toLocaleString("vi-VN");
      if ($("kpi-active-students")) $("kpi-active-students").textContent = activeStudents.toLocaleString("vi-VN");
      if ($("kpi-lecturers-count")) $("kpi-lecturers-count").textContent = totalLecturers.toLocaleString("vi-VN");
      if ($("kpi-locked-count")) $("kpi-locked-count").textContent = attentionAccounts.toLocaleString("vi-VN");

    } catch {
      // Bỏ qua lỗi thống kê ngầm để không gián đoạn thao tác người dùng
    }
  }

  function syncTabRole(role) {
    document.querySelectorAll("[data-role-tab]").forEach((tab) => {
      const isSelected = tab.dataset.roleTab === role;
      tab.classList.toggle("active", isSelected);
      tab.setAttribute("aria-pressed", String(isSelected));
    });
  }

  function applyFilters() {
    const roleVal = $("filter-role") ? $("filter-role").value : "";
    syncTabRole(roleVal);
    Object.assign(filters, {
      q: $("search") ? $("search").value.trim() : "",
      role: roleVal,
      studentClassId: $("filter-class") ? $("filter-class").value : "",
      status: $("filter-status") ? $("filter-status").value : ""
    });
    page = 1;
    void loadAccounts();
  }

  function openAction(kind, user) {
    if (actionBusy) return;
    action = { kind, userId: user.id, isActive: !user.isActive };
    $("account-action-form").reset();
    const titles = {
      reset: "Đặt lại mật khẩu",
      status: user.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản",
      delete: "Xóa sinh viên",
      restore: "Khôi phục sinh viên"
    };

    $("account-action-title").textContent = $("account-action-confirm").textContent = titles[kind];
    $("account-action-user").textContent = user.fullName + " · " + user.email;

    const descriptions = {
      reset: "Mật khẩu mới ít nhất 8 ký tự, tối đa 72 byte. Các phiên đăng nhập cũ sẽ bị thu hồi hiệu lực. " + (user.isActive ? "Người dùng được nhắc đổi mật khẩu sau khi đăng nhập." : "Tài khoản vẫn giữ trạng thái khóa."),
      status: user.isActive ? "Chặn quyền đăng nhập và thu hồi tất cả phiên cũ. Toàn bộ dữ liệu lớp và lịch sử điểm danh được bảo toàn nguyên vẹn." : "Cho phép người dùng đăng nhập trở lại bằng mật khẩu hiện có. Phiên cũ không được khôi phục tự động.",
      delete: "Đưa sinh viên vào danh sách Đã xóa và chặn đăng nhập. Dữ liệu lớp học phần, kết quả điểm danh vẫn giữ nguyên. Có thể khôi phục bất cứ lúc nào; email và MSSV tiếp tục được giữ để tránh trùng lặp.",
      restore: "Đưa sinh viên trở lại danh sách quản lý chung. Tài khoản vẫn giữ trạng thái khóa an toàn; quản trị viên có thể mở khóa riêng khi sẵn sàng.",
    };
    $("account-action-description").textContent = descriptions[kind];

    $("reset-password-fields").hidden = kind !== "reset";
    for (const key of ["newPassword", "confirmPassword"]) {
      const input = $("account-action-form").elements[key];
      if (input) { input.disabled = kind !== "reset"; input.required = kind === "reset"; }
    }

    $("delete-student-fields").hidden = kind !== "delete";
    const confirmation = $("account-action-form").elements.confirmationText;
    if (confirmation) { confirmation.disabled = kind !== "delete"; confirmation.required = kind === "delete"; }

    message("account-action-message", "");
    $("account-action-dialog").showModal();
  }

  $("account-action-cancel").onclick = () => {
    if (!actionBusy) $("account-action-dialog").close();
  };

  $("account-action-dialog").addEventListener("cancel", (e) => {
    if (actionBusy) e.preventDefault();
  });

  $("account-action-dialog").addEventListener("close", () => {
    $("account-action-form").reset();
    action = null;
  });

  $("account-action-form").onsubmit = async (e) => {
    e.preventDefault();
    if (!action || actionBusy) return;
    const current = { ...action }, form = $("account-action-form");
    let path = "/api/admin/users/" + current.userId, method = "PATCH", body;

    if (current.kind === "reset") {
      const password = form.elements.newPassword.value, confirmation = form.elements.confirmPassword.value;
      if (password !== confirmation) {
        message("account-action-message", "Xác nhận mật khẩu không khớp. Vui lòng nhập lại.", "error");
        return;
      }
      path += "/reset-password";
      method = "POST";
      body = { newPassword: password, confirmPassword: confirmation };
    } else if (current.kind === "delete") {
      method = "DELETE";
      body = { confirmationText: form.elements.confirmationText.value };
    } else if (current.kind === "restore") {
      path += "/restore";
      method = "POST";
      body = {};
    } else {
      path += "/status";
      body = { isActive: current.isActive };
    }

    actionBusy = true;
    busy("account-action-dialog", true);
    message("account-action-message", "Đang xử lý yêu cầu…");

    try {
      const data = await auth.request(path, method, body);
      $("account-action-dialog").close();
      await loadAccounts();
      void loadKpiMetrics();
      message("accounts-message", data.message);
    } catch (errorValue) {
      error("account-action-message", errorValue);
    } finally {
      actionBusy = false;
      busy("account-action-dialog", false);
    }
  };

  // SMART TABS EVENT LISTENERS
  document.querySelectorAll("[data-role-tab]").forEach((tab) => {
    tab.onclick = () => {
      closeSuggestions();
      const role = tab.dataset.roleTab;
      syncTabRole(role);
      if ($("filter-role")) {
        $("filter-role").value = role;
        const gv = role === "LECTURER";
        if ($("filter-class")) {
          $("filter-class").disabled = gv;
          if (gv) $("filter-class").value = "";
        }
      }
      applyFilters();
    };
  });

  // LIVE SEARCH DEBOUNCE & CUSTOM SUGGESTIONS LISTVIEW
  function closeSuggestions() {
    clearTimeout(searchTimer);
    searchTimer = null;
    suggestionRevision += 1;
    if (searchSuggestions) searchSuggestions.hidden = true;
  }

  async function renderSuggestions(query) {
    if (!query || !suggestionsList || !searchSuggestions || !searchRegion.contains(document.activeElement)) {
      closeSuggestions();
      return;
    }
    const revision = ++suggestionRevision;
    try {
      const res = await auth.request(`/api/admin/users?q=${encodeURIComponent(query)}&pageSize=5`);
      if (revision !== suggestionRevision || query !== searchInput.value.trim() || !searchRegion.contains(document.activeElement)) return;
      const matches = res.users || [];
      if (!matches.length) {
        const empty = document.createElement("p");
        empty.className = "suggestion-empty";
        empty.textContent = `Không tìm thấy tài khoản phù hợp với “${query}”.`;
        suggestionsList.replaceChildren(empty);
        searchSuggestions.hidden = false;
        return;
      }
      suggestionsList.replaceChildren();
      matches.forEach((u) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "suggestion-item";
        const isStudent = u.role === "STUDENT";
        const avatar = document.createElement("span");
        avatar.className = "sugg-avatar";
        avatar.textContent = u.fullName?.charAt(0).toUpperCase() || "U";
        avatar.setAttribute("aria-hidden", "true");
        const info = document.createElement("span");
        const name = document.createElement("strong");
        name.textContent = u.studentCode ? `${u.fullName} · ${u.studentCode}` : u.fullName;
        const meta = document.createElement("span");
        meta.className = "sugg-meta";
        meta.textContent = u.studentClass?.code ? `${u.email} · Lớp ${u.studentClass.code}` : u.email;
        info.append(name, meta);
        const role = document.createElement("span");
        role.className = "sugg-badge";
        role.textContent = isStudent ? "Sinh viên" : "Giảng viên";
        item.append(avatar, info, role);
        item.onclick = () => {
          searchInput.value = u.studentCode || u.fullName;
          searchInput.focus({ preventScroll: true });
          closeSuggestions();
          applyFilters();
        };
        suggestionsList.appendChild(item);
      });
      searchSuggestions.hidden = false;
    } catch {
      if (revision === suggestionRevision) closeSuggestions();
    }
  }

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      const q = searchInput.value.trim();
      closeSuggestions();
      searchTimer = setTimeout(() => {
        searchTimer = null;
        applyFilters();
        void renderSuggestions(q);
      }, 240);
    });

    searchRegion.addEventListener("focusout", (event) => {
      if (!searchRegion.contains(event.relatedTarget)) closeSuggestions();
    });

    document.addEventListener("click", (e) => {
      if (!searchRegion.contains(e.target)) closeSuggestions();
    });

    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeSuggestions();
    });

    searchSuggestions?.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      searchInput.focus({ preventScroll: true });
      closeSuggestions();
    });
  }

  // CHECKBOX CHỌN TẤT CẢ (SELECT ALL)
  const selectAllAccounts = $("select-all-accounts");
  if (selectAllAccounts) {
    selectAllAccounts.onchange = (e) => {
      const checked = e.target.checked;
      document.querySelectorAll(".account-row-checkbox").forEach((cb) => {
        cb.checked = checked;
      });
      updateBulkBar();
    };
  }

  // BULK ACTIONS BUTTONS
  if ($("bulk-lock-btn")) {
    $("bulk-lock-btn").onclick = async () => {
      const checked = Array.from(document.querySelectorAll(".account-row-checkbox:checked"));
      if (!checked.length) return;
      if (!confirm(`Bạn có chắc muốn KHÓA ${checked.length} tài khoản đã chọn?`)) return;
      message("accounts-message", `Đang khóa ${checked.length} tài khoản…`);
      try {
        for (const cb of checked) {
          await auth.request(`/api/admin/users/${cb.value}/status`, "PATCH", { isActive: false });
        }
        await loadAccounts();
        void loadKpiMetrics();
        message("accounts-message", `Đã khóa thành công ${checked.length} tài khoản.`);
      } catch (err) {
        error("accounts-message", err);
      }
    };
  }

  if ($("bulk-unlock-btn")) {
    $("bulk-unlock-btn").onclick = async () => {
      const checked = Array.from(document.querySelectorAll(".account-row-checkbox:checked"));
      if (!checked.length) return;
      if (!confirm(`Bạn có chắc muốn MỞ KHÓA ${checked.length} tài khoản đã chọn?`)) return;
      message("accounts-message", `Đang mở khóa ${checked.length} tài khoản…`);
      try {
        for (const cb of checked) {
          await auth.request(`/api/admin/users/${cb.value}/status`, "PATCH", { isActive: true });
        }
        await loadAccounts();
        void loadKpiMetrics();
        message("accounts-message", `Đã mở khóa thành công ${checked.length} tài khoản.`);
      } catch (err) {
        error("accounts-message", err);
      }
    };
  }

  if ($("bulk-clear-btn")) {
    $("bulk-clear-btn").onclick = () => {
      if (selectAllAccounts) selectAllAccounts.checked = false;
      document.querySelectorAll(".account-row-checkbox").forEach((cb) => { cb.checked = false; });
      updateBulkBar();
    };
  }

  // PAGE SIZE SELECT
  if ($("page-size-select")) {
    $("page-size-select").onchange = () => {
      pageSize = Number($("page-size-select").value) || 20;
      page = 1;
      void loadAccounts();
    };
  }

  // FIRST & LAST PAGE BUTTONS
  if ($("first-page")) {
    $("first-page").onclick = () => {
      if (page > 1) {
        page = 1;
        void loadAccounts();
      }
    };
  }

  if ($("last-page")) {
    $("last-page").onclick = () => {
      if (page < totalPages) {
        page = totalPages;
        void loadAccounts();
      }
    };
  }

  if ($("create-role")) $("create-role").onchange = studentFields;
  studentFields();

  if ($("admin-class-search")) $("admin-class-search").oninput = renderClasses;
  if ($("admin-class-status")) $("admin-class-status").onchange = renderClasses;

  if ($("filter-role")) {
    $("filter-role").onchange = () => {
      const gv = $("filter-role").value === "LECTURER";
      if ($("filter-class")) {
        $("filter-class").disabled = gv;
        if (gv) $("filter-class").value = "";
      }
      syncTabRole($("filter-role").value);
    };
  }

  if ($("filter-form")) {
    $("filter-form").onsubmit = (e) => {
      e.preventDefault();
      closeSuggestions();
      applyFilters();
    };
  }

  $("accounts-retry").onclick = () => {
    if ($("accounts-retry").getAttribute("aria-disabled") === "true") return;
    void loadAccounts().then(loadKpiMetrics);
  };

  if ($("clear-filter")) {
    $("clear-filter").onclick = () => {
      closeSuggestions();
      $("filter-form").reset();
      if ($("filter-class")) $("filter-class").disabled = false;
      syncTabRole("");
      applyFilters();
      renderClasses();
      ["filter-role", "filter-class", "filter-status"].forEach((id) => {
        const el = $(id);
        if (el) el.dispatchEvent(new Event("change"));
      });
    };
  }

  if ($("previous")) {
    $("previous").onclick = () => {
      if (page > 1) { page--; void loadAccounts(); }
    };
  }

  if ($("next")) {
    $("next").onclick = () => {
      if (page < totalPages) { page++; void loadAccounts(); }
    };
  }

  if ($("edit-cancel")) {
    $("edit-cancel").onclick = () => {
      if ($("edit-dialog").dataset.busy !== "true") $("edit-dialog").close();
    };
  }

  if ($("edit-dialog-close")) {
    $("edit-dialog-close").onclick = () => {
      if ($("edit-dialog").dataset.busy !== "true") $("edit-dialog").close();
    };
  }

  if ($("edit-form")) {
    $("edit-form").onsubmit = async (e) => {
      e.preventDefault();
      if ($("edit-dialog").dataset.busy === "true") return;
      busy("edit-dialog", true);
      try {
        const data = await auth.request("/api/admin/users/" + editingId, "PATCH", Object.fromEntries(new FormData(e.target)));
        $("edit-dialog").close();
        await loadAccounts();
        void loadKpiMetrics();
        message("accounts-message", data.message);
      } catch (v) {
        error("edit-message", v);
      } finally {
        busy("edit-dialog", false);
      }
    };
  }

  if ($("class-create-open")) $("class-create-open").onclick = classEditor.openCreate;

  if ($("create-form")) {
    $("create-form").onsubmit = async (e) => {
      e.preventDefault();
      if ($("create-dialog").dataset.busy === "true") return;
      busy("create-dialog", true);
      try {
        const data = await auth.request("/api/admin/users", "POST", Object.fromEntries(new FormData(e.target)));
        e.target.reset();
        studentFields();
        $("create-dialog").close();
        await loadAccounts();
        void loadKpiMetrics();
        message("create-message", data.message + " · " + data.user.email);
      } catch (v) {
        error("create-dialog-message", v);
      } finally {
        busy("create-dialog", false);
      }
    };
  }

  try {
    const user = await auth.sync();
    if (!user) { auth.showLogin(); return; }
    if (user.role !== "ADMIN") { auth.openHome(); return; }
    await loadClasses();
    await loadAccounts();
    void loadKpiMetrics();
  } catch (v) {
    error("qa-auth-status", v);
  }
});
