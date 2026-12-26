const assert = require("node:assert/strict");
const { QR_INTERVAL_MS, createQrToken, verifyQrToken } = require("../services/qrTokenService");

function main() {
  const sessionA = "111111111111111111111111";
  const sessionB = "222222222222222222222222";

  // Giả lập thời gian, không cần ngồi chờ 5 giây.
  const start = Math.floor(Date.now() / QR_INTERVAL_MS) * QR_INTERVAL_MS;
  const qr = createQrToken(sessionA, start);

  assert.equal(verifyQrToken(sessionA, qr.token, start + 1000).valid, true);
  assert.equal(verifyQrToken(sessionA, qr.token, start + QR_INTERVAL_MS - 1).valid, true);
  console.log("PASS 1: Token hợp lệ trong khe 5 giây hiện tại.");

  assert.equal(verifyQrToken(sessionA, qr.token, start + QR_INTERVAL_MS).code, "EXPIRED_TOKEN");
  console.log("PASS 2: Token cũ bị từ chối ngay khi sang khe mới.");

  const nextQr = createQrToken(sessionA, start + QR_INTERVAL_MS);
  assert.notEqual(nextQr.token, qr.token);
  assert.equal(verifyQrToken(sessionA, nextQr.token, start + QR_INTERVAL_MS).valid, true);
  assert.equal(verifyQrToken(sessionA, nextQr.token, start).valid, false);
  console.log("PASS 3: Token đổi mỗi khe; token tương lai chưa dùng được.");

  const editedToken = qr.token.slice(0, -1) + (qr.token.endsWith("0") ? "1" : "0");
  assert.equal(verifyQrToken(sessionA, editedToken, start).valid, false);
  console.log("PASS 4: Từ chối token bị sửa.");

  assert.equal(verifyQrToken(sessionB, qr.token, start).valid, false);
  console.log("PASS 5: Token của phiên A không dùng được cho phiên B.");

  for (const badToken of [null, {}, "", "abc", "x".repeat(101)]) {
    assert.equal(verifyQrToken(sessionA, badToken, start).valid, false);
  }
  console.log("PASS 6: Từ chối token sai định dạng.");
  console.log("ĐẠT: Phần tạo và xác minh token QR hoạt động đúng.");
}

try {
  main();
} catch (error) {
  console.error("Kiểm thử thất bại:", error.message);
  process.exitCode = 1;
}