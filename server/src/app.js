const express = require("express");
const path = require("node:path");
const sessionMiddleware = require("./config/session");
const {
  generateToken,
  csrfSynchronisedProtection,
} = require("./config/csrf");

const authRoutes = require("./routes/authRoutes");

const lopSinhVienRoutes = require("./routes/lopSinhVienRoutes");

const lopHocPhanRoutes = require("./routes/lopHocPhanRoutes");

const diemDanhRoutes = require("./routes/diemDanhRoutes");
const adminRoutes = require("./routes/adminRoutes");
const trangSinhVienRoutes = require("./routes/trangSinhVienRoutes");
const { authenticateSession, SESSION_REPLACED } = require("./middleware/auth");
const { requireRole } = require("./middleware/requireRole");

const app = express();

// Nhận thông tin request qua HTTPS proxy trên Render hoặc tunnel chạy trên máy này.
app.set("trust proxy", process.env.NODE_ENV === "production" ? 1 : "loopback");

app.use(express.json());
app.use(sessionMiddleware);

// Ưu tiên phục vụ bản build ReactJS làm giao diện chính; giữ /assets cũ làm dự phòng.
const clientDistDir = path.join(__dirname, "../../client/dist");
const clientIndexFile = path.join(clientDistDir, "index.html");
app.use(express.static(clientDistDir, { index: false }));
app.use("/assets", express.static(path.join(__dirname, "../public/assets")));

function sendClientApp(res) {
  res.set("Cache-Control", "no-store");
  return res.sendFile(clientIndexFile);
}

async function pageAuth(req, res, next) {
  res.set("Cache-Control", "no-store");
  const hadSession = Boolean(req.session?.userId);
  const result = await authenticateSession(req, res);
  if (result === SESSION_REPLACED) return res.redirect("/?phienBiThayThe=1");
  const { user } = result;
  if (!user) return res.redirect(hadSession ? "/?phienHetHan=1" : "/");
  req.authUser = user;
  next();
}

app.get("/", async (req, res) => {
  const hadSession = Boolean(req.session?.userId);
  const result = await authenticateSession(req, res);
  if (result === SESSION_REPLACED) {
    if (req.query.phienBiThayThe === "1") return sendClientApp(res);
    return res.set("Cache-Control", "no-store").redirect("/?phienBiThayThe=1");
  }
  const { user } = result;
  if (hadSession && !user) {
    if (req.query.phienHetHan === "1") return sendClientApp(res);
    return res.set("Cache-Control", "no-store").redirect("/?phienHetHan=1");
  }
  return sendClientApp(res);
});
app.get("/account/password", pageAuth, (req, res) => res.redirect("/"));

// Tiếp tục nhận các liên kết đã lưu trước khi gom giao diện về ReactJS.
app.get("/login", (req, res) => {
  const queryStart = req.originalUrl.indexOf("?");
  const query = queryStart === -1 ? "" : req.originalUrl.slice(queryStart);
  res.redirect("/" + query);
});
app.get("/admin", pageAuth, requireRole("ADMIN"), (req, res) => res.redirect("/"));
app.get(["/lecturer-test", "/qr-test", "/socket-test", "/student-test", "/scan-test"], (req, res) => res.redirect("/"));

app.get("/vendor/html5-qrcode.min.js", (req, res) => {
  res.sendFile(path.join(__dirname, "../node_modules/html5-qrcode/html5-qrcode.min.js"));
});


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
app.use("/api/admin", adminRoutes);
app.use("/api/catalog", require("./routes/danhMucRoutes"));
app.use("/api/student", trangSinhVienRoutes);
app.use("/api/student-classes", lopSinhVienRoutes);
app.use("/api/course-sections", lopHocPhanRoutes);
app.use("/api/attendance-sessions", diemDanhRoutes);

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
