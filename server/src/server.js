const http = require("node:http");
const app = require("./app");

const server = http.createServer(app);
const PORT = 3000;

server.listen(PORT, () => {
  console.log(`Backend đang chạy tại http://localhost:${PORT}`);
});