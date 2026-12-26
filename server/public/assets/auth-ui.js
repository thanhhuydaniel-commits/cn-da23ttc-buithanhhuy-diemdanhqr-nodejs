(() => {
  "use strict";
  let currentUser = null;
  let syncing;
  let reminderDialog;
  let redirecting = false;
  const roleLabels = { ADMIN: "Quản trị", LECTURER: "Giảng viên", STUDENT: "Sinh viên" };

  function showLogin(code) {
    if (redirecting) return;
    redirecting = true;
    location.replace(code === "SESSION_REPLACED" ? "/?phienBiThayThe=1" : "/?phienHetHan=1");
  }

  function openHome() {
    history.replaceState(null, "", "/");
    location.reload();
  }

  async function request(url, method = "GET", body, { timeoutMs = 15000 } = {}) {
    const headers = {};
    if (method !== "GET") {
      const csrf = await request("/api/auth/csrf-token");
      headers["x-csrf-token"] = csrf.csrfToken;
      headers["Content-Type"] = "application/json";
    }
    const response = await fetch(url, {
      method, headers, credentials: "same-origin", cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.message || "Không thực hiện được yêu cầu.");
      error.status = response.status;
      error.code = data.code;
      if (error.status === 401 && error.code === "SESSION_REPLACED") showLogin(error.code);
      throw error;
    }
    return data;
  }

  function button(text, action) {
    const item = document.createElement("button");
    item.type = "button"; item.textContent = text; item.addEventListener("click", action);
    return item;
  }

  function renderBar() {
    let header = document.getElementById("qa-account-bar");
    if (!header) {
      header = document.createElement("header");
      header.id = "qa-account-bar";
      header.className = "qa-account-bar";
      document.body.prepend(header);
    }

    const identity = document.createElement("div");
    identity.className = "qa-identity";
    const brand = document.createElement("a");
    brand.href = "/";
    brand.className = "qa-brand";
    brand.textContent = "Điểm danh QR";
    identity.append(brand);
    header.replaceChildren(identity);
    if (!currentUser) return;

    const role = document.createElement("span");
    role.className = "qa-role";
    role.textContent = roleLabels[currentUser.role];
    identity.append(role);

    const account = document.createElement("nav");
    account.className = "qa-account-actions";
    account.setAttribute("aria-label", "Tài khoản");
    const name = document.createElement("span");
    name.className = "qa-account-name";
    name.textContent = currentUser.fullName;
    const password = document.createElement("a");
    password.href = "/account/password";
    password.textContent = "Đổi mật khẩu";
    if (location.pathname === password.pathname) password.setAttribute("aria-current", "page");
    const logout = button("Đăng xuất", async (event) => {
      const control = event.currentTarget;
      control.disabled = true;
      try { await request("/api/auth/logout", "POST", {}); openHome(); }
      catch (error) {
        if (error.status === 401) { showLogin(); return; }
        control.disabled = false;
        window.alert(error.message);
      }
    });
    account.append(name, password, logout);
    header.append(account);
  }

  async function maybeRemind() {
    if (!currentUser?.usesInitialPassword || location.pathname === "/account/password") return;
    const { show } = await request("/api/auth/password-reminder/claim", "POST", {});
    if (!show) return;
    reminderDialog?.remove();
    reminderDialog = document.createElement("dialog"); reminderDialog.className = "qa-reminder";
    const title = document.createElement("h2"); title.id = "qa-reminder-title"; title.textContent = "Bảo vệ tài khoản";
    reminderDialog.setAttribute("aria-labelledby", title.id);
    const message = document.createElement("p"); message.textContent = "Bạn đang sử dụng mật khẩu ban đầu. Hãy đổi mật khẩu để bảo vệ tài khoản.";
    const actions = document.createElement("div"); actions.className = "actions";
    const change = button("Đổi mật khẩu", () => location.assign("/account/password")); change.className = "primary";
    actions.append(change, button("Để sau", () => reminderDialog.close()));
    reminderDialog.append(title, message, actions); document.body.append(reminderDialog); reminderDialog.showModal();
  }

  async function sync() {
    if (syncing) return syncing;
    syncing = (async () => {
      try { currentUser = (await request("/api/auth/me")).user; }
      catch (error) { if (error.status !== 401) throw error; currentUser = null; }
      renderBar();
      // Lời nhắc không được ngăn người dùng tiếp tục nghiệp vụ khi mạng lỗi.
      try { await maybeRemind(); } catch { /* Có thể thử lại ở lần tải trang sau. */ }
      return currentUser;
    })();
    try { return await syncing; } finally { syncing = null; }
  }

  function watchSession() {
    let checking = false;
    async function check() {
      if (document.hidden || checking || syncing || redirecting) return;
      checking = true;
      try {
        await request("/api/auth/me");
      } catch (error) {
        if (error.status === 401) showLogin(error.code);
      } finally {
        checking = false;
      }
    }
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) void check();
    });
    setInterval(check, 15000);
  }

  window.AttendanceAuth = { request, sync, openHome, showLogin };
  document.addEventListener("DOMContentLoaded", () => {
    renderBar();
    if (document.body.dataset.page === "login") return;
    watchSession();
    void sync().catch((error) => {
      const status = document.getElementById("qa-auth-status");
      if (status) status.textContent = error.message;
    });
  });
})();
