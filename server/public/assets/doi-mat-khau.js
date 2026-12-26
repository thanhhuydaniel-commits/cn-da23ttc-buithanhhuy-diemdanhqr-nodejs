document.addEventListener("DOMContentLoaded", () => {
  const auth = window.AttendanceAuth;
  const form = document.getElementById("password-form");
  const save = document.getElementById("save");
  const retry = document.getElementById("password-retry");
  const status = document.getElementById("password-status");
  const fields = form.elements;
  const utf8 = new TextEncoder();
  const incorrectPassword = "Mật khẩu hiện tại không đúng.";
  const expiredSessionMessages = new Set([
    "Bạn chưa đăng nhập.",
    "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    "Tài khoản không khả dụng. Vui lòng đăng nhập lại.",
    "Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.",
  ]);
  let checking = false, ready = false, saving = false;

  function showStatus(text, kind = "info") {
    status.dataset.kind = kind;
    status.textContent = text;
  }

  function requestMessage(error) {
    if (error.status) return error.message || "Không thực hiện được yêu cầu. Vui lòng thử lại.";
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      return "Máy chủ phản hồi quá chậm. Vui lòng thử lại.";
    }
    return "Không kết nối được máy chủ. Hãy kiểm tra kết nối rồi thử lại.";
  }

  function showFieldError(field, text) {
    field.setAttribute("aria-invalid", "true");
    showStatus(text, "error");
    field.focus();
  }

  function validate({ currentPassword, newPassword, confirmPassword }) {
    if (!currentPassword) return [fields.currentPassword, "Nhập mật khẩu hiện tại."];
    if (utf8.encode(currentPassword).length > 72) {
      return [fields.currentPassword, "Mật khẩu hiện tại không thể vượt quá 72 byte."];
    }
    if (newPassword.length < 8 || utf8.encode(newPassword).length > 72) {
      return [fields.newPassword, "Mật khẩu mới phải có ít nhất 8 ký tự và tối đa 72 byte."];
    }
    if (newPassword !== confirmPassword) return [fields.confirmPassword, "Xác nhận mật khẩu không khớp."];
    if (newPassword === currentPassword) return [fields.newPassword, "Mật khẩu mới phải khác mật khẩu hiện tại."];
    return null;
  }

  async function verifySession() {
    if (checking) return;
    const retryFocused = document.activeElement === retry;
    checking = true;
    ready = false;
    save.disabled = true;
    form.setAttribute("aria-busy", "true");
    retry.setAttribute("aria-disabled", "true");
    showStatus("Đang kiểm tra phiên đăng nhập…", "pending");
    try {
      if (!await auth.sync()) { auth.showLogin(); return; }
      ready = true;
      save.disabled = false;
      retry.hidden = true;
      showStatus("");
      if (retryFocused && [retry, document.body].includes(document.activeElement)) {
        fields.currentPassword.focus({ preventScroll: true });
      }
    } catch (error) {
      showStatus("Chưa kiểm tra được phiên đăng nhập. " + requestMessage(error), "error");
      retry.hidden = false;
    } finally {
      checking = false;
      form.removeAttribute("aria-busy");
      retry.removeAttribute("aria-disabled");
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!ready || saving) return;
    const values = Object.fromEntries(new FormData(form));
    const invalid = validate(values);
    if (invalid) { showFieldError(...invalid); return; }

    saving = true;
    form.setAttribute("aria-busy", "true");
    save.setAttribute("aria-disabled", "true");
    showStatus("Đang lưu mật khẩu…", "pending");
    try {
      await auth.request("/api/auth/password", "PATCH", values);
      ready = false;
      save.disabled = true;
      form.reset();
      location.replace("/?passwordChanged=1");
    } catch (error) {
      if ((error.status === 401 && expiredSessionMessages.has(error.message)) ||
          (error.status === 409 && error.message === "Tài khoản vừa thay đổi. Vui lòng đăng nhập lại.")) {
        ready = false;
        save.disabled = true;
        auth.showLogin();
      } else if (error.status === 401 && error.message === incorrectPassword && fields.currentPassword.value === values.currentPassword) {
        showFieldError(fields.currentPassword, incorrectPassword);
      } else {
        showStatus(requestMessage(error), "error");
      }
    } finally {
      saving = false;
      form.removeAttribute("aria-busy");
      save.removeAttribute("aria-disabled");
    }
  });

  for (const field of [fields.currentPassword, fields.newPassword, fields.confirmPassword]) {
    field.addEventListener("input", () => field.removeAttribute("aria-invalid"));
  }
  retry.addEventListener("click", () => void verifySession());
  void verifySession();
});
