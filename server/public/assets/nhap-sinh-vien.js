document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const auth = window.AttendanceAuth;

  const fileInput = $("student-import-file");
  const previewButton = $("student-import-preview");
  const confirmButton = $("student-import-confirm");

  const excelContentType =
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  let busy = false;
  let previewId = "";
  let previewFile = null;

  function message(text, kind = "success") {
    $("student-import-message").textContent = text;
    $("student-import-message").dataset.kind = kind;
  }

  function updateButtons() {
    fileInput.disabled = busy;
    previewButton.disabled = busy || !fileInput.files[0];
    confirmButton.disabled = busy || !previewId;
  }

  function render(data) {
    const summary = data.summary;

    $("student-import-summary").textContent =
      "Tổng: " + summary.total +
      " · Có thể tạo: " + summary.readyCount +
      " · Đã tạo: " + summary.createdCount +
      (summary.classesCreatedCount === undefined
        ? " · Lớp sẽ tạo: " + summary.classesToCreateCount
        : " · Lớp đã tạo: " + summary.classesCreatedCount) +
      " · Bỏ qua: " + summary.skippedCount +
      " · Lỗi/chưa xử lý: " + summary.errorCount;

    const body = $("student-import-rows");
    body.replaceChildren();

    for (const item of data.rows) {
      const row = document.createElement("tr");

      const values = [
        item.rowNumber,
        item.studentCode,
        item.fullName,
        item.studentClassName && item.studentClassName !== item.studentClassCode
          ? item.studentClassCode + " · " + item.studentClassName
          : item.studentClassCode,
        item.email,
        item.message,
      ];

      for (const value of values) {
        const cell = document.createElement("td");
        cell.textContent = String(value ?? "");
        row.append(cell);
      }

      body.append(row);
    }
  }

  async function upload(path, file, id = "") {
    const { csrfToken } = await auth.request(
      "/api/auth/csrf-token"
    );

    const headers = {
      "Content-Type": excelContentType,
      "x-csrf-token": csrfToken,
    };

    if (id) {
      headers["x-import-preview-id"] = id;
    }

    // Gửi File trực tiếp, không chuyển file thành JSON.
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers,
      body: file,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error(
        data.message || "Không xử lý được file Excel."
      );

      error.status = response.status;
      throw error;
    }

    return data;
  }

  function showError(error) {
    message(error.message || "Không kết nối được máy chủ.", "error");

    if (error.status === 401) {
      auth.showLogin();
    }
  }

  fileInput.addEventListener("change", () => {
    previewId = "";
    previewFile = null;

    $("student-import-rows").replaceChildren();
    $("student-import-summary").textContent = "";

    message("Đã chọn file. Bấm Xem trước để kiểm tra.");
    updateButtons();
  });

  previewButton.addEventListener("click", async () => {
    if (busy) return;

    const file = fileInput.files[0];
    if (!file) return;

    previewId = "";
    previewFile = null;

    if (!/\.xlsx$/i.test(file.name)) {
      message("Chỉ nhận file Excel .xlsx.", "error");
      updateButtons();
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      message("File vượt quá 2 MB.", "error");
      updateButtons();
      return;
    }

    busy = true;
    updateButtons();
    message("Đang đọc và kiểm tra file…");

    try {
      const data = await upload(
        "/api/admin/student-import/preview",
        file
      );

      render(data);

      if (
        data.summary.errorCount === 0 &&
        data.summary.readyCount > 0
      ) {
        previewId = data.previewId;
        previewFile = file;

        message(
          "File hợp lệ. Hãy kiểm tra lớp và tài khoản sẽ tạo. " +
          "Kiểm tra danh sách rồi bấm Xác nhận nhập sinh viên."
        );
      } else if (data.summary.errorCount > 0) {
        message(
          "Có dòng lỗi. Hãy sửa file, lưu lại và chọn lại file để xem trước.",
          "error"
        );
      } else {
        message(
          "Các tài khoản đều đã tồn tại. Không có tài khoản mới cần tạo."
        );
      }
    } catch (error) {
      showError(error);
    } finally {
      busy = false;
      updateButtons();
    }
  });

  confirmButton.addEventListener("click", async () => {
    if (busy || !previewId || !previewFile) return;

    const id = previewId;
    const file = previewFile;

    previewId = "";
    previewFile = null;
    busy = true;

    updateButtons();

    message(
      "Đang tạo lớp và tài khoản còn thiếu. " +
      "Vui lòng chờ, không tải lại trang."
    );

    try {
      const data = await upload(
        "/api/admin/student-import/confirm",
        file,
        id
      );

      render(data);

      message(
        data.message,
        data.summary.errorCount > 0 ? "error" : "success"
      );

      try { await window.AdminUI.refreshClasses(); }
      catch { message(data.message + " Tải lại trang để cập nhật danh sách lớp.", "error"); }
    } catch (error) {
      showError(error);
    } finally {
      busy = false;
      updateButtons();
    }
  });

  updateButtons();
});
