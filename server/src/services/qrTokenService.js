const { createHmac, timingSafeEqual } = require("node:crypto");

const QR_INTERVAL_MS = 5000;
const secret = process.env.QR_TOKEN_SECRET;

if (typeof secret !== "string" || !/^[a-f0-9]{64}$/i.test(secret)) {
  throw new Error("QR_TOKEN_SECRET phải là chuỗi hex gồm 64 ký tự.");
}

const key = Buffer.from(secret, "hex");

function normalizeSessionId(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/i.test(value)) {
    return null;
  }

  return value.toLowerCase();
}

function getSlot(now) {
  if (!Number.isSafeInteger(now) || now < 0) {
    throw new Error("Thời gian máy chủ không hợp lệ.");
  }

  return Math.floor(now / QR_INTERVAL_MS);
}

function sign(sessionId, slot) {
  return createHmac("sha256", key)
    .update(`attendance-qr:v1:${sessionId}:${slot}`)
    .digest();
}

// Tham số now dành cho kiểm thử.
// API sẽ dùng giờ máy chủ mặc định.
function createQrToken(attendanceSessionId, now = Date.now()) {
  const sessionId = normalizeSessionId(attendanceSessionId);

  if (!sessionId) {
    throw new Error("ID phiên điểm danh không hợp lệ.");
  }

  const slot = getSlot(now);

  return {
    attendanceSessionId: sessionId,
    token: `v1.${slot}.${sign(sessionId, slot).toString("hex")}`,
    expiresAt: (slot + 1) * QR_INTERVAL_MS,
  };
}

function verifyQrToken(attendanceSessionId, token, now = Date.now()) {
  const invalid = { valid: false, code: "INVALID_TOKEN" };
  const sessionId = normalizeSessionId(attendanceSessionId);

  if (!sessionId || typeof token !== "string" || token.length > 100) {
    return invalid;
  }

  const match = /^v1\.(0|[1-9][0-9]{0,12})\.([a-f0-9]{64})$/.exec(token);

  if (!match) return invalid;

  const slot = Number(match[1]);
  const suppliedSignature = Buffer.from(match[2], "hex");
  const expectedSignature = sign(sessionId, slot);

  if (!timingSafeEqual(suppliedSignature, expectedSignature)) {
    return invalid;
  }

  const currentSlot = getSlot(now);

  if (slot < currentSlot) {
    return { valid: false, code: "EXPIRED_TOKEN" };
  }

  if (slot > currentSlot) return invalid;

  return {
    valid: true,
    expiresAt: (slot + 1) * QR_INTERVAL_MS,
  };
}

module.exports = {
  QR_INTERVAL_MS,
  createQrToken,
  verifyQrToken,
};