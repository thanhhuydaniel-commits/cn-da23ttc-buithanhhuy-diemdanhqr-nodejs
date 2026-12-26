# Quản trị tài khoản và danh mục môn học

Cập nhật chức năng quản trị ngày 05/11/2026. Đăng nhập tại trang chủ `/` bằng tài khoản ADMIN để vào khu vực quản trị.

## Cách sử dụng

Sau khi cập nhật code, khởi động lại backend và tải lại trình duyệt bằng Ctrl+F5. Không cần chạy seed hoặc tạo lại tài khoản.

Admin có bốn mục: **Tài khoản**, **Lớp sinh viên**, **Nhập Excel**, **Môn học**. Các form tạo mới mở bằng nút ở đầu từng mục. Tìm kiếm tài khoản vẫn dùng nút Tìm kiếm; tìm môn và tìm lớp cập nhật ngay khi nhập.

### Xóa sinh viên demo

1. Vào Tài khoản, tìm đúng sinh viên.
2. Trong ô Thao tác của dòng đó, chọn **Xóa sinh viên**.
3. Kiểm tra họ tên/email, nhập chính xác **XÓA**, rồi xác nhận.

Đây là xóa mềm: tài khoản bị ẩn khỏi danh sách mặc định và không đăng nhập được. Ghi danh, danh sách buổi và kết quả điểm danh giữ nguyên. Các phiên đăng nhập cũ mất hiệu lực khi máy chủ kiểm tra tiếp theo. Không có chức năng xóa vĩnh viễn hoặc xóa hàng loạt trong đợt này; giảng viên vẫn dùng khóa/mở khóa.

Để khôi phục: chọn trạng thái **Đã xóa**, bấm **Tìm kiếm**, chọn **Khôi phục**. Tài khoản khôi phục vẫn khóa; bỏ lọc rồi chọn **Mở khóa** nếu muốn cho đăng nhập lại. Email và MSSV của sinh viên đã xóa vẫn được giữ, nên không tạo một tài khoản mới trùng chúng.

### Quản lý môn học

1. Vào **Môn học** → **+ Thêm môn**.
2. Nhập mã môn, tên môn, số tín chỉ nếu có; tìm và chọn một hoặc nhiều ngành sử dụng.
3. Bấm **Lưu môn học**.
4. Giảng viên mở lại form **Tạo học phần**, chọn ngành và tìm môn vừa thêm.

Mã môn có 6 chữ số hoặc dạng `191.00`. Mã được giữ cố định sau khi tạo; hệ thống chặn mã trùng kể cả môn ngừng sử dụng. Khi chưa có ngành, dùng **+ Thêm ngành**: nhập mã không dấu (ví dụ `quan-tri-kinh-doanh`) và tên ngành. Thêm ngành không tự gắn mọi môn của ngành khác vào ngành mới.

Trong ô Thao tác của từng môn có **Sửa môn** và **Ngừng sử dụng/Sử dụng lại**. Ngừng sử dụng ẩn môn khỏi danh sách tạo học phần mới. Học phần đã tạo, tên môn đã lưu và lịch sử điểm danh không bị sửa theo danh mục mới. Nếu giảng viên đang mở form đúng lúc Admin cập nhật môn, máy chủ yêu cầu mở lại form khi tên hoặc trạng thái môn đã thay đổi.

Luồng “Môn chưa có trong danh mục” của giảng viên vẫn tồn tại để tạo học phần riêng; không tự thêm vào danh mục chung. Admin quản lý danh mục dùng chung. Đổi mã môn cần tạo môn mới rồi ngừng sử dụng mã cũ nếu phù hợp.

## Lưu trữ và API

- `NguoiDung`/collection `users`: thêm `isDeleted`, `deletedAt`; xóa/khôi phục tăng `authVersion` và khóa tài khoản. Không xóa dữ liệu ở collection ghi danh, buổi và kết quả.
- `MonHoc`/collection `subjects`: mã, tên, mã ngành sử dụng, tín chỉ, trạng thái, tiến trình nếu có, phiên bản sửa. `majorIds` chứa mã ngành ổn định dạng chuỗi, được kiểm tra tồn tại trước khi lưu.
- `Nganh`/collection `majors`: mã ngành, tên ngành, cờ dữ liệu minh họa.
- Danh mục nền hiện có (75 môn CNTT + 9 môn minh họa) vẫn đọc từ JSON. Môn/ngành mới và các chỉnh sửa môn nền lưu trong MongoDB; dữ liệu MongoDB ghi đè môn nền cùng mã khi trả danh mục. Đây là cơ chế kết hợp, chưa di chuyển toàn bộ JSON vào database. GET không tự seed dữ liệu.
- Môn mới chưa được gán năm/học kỳ trong tiến trình; tìm trực tiếp được ngay. Bộ lọc tiến trình có thể loại môn mới khi bật bộ lọc.
- `GET /api/catalog`: ADMIN/LECTURER, chỉ môn đang sử dụng.
- `GET /api/admin/subjects`: ADMIN, gồm môn ngừng sử dụng.
- `POST /api/admin/subjects`, `PATCH /api/admin/subjects/:subjectCode`, `POST /api/admin/majors`: ADMIN; có CSRF và giới hạn thao tác.
- `DELETE /api/admin/users/:userId`: ADMIN, chỉ STUDENT; body `{ "confirmationText": "XÓA" }`.
- `POST /api/admin/users/:userId/restore`: ADMIN, body `{}`.
- Sửa môn dùng `expectedRevision` để chặn ghi đè bản vừa được Admin khác cập nhật. Khóa danh mục/tạo học phần trong ứng dụng hiện tại phục vụ một tiến trình backend; triển khai nhiều tiến trình cần cơ chế đồng bộ tương ứng.

## Kiểm tra đã thực hiện

- Bộ mới `testQuanTriDanhMucApi.js`: quyền/CSRF; thêm ngành/môn; kiểm tra dữ liệu và trùng mã; xóa/khôi phục sinh viên, thu hồi phiên và giữ lịch sử; sửa/ngừng/sử dụng lại môn; xung đột phiên bản; giữ học phần cũ và JSON nền. Dọn fixture và đối chiếu hash đủ 8 collection trước/sau.
- Bốn bộ cũ: Admin/API/Excel, điểm danh, lịch sử điểm danh, trang sinh viên đều đạt trên database kiểm thử riêng. Kiểm tra lại Admin/điểm danh/bộ mới sau khi bổ sung chặn trực tiếp cờ `isDeleted` ở xác thực.
- Trình duyệt: xóa và khôi phục sinh viên giả; tạo lớp; thêm ngành; thêm và sửa môn; giảng viên tìm/chọn đúng môn mới; mở mục Excel; màn hình máy tính và điện thoại 390 px; không có lỗi console khi kiểm tra.
- Không sửa hoặc xóa tài khoản thật; không đọc nội dung `.env`. Dữ liệu kiểm tra đặt ở MongoDB riêng cổng 27018 và backend riêng cổng 3001, sau đó dọn môi trường thử.

Ảnh minh họa sử dụng tài khoản và dữ liệu giả: `admin-moi-tai-khoan.jpg`, `admin-moi-mon-hoc.jpg`, `admin-mon-dong-bo-giang-vien.jpg` trong cùng thư mục tài liệu này.
