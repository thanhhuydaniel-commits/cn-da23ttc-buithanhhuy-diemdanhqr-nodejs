const http = require("node:http");
const app = require("./app");
const connectDB = require("./config/db");

const server = http.createServer(app);
const PORT = Number(process.env.PORT || 3000);

server.on("error", (error) => {
  console.error("Lỗi máy chủ HTTP:", error.code);
  process.exit(1);
});

async function startServer() {
  try {
    await connectDB();

    server.listen(PORT, () => {
      console.log(`Backend đang chạy tại http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error(
      "Không thể khởi động backend. Kiểm tra .env và dịch vụ MongoDB.",
      error.name
    );

    process.exit(1);
  }
}

startServer();