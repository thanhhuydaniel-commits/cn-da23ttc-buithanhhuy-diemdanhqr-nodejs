const { Server } = require("socket.io");
const sessionMiddleware = require("../config/session");
const { checkLoginSession } = require("../middleware/auth");
const taoPhongQrDiemDanh = require("./phongQrDiemDanh");

// Tạo lỗi xác thực để gửi về client.
function authError(message, code = 401) {
  return Object.assign(new Error(message), { data: { code } });
}

function publicError(error) {
  if (error.data) return error;
  console.error("Lỗi xác minh Socket.IO:", error.name);
  return authError("Không thể xác minh kết nối. Vui lòng thử lại.", 500);
}

// Kiểm tra phiên đăng nhập và tài khoản của kết nối.
async function getSocketUser(socket, reloadSession = false) {
  const req = socket.request;
  if (!req.session) throw authError("Bạn chưa đăng nhập.");

  if (reloadSession) {
    await new Promise((resolve, reject) => {
      req.session.reload((error) => (error ? reject(authError("Phiên đăng nhập không còn hợp lệ.")) : resolve()));
    });
  }

  const { user: nguoiDung, message } = await checkLoginSession(req.session, req.sessionID);
  if (!nguoiDung) throw authError(message);

  // Kênh này phục vụ màn hình hiển thị QR của giảng viên.
  if (nguoiDung.role !== "LECTURER") throw authError("Bạn không có quyền kết nối màn hình giảng viên.", 403);

  return { id: nguoiDung._id.toString(), fullName: nguoiDung.fullName, role: nguoiDung.role };
}

function setupSocketIO(httpServer) {
  const port = Number(process.env.PORT || 3000);
  const allowedOrigins = new Set([`http://localhost:${port}`, `http://127.0.0.1:${port}`]);

  const isSameOrigin = (req, origin) => {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const rawHost = req.headers["x-forwarded-host"] || req.headers.host || "";
      const requestHost = String(rawHost).split(",")[0].trim().toLowerCase();
      return Boolean(requestHost) && originHost === requestHost;
    } catch {
      return false;
    }
  };

  const io = new Server(httpServer, {
    // Cho phép cùng domain (Render/tunnel/LAN) và localhost. Client vẫn phải xác minh session.
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      const allowed = !origin || allowedOrigins.has(origin) || isSameOrigin(req, origin);
      callback(null, allowed);
    },
  });

  // Dùng chung session với các API Express.
  io.engine.use(sessionMiddleware);

  const qrRooms = taoPhongQrDiemDanh(io, getSocketUser);
  io.attendanceQrRooms = qrRooms;

  // Kiểm tra trước khi chấp nhận kết nối.
  io.use(async (socket, next) => {
    try {
      socket.data.user = await getSocketUser(socket);
      next();
    } catch (error) {
      next(publicError(error));
    }
  });

  io.on("connection", (socket) => {
    qrRooms.registerSocket(socket);

    function disconnectWithError(error) {
      const safeError = publicError(error);
      socket.emit("auth:error", { message: safeError.message, code: safeError.data.code });
      socket.disconnect(true);
    }

    const revalidate = async () => {
      try {
        socket.data.user = await getSocketUser(socket, true);
        return true;
      } catch (error) {
        disconnectWithError(error);
        return false;
      }
    };

    // Kiểm tra lại trước mỗi sự kiện nhận từ client.
    socket.use(async (packet, next) => {
      if (await revalidate()) next();
    });

    // Đóng kết nối khi hết thời hạn đăng nhập.
    const expiryTimer = setTimeout(
      () => disconnectWithError(authError("Phiên đăng nhập đã hết hạn.")),
      Math.max(0, socket.request.session.authExpiresAt - Date.now())
    );

    // Kiểm tra định kỳ khi client không gửi sự kiện.
    const checkTimer = setInterval(revalidate, 30 * 1000);

    socket.on("disconnect", () => {
      clearTimeout(expiryTimer);
      clearInterval(checkTimer);
    });

    socket.emit("system:ready", { message: "Socket.IO đã kết nối thành công.", user: socket.data.user });

    // Sự kiện thử gửi và nhận dữ liệu hai chiều.
    socket.on("system:ping", (callback) => {
      if (typeof callback === "function") {
        callback({ message: "Backend đã nhận tín hiệu Socket.IO.", serverTime: new Date().toISOString() });
      }
    });
  });

  return io;
}

module.exports = setupSocketIO;
