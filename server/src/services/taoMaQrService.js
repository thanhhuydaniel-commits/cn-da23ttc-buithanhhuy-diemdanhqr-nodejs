const QRCode = require("qrcode");
const {
  createQrToken,
  QR_INTERVAL_MS,
} = require("./qrTokenService");

async function taoQrDiemDanh(attendanceSessionId) {
  // Nếu tạo ảnh vượt qua mốc hết hạn, tạo lại bằng token mới.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const qr = createQrToken(attendanceSessionId);

    const payload = JSON.stringify({
      type: "attendance",
      version: 1,
      attendanceSessionId: qr.attendanceSessionId,
      token: qr.token,
    });

    const imageDataUrl = await QRCode.toDataURL(payload, {
      errorCorrectionLevel: "M",
      width: 600,
      margin: 4,
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
    });

    const serverTime = Date.now();

    if (serverTime < qr.expiresAt) {
      return {
        ...qr,
        serverTime,
        refreshIntervalMs: QR_INTERVAL_MS,
        imageDataUrl,
      };
    }
  }

  const error = new Error("Tạo QR bị chậm. Vui lòng thử lại.");
  error.code = "QR_GENERATION_DELAY";
  throw error;
}

module.exports = { taoQrDiemDanh };