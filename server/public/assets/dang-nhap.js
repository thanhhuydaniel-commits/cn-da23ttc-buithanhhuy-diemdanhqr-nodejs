document.addEventListener("DOMContentLoaded", () => {
  const auth = window.AttendanceAuth;
  const status = document.getElementById("qa-auth-status");
  const form = document.getElementById("login-form");
  const submit = document.getElementById("submit");
  const password = document.getElementById("password");
  let signingIn = false;

  function showStatus(text, kind) {
    status.dataset.kind = kind;
    status.textContent = text;
  }

  const params = new URLSearchParams(location.search);
  if (params.get("phienBiThayThe") === "1") {
    showStatus("Tài khoản của bạn vừa được đăng nhập ở nơi khác. Vui lòng đăng nhập lại.", "info");
  } else if (params.has("passwordChanged")) {
    showStatus("Đổi mật khẩu thành công. Vui lòng đăng nhập lại.", "success");
  } else if (params.has("phienHetHan")) {
    showStatus("Phiên đăng nhập không còn hiệu lực. Vui lòng đăng nhập lại.", "info");
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (signingIn) return;
    const identifier = document.getElementById("email").value.trim();
    const email = /^\d+$/.test(identifier) ? identifier + "@st.tvu.edu.vn" : identifier;
    signingIn = true;
    form.setAttribute("aria-busy", "true");
    submit.setAttribute("aria-disabled", "true");
    showStatus("Đang đăng nhập…", "pending");
    try {
      await auth.request("/api/auth/login", "POST", { email, password: password.value });
      password.value = "";
      auth.openHome();
    } catch (error) {
      if (error.status) showStatus(error.message || "Đăng nhập không thành công. Vui lòng thử lại.", "error");
      else if (error.name === "TimeoutError" || error.name === "AbortError") showStatus("Máy chủ phản hồi quá chậm. Vui lòng thử lại.", "error");
      else showStatus("Không kết nối được máy chủ. Hãy kiểm tra kết nối rồi thử lại.", "error");
    } finally {
      signingIn = false;
      form.removeAttribute("aria-busy");
      submit.removeAttribute("aria-disabled");
    }
  });
});
