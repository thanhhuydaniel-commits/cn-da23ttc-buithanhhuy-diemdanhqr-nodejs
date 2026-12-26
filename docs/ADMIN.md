# ADMIN – chặng tạo lớp và quản lý tài khoản

Các lệnh bên dưới được chạy từ thư mục gốc của dự án. Dùng nguyên backend CommonJS, Express, MongoDB, session và CSRF hiện có. Không thêm thư viện, không chạy seed cũ, không reset database. Giao diện chặng này dùng HTML/CSS/JavaScript trong `server/public`; chưa chuyển sang React.

## 1. Khởi động và tạo ADMIN riêng

MongoDB cần đang hoạt động. Mở PowerShell:

```powershell
Set-Location -LiteralPath '.\server'
npm.cmd run admin:init
```

Nhập họ tên, email riêng cho ADMIN, mật khẩu và xác nhận ngay trong terminal. Mật khẩu không hiện ký tự khi nhập. Không gửi mật khẩu vào chat. Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte (chữ có dấu có thể chiếm nhiều byte).

- Đây là script `src/scripts/taoAdmin.js`, không phải seed cũ.
- Nếu email đã là ADMIN, giữ nguyên tài khoản và mật khẩu.
- Nếu email thuộc giảng viên/sinh viên, từ chối; không chuyển vai trò.
- Không tạo tài khoản ADMIN công khai trên web.
- Không đổi tài khoản Nguyễn Khắc Quốc thành ADMIN.

Chạy backend ở terminal riêng:

```powershell
Set-Location -LiteralPath '.\server'
npm.cmd run dev
```

Giữ terminal chạy. Mở `http://localhost:3000/` và đăng nhập bằng email ADMIN vừa tạo. Trang chủ tự mở khu vực quản trị.

Không chạy đồng thời hai backend trên cùng cổng. Khi cần kiểm thử trong lúc chỉnh code, có thể dùng `npm.cmd start` để backend không tự khởi động lại giữa bài kiểm thử. Sau khi sửa backend, phải khởi động lại nếu dùng `start`.

## 2. Thao tác trên web

1. **Tạo lớp sinh viên:** nhập mã và tên. Mã được trim, đổi thành chữ hoa; cho chữ A–Z, số, gạch ngang/gạch dưới, tối đa 30 ký tự. Chặn trùng tại database.
2. **Tạo sinh viên:** chọn vai trò Sinh viên; nhập họ tên, email, MSSV, lớp sinh viên và mật khẩu ban đầu. MSSV là chuỗi chữ số để giữ số 0 đầu; email không bắt buộc thuộc Gmail. Bắt buộc lớp đang hoạt động, chặn email/MSSV trùng.
3. **Tạo giảng viên:** chọn vai trò Giảng viên; chỉ cần họ tên, email và mật khẩu ban đầu.
4. **Xem sinh viên trong lớp:** bấm tên lớp trong danh sách bên trái; bảng tài khoản tự lọc sinh viên của lớp đó. Bấm Bỏ lọc để xem lại tất cả.
5. **Tìm tài khoản:** tìm theo một phần họ tên, email hoặc MSSV; có bộ lọc vai trò/lớp và phân trang 20 tài khoản/trang.
6. **Chỉnh sửa:** bấm Chỉnh sửa ở đúng dòng tài khoản, sửa họ tên/email và Lưu thay đổi. Không có ô sửa mật khẩu, MSSV, lớp hoặc vai trò.

Lưu sửa tài khoản tăng `authVersion`, kể cả khi lưu lại cùng giá trị. Các phiên đăng nhập cũ của tài khoản đó mất hiệu lực ở lần kiểm tra tiếp theo. Với Socket.IO, việc kiểm tra diễn ra trước sự kiện, trước các đợt phát QR và định kỳ như cơ chế cũ. Người dùng đăng nhập lại bằng email hiện tại. ID, mật khẩu, MSSV, lớp sinh viên, GhiDanh và KetQuaDiemDanh được giữ nguyên.

Giảng viên tiếp tục tạo lớp học phần và nhập sinh viên bằng API đã có; chặng này chưa bổ sung màn hình giảng viên tạo lớp học phần/nhập lớp. Nhập lại cùng lớp nguồn sẽ bổ sung sinh viên mới, bỏ qua người đã ghi danh. Gán vào lớp sinh viên không tự ghi danh vào lớp học phần.

## 3. Mật khẩu ban đầu và đổi mật khẩu

