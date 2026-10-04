const session = require("express-session");
const { MongoStore } = require("connect-mongo");

const secret = process.env.SESSION_SECRET;

if (!secret || secret.length < 64) {
  throw new Error("SESSION_SECRET chưa được tạo đúng trong .env");
}

if (!process.env.MONGODB_URI) {
  throw new Error("Thiếu cấu hình MONGODB_URI");
}

const sessionStore = MongoStore.create({
  mongoUrl: process.env.MONGODB_URI,
  collectionName: "authSessions",
  ttl: 15 * 60,
  mongoOptions: {
    serverSelectionTimeoutMS: 5000,
  },
});

sessionStore.on("error", () => {
  console.error("Lỗi lưu session trong MongoDB");
});

const sessionMiddleware = session({
  name: "qr_attendance.sid",
  secret,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  rolling: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 15 * 60 * 1000,
  },
});

module.exports = sessionMiddleware;