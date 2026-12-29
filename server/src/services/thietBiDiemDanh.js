const { createHash, createHmac, randomBytes, timingSafeEqual } = require("node:crypto");

const DEVICE_COOKIE_NAME = "qr_device.id";
const DEVICE_COOKIE_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
const secret = process.env.SESSION_SECRET;

function bamGiaTriThietBi(value) {
  if (typeof value !== "string" || !value) return null;
  return createHash("sha256").update(value).digest("hex");
}

function kyMaThietBi(rawId) {
  const sig = createHmac("sha256", secret)
    .update(`device-cookie:v1:${rawId}`)
    .digest("hex");
  return `${rawId}.${sig}`;
}

function xacThucCookieThietBi(cookieValue) {
  if (typeof cookieValue !== "string") return null;
  const match = /^([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(cookieValue);
  if (!match) return null;

  const expected = kyMaThietBi(match[1]);
  const suppliedBuf = Buffer.from(cookieValue, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (suppliedBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(suppliedBuf, expectedBuf)) return null;
  return cookieValue;
}

function docCookie(req, name) {
  const header = req.headers?.cookie;
  if (typeof header !== "string" || !header) return null;

  const parts = header.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const rawValue = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * Đọc cookie định danh thiết bị bền vững; nếu chưa có hoặc không hợp lệ thì cấp mới.
 * Cookie này được giữ lại sau khi đăng xuất để phát hiện đổi tài khoản trên cùng trình duyệt.
 */
function docHoacCapCookieThietBi(req, res) {
  const existing = xacThucCookieThietBi(docCookie(req, DEVICE_COOKIE_NAME));
  if (existing) return existing;

  const fresh = kyMaThietBi(randomBytes(16).toString("hex"));
  res.cookie(DEVICE_COOKIE_NAME, fresh, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: DEVICE_COOKIE_MAX_AGE_MS,
    path: "/",
  });
  return fresh;
}

function layThongTinThietBi(req, res) {
  const deviceCookie = docHoacCapCookieThietBi(req, res);

  return {
    deviceCookieHash: bamGiaTriThietBi(deviceCookie),
  };
}

module.exports = {
  DEVICE_COOKIE_NAME,
  docHoacCapCookieThietBi,
  layThongTinThietBi,
};