- Chỉ tài khoản sinh viên/giảng viên **mới do ADMIN tạo** được lưu `usesInitialPassword: true`.
- Mật khẩu được băm bằng bcryptjs với cost 12. Không lưu bản rõ hay bản sao để xem lại.
- Tài khoản cũ không bị cập nhật hàng loạt. Trường chưa có được hiểu là không cần lời nhắc này.
- Sau mỗi lần đăng nhập, lời nhắc có hai nút Đổi mật khẩu và Để sau. Để sau đóng lời nhắc và cho dùng ứng dụng ngay.
- Lời nhắc được ghi nhận trên session ở server: tải lại/chuyển trang không nhắc lại; đăng nhập lại với mật khẩu ban đầu vẫn nhắc. Các request nhận lời nhắc từ nhiều tab được tuần tự hóa trong tiến trình Node hiện tại.
- Mục **Đổi mật khẩu** trên thanh tài khoản mở form mật khẩu hiện tại, mật khẩu mới và xác nhận.
- Đổi thành công đặt `usesInitialPassword: false`, tăng `authVersion`, đăng xuất và yêu cầu đăng nhập lại. Các lần sau không nhắc.
- Không có bắt buộc đổi lần đầu, khóa đổi tài khoản hay ADMIN đặt lại mật khẩu.

ADMIN và giảng viên có thời hạn đăng nhập tuyệt đối 60 phút, sinh viên 15 phút. Không thay đổi cơ chế gia hạn.

## 4. Phân quyền và API mới

Mọi API quản trị đều yêu cầu session hợp lệ và role ADMIN; thao tác ghi còn yêu cầu CSRF. Giới hạn 60 thao tác ghi/phút/ADMIN. ADMIN không được gọi API giảng viên hoặc API sinh viên chỉ vì có vai trò quản trị.

| Phương thức | Đường dẫn | Chức năng |
|---|---|---|
| GET | `/api/admin/student-classes` | Các lớp sinh viên đang hoạt động |
| POST | `/api/admin/student-classes` | Tạo lớp, body `code`, `name` |
| GET | `/api/admin/users` | Tìm/lọc tài khoản sinh viên, giảng viên |
| POST | `/api/admin/users` | Tạo sinh viên/giảng viên |
| PATCH | `/api/admin/users/:userId` | Chỉ sửa `fullName`, `email` |
| POST | `/api/auth/password-reminder/claim` | Nhận quyền hiện lời nhắc một lần trong phiên hiện tại |

Danh sách tài khoản hỗ trợ query `q`, `role`, `studentClassId`, `page`, `pageSize` (tối đa 100). Có thể xem sinh viên một lớp qua bộ lọc này. Tìm kiếm escape ký tự đặc biệt, không nhận biểu thức MongoDB từ client. API tạo/sửa từ chối trường ngoài phạm vi; API tài khoản dùng danh sách trường trả về rõ ràng, không có passwordHash, authVersion hoặc session.

## 5. Email 6 sinh viên thử nghiệm đã kiểm tra

Chỉ đọc email/thông tin nhận dạng; chưa sửa tài khoản thật.

| MSSV | Họ tên | Email hiện tại |
|---|---|---|
| 110123104 | Bùi Thanh Huy | 110123104@st.tvu.edu.vn |
| 110123105 | Lê Tuấn Huy | 110123105@st.tvu.edu.vn |
| 110123117 | Nguyễn Đăng Khôi | 110123117@st.tvu.edu.vn |
| 110123119 | Hà Thanh Trường Lam | 110123119@st.tvu.edu.vn |
| 110123126 | Nguyễn Phước Lộc | 110123126@st.tvu.edu.vn |
| 110123252 | Phạm Minh Nhựt | 110123252@st.tvu.edu.vn |

Ngoài ra còn hai tài khoản Sinh viên Demo 01/02 với MSSV 1001/1002. Tổng trước kiểm thử: 8 sinh viên. Các tài khoản thử tự động của lượt triển khai được dọn riêng, không phải tài khoản thật này.

## 6. Chạy kiểm thử tự động

Backend phải đang chạy. Mở terminal khác:

```powershell
Set-Location -LiteralPath '.\server'
npm.cmd run test:admin
npm.cmd run test:attendance
```

`test:admin` tạo dữ liệu thử riêng, kiểm tra 16 nhóm tình huống và dọn đúng dữ liệu do nó tạo. Nó so sánh dữ liệu có trước bài kiểm thử để phát hiện thay đổi ngoài fixture. `test:attendance` là script 10 tình huống có sẵn. Không chạy đồng thời với việc người dùng đang sửa dữ liệu thật, vì bài so sánh sẽ phát hiện các thay đổi đó.

Kết quả đã chạy trên backend/MongoDB thực tế: **ADMIN 16 nhóm PASS**, **điểm danh 10 PASS**. Đã kiểm tra nội dung file Excel bằng ExcelJS, không phải mở Excel desktop. Không coi đây là bài kiểm tra lại camera điện thoại hay tất cả tình huống Socket.IO hai tab.

Trên trình duyệt đã kiểm tra: đăng nhập ADMIN, tạo lớp, tìm và mở form chỉnh sửa điền sẵn, lưu họ tên/email tài khoản thử, đăng nhập bằng email mới, lời nhắc mật khẩu, Để sau, tải lại không nhắc, đăng nhập lại có nhắc và mở form đổi mật khẩu. Không thay mật khẩu hoặc thông tin của các tài khoản thật.

