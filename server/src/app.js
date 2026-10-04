const express = require("express");
const sessionMiddleware = require("./config/session");
const {
  generateToken,
  csrfSynchronisedProtection,
} = require("./config/csrf");

const authRoutes = require("./routes/authRoutes");

const studentClassRoutes = require("./routes/studentClassRoutes");

const courseSectionRoutes = require("./routes/courseSectionRoutes");

const app = express();

app.use(express.json());
app.use(sessionMiddleware);

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "Backend đang hoạt động",
  });
});

app.get("/api/auth/csrf-token", (req, res) => {
  res.set("Cache-Control", "no-store");

  res.json({
    csrfToken: generateToken(req),
  });
});

// Các API thay đổi dữ liệu sẽ được đặt sau middleware này.
app.use(csrfSynchronisedProtection);
app.use("/api/auth", authRoutes);
app.use("/api/student-classes", studentClassRoutes);
app.use("/api/course-sections", courseSectionRoutes);

// Middleware xử lý lỗi phải đặt cuối cùng.
app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error.code === "EBADCSRFTOKEN") {
    return res.status(403).json({
      message: "CSRF token không hợp lệ. Vui lòng lấy lại token.",
    });
  }

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      message: "Dữ liệu JSON không hợp lệ.",
    });
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({
      message: "Dữ liệu gửi lên vượt quá dung lượng cho phép.",
    });
  }

  console.error("Lỗi xử lý yêu cầu:", error.name);

  res.status(500).json({
    message: "Hệ thống gặp lỗi. Vui lòng thử lại.",
  });
});

module.exports = app;