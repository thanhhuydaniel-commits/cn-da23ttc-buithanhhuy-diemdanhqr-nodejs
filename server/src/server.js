const http = require("node:http");
const app = require("./app");
const connectDB = require("./config/db");
const setupSocketIO = require("./socket");
const KetQuaDiemDanh = require("./models/KetQuaDiemDanh");

const server = http.createServer(app);

// Gắn Socket.IO vào cùng máy chủ HTTP.
const io = setupSocketIO(server);
app.set("io", io);

const PORT = Number(process.env.PORT || 3000);

server.on("error", (error) => {
  console.error("Lỗi máy chủ HTTP:", error.code);
  process.exit(1);
});

async function startServer() {
  try {
    await connectDB();

    // Chờ tạo xong collection và chỉ mục trước khi nhận request.
    await KetQuaDiemDanh.init();

    console.log(
      "AttendanceRecord và chỉ mục chống trùng đã sẵn sàng."
    );

    server.listen(PORT, () => {
      console.log(
        `Backend đang chạy tại http://localhost:${PORT}`
      );

      console.log(
        "Socket.IO đã được gắn vào máy chủ HTTP."
      );
    });
  } catch (error) {
    console.error(
      "Không thể khởi động backend. Kiểm tra MongoDB, cấu hình và chỉ mục.",
      error.name,
      error.code || ""
    );

    process.exit(1);
  }
}

startServer();