## 7. Checklist kiểm tra thủ công đầy đủ

1. Khởi tạo ADMIN riêng, chạy backend và đăng nhập tại `/`. Kiểm tra khu vực quản trị được hiển thị.
2. Tạo DA23TTA và DA23TTB nếu chưa có; thử tạo trùng hoặc mã có khoảng trắng ở giữa/ký tự lạ để thấy lỗi.
3. Tạo một sinh viên với MSSV bắt đầu bằng 0 và chọn lớp; tạo một giảng viên không có MSSV/lớp. Thử email/MSSV trùng và bỏ trống lớp sinh viên.
4. Tìm theo họ tên, email, MSSV; lọc vai trò/lớp; bấm một lớp để xem sinh viên. Thử phân trang khi có hơn 20 tài khoản.
5. Tìm đúng một trong sáu MSSV ở bảng trên, mở Chỉnh sửa, xác nhận dữ liệu điền sẵn. Khi muốn cập nhật thật, nhập email thật và Lưu. Xem lại tài khoản/kết quả cũ để xác nhận vẫn đúng người. Đăng nhập lại bằng email mới; email cũ không còn đăng nhập được.
6. Dùng cửa sổ ẩn danh hoặc trình duyệt khác đăng nhập tài khoản sinh viên vừa tạo: lời nhắc phải xuất hiện. Bấm Để sau, tải lại/chuyển trang, không nhắc lại và nút quét vẫn dùng được. Đăng xuất/đăng nhập lại phải nhắc lần nữa.
7. Bấm Đổi mật khẩu, thử xác nhận không khớp để thấy lỗi; đổi đúng, đăng nhập lại bằng mật khẩu mới. Không còn lời nhắc. Mật khẩu ban đầu không còn dùng được.
8. Đăng nhập tài khoản cũ: không tự hiện lời nhắc mật khẩu ban đầu. Đăng nhập giảng viên/sinh viên rồi truy cập `/admin`: phải bị từ chối. Bài tự động kiểm tra cả các API ghi, không chỉ trang.
9. Đăng nhập giảng viên tại trang chủ, mở lớp học phần rồi mở một buổi và chiếu QR. Sinh viên mở link tunnel HTTPS trên điện thoại, đăng nhập và chọn **Quét QR**. Kiểm tra danh sách trực tiếp, quét lặp, điểm danh thủ công và trạng thái Vắng sau khi đóng buổi.
10. Xuất Excel: tên môn và tên lớp học phần đúng, có lớp sinh viên, MSSV giữ số 0, giờ Việt Nam, hình thức/lý do, không freeze panes/cột người ghi nhận.

## 8. Những file chính đã thay đổi

- `server/src/models/NguoiDung.js`: thêm ADMIN và trạng thái mật khẩu ban đầu.
- `server/src/controllers/authController.js`, `server/src/routes/authRoutes.js`: thời hạn ADMIN, nhận lời nhắc, tắt cờ sau đổi mật khẩu, kiểm tra authVersion khi đổi mật khẩu.
- `server/src/controllers/adminController.js`, `server/src/routes/adminRoutes.js`: tạo/xem lớp, tạo/tìm/sửa tài khoản và phân quyền.
- `server/src/app.js`: route trang đăng nhập, quản trị, đổi mật khẩu và tài nguyên giao diện.
- `server/src/scripts/taoAdmin.js`: khởi tạo ADMIN riêng an toàn khi chạy lại.
- `server/src/scripts/testAdminApi.js`, `server/package.json`: kiểm thử và lệnh chạy; không thay dependency/lockfile.
- `server/public/admin.html`, `dang-nhap.html`, `doi-mat-khau.html`, `assets/*`: giao diện quản trị và tài khoản dùng chung.
- `server/public/giang-vien.html` và `sinh-vien.html`: màn hình của giảng viên và sinh viên, dùng chung thanh tài khoản trong `assets/auth-ui.js`.
- `server/src/services/danhSachDiemDanhService.js`, `xuatDiemDanhExcelService.js`: phân biệt tên môn và tên lớp học phần trong Excel, giữ mẫu gọn.

Lưu ý còn tồn tại: danh sách phiên cũ vẫn phụ thuộc GhiDanh và thông tin tài khoản hiện tại. Chặng này không xóa/sửa hàng loạt kết quả lịch sử. Khóa/mở tài khoản, đặt lại mật khẩu, chuyển lớp, đổi MSSV/vai trò, xóa và nhập Excel vẫn để chặng sau. Các trang điểm danh kiểm thử vẫn chỉ được phục vụ khi `NODE_ENV` khác `production`; đây chưa phải bộ giao diện sản phẩm/hosting hoàn chỉnh.
