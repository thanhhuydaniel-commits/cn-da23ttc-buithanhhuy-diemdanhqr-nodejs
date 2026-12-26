# Giao diện sinh viên

Mở `http://localhost:3000/` và đăng nhập bằng tài khoản sinh viên.
Trên điện thoại, mở link HTTPS tunnel của dự án.
Trang này dùng HTML/CSS/JavaScript và API thật; chưa chuyển React.

## Cách kiểm thử

1. Giảng viên đăng nhập từ trang chủ, thêm sinh viên vào lớp học phần, mở buổi điểm danh và chiếu QR.
2. Sinh viên đăng nhập bằng email hoặc chỉ nhập MSSV. Nếu nhập MSSV, trang tự thêm `@st.tvu.edu.vn`.
3. Trang chủ hiển thị môn, mã môn, nhóm, giảng viên, học kỳ, ghi chú lịch học và buổi đang mở. Có tìm kiếm không dấu và lọc học kỳ.
4. Bấm **Quét điểm danh** tại buổi đang mở để giữ ngữ cảnh môn/nhóm; hoặc chọn **Quét QR** ở thanh dưới để quét một buổi bất kỳ của mình.
5. Bấm **Bật camera**, cho phép camera, hướng vào QR mới đang chiếu. Khi máy chủ xác nhận, camera dừng và hiện thông tin kết quả. Rời trang hoặc chuyển ứng dụng sẽ dừng camera.
6. Vào **Lịch sử**, thử lọc học kỳ, lớp và kết quả. QR và giảng viên ghi nhận thủ công có nhãn riêng. Quét lại giữ nguyên kết quả và thời gian đầu tiên.

## API và phạm vi

- `GET /api/student/overview` qua `requireAuth` và `requireRole("STUDENT")`.
- Luôn lấy sinh viên từ phiên đăng nhập; không dùng `studentId` truyền từ trình duyệt.
- Chỉ trả thông tin cá nhân, lớp học phần đang hoạt động đã có GhiDanh và kết quả của chính sinh viên. Không trả danh sách sinh viên khác, mật khẩu, ghi chú nội bộ hay người đánh dấu.
- Tái sử dụng API quét QR hiện có. Không thay đổi token, thời hạn QR, quyền điểm danh, khóa tài khoản hay cơ chế chống ghi trùng.
- Đang mở và chưa có bản ghi: **Chưa điểm danh**. Đã đóng và chưa có bản ghi: **Vắng**. Có bản ghi: **Có mặt**.
- Tự cập nhật tổng quan mỗi 15 giây khi trang đang hiển thị và sau khi quét. Không dùng phòng Socket.IO dành cho giảng viên.

Cập nhật chặng lịch sử: buổi mở mới lưu danh sách riêng; thêm sinh viên mặc định từ buổi sau, GV có thể chủ động bổ sung vào buổi đang mở. SV chỉ xem/tính kết quả ở các buổi mình thuộc danh sách. Buổi cũ được đọc tương thích, không tự tái dựng lịch sử đã thiếu dữ liệu. Xem [quy tắc và giới hạn](lich-su-diem-danh.md). Lớp ngừng hoạt động hiện vẫn chưa xuất hiện ở cổng SV; chuyển nhóm/rút học phần và phân trang là các chặng tiếp theo.

## Xác minh

Trong thư mục `server`, khi backend và MongoDB đang hoạt động:

```powershell
npm.cmd run test:student
npm.cmd run test:attendance
```

Bộ kiểm thử sinh viên dùng tài khoản/lớp/buổi tự tạo, dọn trong `finally` và đối chiếu nội dung 6 collection nghiệp vụ trước/sau. Kiểm tra quyền, dữ liệu cá nhân, lớp ngừng hoạt động, chưa có lớp, trạng thái buổi, QR/thủ công và ghi trùng.

Đã kiểm tra trên trình duyệt: đăng nhập bằng MSSV, xem lớp, tìm không dấu, lọc lịch sử, gửi dữ liệu QR thật thành công, quét lặp giữ thời gian cũ, QR hết hạn và QR ngoài hệ thống. Không có lỗi JavaScript được ghi nhận. Chưa thử camera vật lý của điện thoại trên trang mới; cần làm bước 4–6 trên điện thoại.

Ảnh xem trước dùng dữ liệu giả, không phải sinh viên thật; tài khoản và dữ liệu tạo để kiểm thử đã được dọn:

- `student-demo-home.jpg`
- `student-demo-history.jpg`
- `student-demo-scan.jpg`
