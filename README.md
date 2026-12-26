# Hệ thống Điểm danh Sinh viên bằng Mã QR Động

Đồ án Chuyên ngành — Đại học Trà Vinh (TVU).

Ứng dụng web điểm danh sinh viên bằng **mã QR động** tự động làm mới mỗi **5 giây** (chống chụp ảnh gửi điểm danh hộ) dựa trên thư viện `qrcode` và **Socket.IO**, hỗ trợ quản lý lớp học phần, nhập/xuất Excel, lịch sử điểm danh và khóa phiên realtime.

---

## 1. Thông tin tác giả & liên hệ

- **Sinh viên thực hiện:** Bùi Thanh Huy
- **MSSV:** `110123104`
- **Lớp:** `DA23TTC`
- **Email:** `thanhhuydaniel@gmail.com`
- **Số điện thoại:** `[Điền số điện thoại của bạn]`
- **Giảng viên hướng dẫn:** `[Điền tên GVHD]`

---

## 2. Công nghệ sử dụng

- **Backend (`server/`):** Node.js (CommonJS), Express 5, MongoDB + Mongoose 9, Socket.IO 4, `qrcode`, `exceljs`, `bcryptjs`, `express-session`, `connect-mongo`, `csrf-sync`, `express-rate-limit`.
- **Frontend (`client/`):** React 19, Vite 6, Tailwind CSS 4, `socket.io-client`, `html5-qrcode`, `lucide-react`.
- **Giao diện tĩnh tích hợp (`server/public/`):** HTML5/CSS/JS thuần dùng kèm `html5-qrcode` và Socket.IO client.
- **Cơ chế QR động:** Token đổi định kỳ mỗi **5 giây** (`QR_INTERVAL_MS = 5000`), khóa phiên ngay khi giảng viên kết thúc hoặc hết giờ.

---

## 3. Cấu trúc thư mục

```text
diem-danh-qr/
├── client/                  # Frontend ReactJS (Vite)
├── server/                  # Backend Node.js + Express 5 + Socket.IO + MongoDB
│   ├── public/              # Giao diện HTML/CSS/JS tích hợp sẵn
│   ├── src/
│   │   ├── config/          # Kết nối cơ sở dữ liệu
│   │   ├── controllers/     # Tiếp nhận request & trả JSON
│   │   ├── middleware/      # Xác thực & phân quyền
│   │   ├── models/          # Mongoose schema
│   │   ├── routes/          # Định tuyến API
│   │   ├── scripts/         # Seed dữ liệu & kiểm thử tự động
│   │   ├── services/        # Nghiệp vụ (QR 5s, khóa phiên, Excel...)
│   │   └── socket/          # Quản lý phòng Socket.IO realtime
│   └── .env.example         # Mẫu cấu hình biến môi trường
├── docs/                    # Tài liệu mô tả chức năng từng module
├── poster/                  # Poster đồ án (PDF, PNG, ghi chú thiết kế)
├── progress-report/         # Báo cáo tiến độ hàng tuần (cập nhật sau)
├── setup/
│   └── sample-data/         # File Excel danh sách sinh viên mẫu
├── thesis/
│   ├── doc/                 # Đề cương chi tiết & Báo cáo đồ án (.doc/.docx)
│   ├── pdf/                 # Báo cáo đồ án bản PDF (cập nhật sau)
│   ├── abs/                 # Slide thuyết trình (.pptx) & video demo (cập nhật sau)
│   └── refs/                # Tài liệu tham khảo (nếu có)
└── README.md
```

---

## 4. Yêu cầu môi trường

- **Node.js** >= 20 (khuyến nghị vì dùng cờ `--env-file=.env`)
- **MongoDB** đang chạy tại local (mặc định `mongodb://127.0.0.1:27017/qr_attendance`) hoặc MongoDB Atlas
- **Trình duyệt hiện đại** (Chrome/Edge/Safari); quét QR bằng camera trên điện thoại cần chạy qua **HTTPS** hoặc `localhost`

---

## 5. Hướng dẫn cài đặt và chạy hệ thống

### Bước 1: Tải mã nguồn
```bash
git clone <url-repository-cua-ban>
cd diem-danh-qr
```

### Bước 2: Cài đặt thư viện
```bash
# Cài backend
cd server
npm install

# Cài frontend React
cd ../client
npm install
```

### Bước 3: Cấu hình biến môi trường cho Backend
Tại thư mục `server/`, sao chép file `.env.example` thành `.env`:

- **Windows (PowerShell):**
  ```powershell
  Copy-Item .env.example .env
  ```
- **macOS / Linux:**
  ```bash
  cp .env.example .env
  ```

Sau đó mở `server/.env` và điền các giá trị:
```env
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017/qr_attendance
DEMO_LECTURER_PASSWORD=MatKhauDemoManh123
SESSION_SECRET=ChuoiBiMatNgauNhienDai
```
*(Lưu ý: `DEMO_LECTURER_PASSWORD` yêu cầu tối thiểu 12 ký tự và tối đa 72 byte nếu chạy script tạo dữ liệu mẫu. **Không commit file `.env` lên GitHub.**)*

### Bước 4: Khởi tạo tài khoản mẫu & Admin (tuỳ chọn)
Đứng tại thư mục `server/`:
```bash
# Tạo lớp DA23TTC, giảng viên demo (gv.demo@tvu.edu.vn) và sinh viên mẫu
npm run seed:users

# Tạo tài khoản quản trị ADMIN (nhập họ tên, email, mật khẩu >= 8 ký tự)
npm run admin:init
```

### Bước 5: Chạy hệ thống
Mở 2 cửa sổ terminal:

1. **Terminal 1 — Backend (cổng `3000`):**
   ```bash
   cd server
   npm run dev
   ```
   *(Hoặc `npm start` để chạy không watch.)*

2. **Terminal 2 — Frontend React (cổng `5173`, tự proxy `/api` & `/socket.io` về `localhost:3000`):**
   ```bash
   cd client
   npm run dev
   ```

Truy cập:
- Giao diện React: `http://localhost:5173`
- Backend API / giao diện tĩnh: `http://localhost:3000`

---

## 6. Kiểm thử

Đứng tại thư mục `server/`:

- **Unit test QR Token (không cần MongoDB / server):**
  ```bash
  node --env-file=.env src/scripts/testQrToken.js
  ```
- **Kiểm thử schema kết quả điểm danh (cần MongoDB):**
  ```bash
  node --env-file=.env src/scripts/testKetQuaDiemDanh.js
  ```
- **Integration test API (cần MongoDB và server đang chạy):**
  ```bash
  npm run test:attendance
  npm run test:admin
  npm run test:student
  npm run test:student-import
  npm run test:catalog
  npm run test:history
  ```

*(Trên Windows PowerShell, nếu script `npm.ps1` bị chặn thì thay `npm` bằng `npm.cmd`.)*

---

## 7. Tài liệu & dữ liệu đi kèm

- Báo cáo đồ án & đề cương: `thesis/doc/`
- Poster đồ án: `poster/`
- File Excel sinh viên mẫu để thử import: `setup/sample-data/`
- Tài liệu chi tiết từng chức năng: `docs/`
