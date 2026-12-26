# Giao diện giảng viên

Mở **http://localhost:3000/** và đăng nhập bằng tài khoản giảng viên. Nếu đang dùng tài khoản khác, chọn **Đăng xuất** trên thanh tài khoản để đổi vai trò.

Trang dùng HTML/CSS/JavaScript và API thật của dự án, chưa dùng React. Các thao tác tạo lớp học phần, thêm sinh viên, mở/đóng buổi và điểm danh đều lưu vào MongoDB. Đây không phải dữ liệu giả chỉ nằm trên giao diện.

## Luồng dùng thử

1. Bấm **Tạo lớp học phần**, tìm và chọn môn trực tiếp; kiểm tra học kỳ mở lớp, nhóm, chọn lớp sinh viên rồi bấm tạo. Bộ lọc theo năm đào tạo/học kỳ và lịch học đều tùy chọn.
2. Có thể chọn nhiều lớp nguồn ngay khi tạo, hoặc chọn **Thêm sinh viên sau**. Trong học phần, mục **Sinh viên → Thêm sinh viên từ lớp** vẫn dùng để bổ sung cả lớp. Dùng **Thêm từng sinh viên** để tìm và chọn riêng người học ghép/học lại. Chỉ dùng tài khoản đang hoạt động đã được ADMIN cấp; không tạo thêm tài khoản sinh viên.
3. Chuyển sang **Phiên điểm danh**, bấm **Điểm danh hôm nay**, kiểm tra tên môn/nhóm, nhập tên buổi rồi mở. Ngày giờ được ghi nhận tại thời điểm mở; chưa có chức năng lên lịch mở tự động.
4. QR động xuất hiện và đổi theo chu kỳ máy chủ hiện tại là 5 giây. Có thể trình chiếu QR lớn. **Ẩn QR** chỉ ẩn trên tab này, buổi vẫn mở. Khi mở lại QR, trang đợi mã mới hợp lệ.
5. Sinh viên đăng nhập trên trang quét hiện có của dự án để điểm danh. Danh sách, số người có mặt và chưa điểm danh cập nhật trực tiếp. Mục **Thử QR bằng dữ liệu trên máy tính** hỗ trợ sao chép dữ liệu sang trang quét khi không dùng camera; cần thao tác trong thời hạn của mã.
6. Nếu sinh viên không quét được, bấm **Bổ sung có mặt** và nhập lý do. Bản ghi giữ hình thức thủ công, thời điểm và lý do; không ghi đè kết quả của người đã có mặt.
7. Bấm **Kết thúc điểm danh** rồi xác nhận. QR dừng, sinh viên chưa điểm danh hiển thị **Vắng**. Vẫn có thể bổ sung thủ công kèm lý do.
8. Bấm **Xuất Excel**. File có môn học, lớp học phần, lớp sinh viên, MSSV dạng chữ, trạng thái, thời điểm, hình thức và lý do. Có thể xem lại buổi cũ từ danh sách phiên.

Lớp sinh viên (DA23TTC) là lớp nguồn tài khoản; lớp học phần là nhóm học một môn do giảng viên quản lý. Mỗi giảng viên chỉ xem và thao tác trên lớp học phần của mình. Mỗi lớp học phần chỉ có một buổi đang mở.

## Nhập danh sách sinh viên từ Excel

1. Mở học phần, chọn **Sinh viên → Nhập từ Excel** và chọn file `.xlsx` tải từ TTSV. Mẫu **MSSV, Họ tên, Mã lớp** cũng dùng được. Mỗi file có một sheet, tối đa 500 dòng sinh viên và 2 MB.
2. Bấm **Xem trước**. Hệ thống đối chiếu MSSV với tài khoản đang hoạt động và báo các dòng đã ghi danh, chưa có tài khoản hoặc có lỗi. Họ tên và mã lớp trong file dùng để đối chiếu khi xem trước.
3. Bấm **Xác nhận ghi danh**. Sinh viên mới tham gia điểm danh từ buổi sau. Nếu cần bổ sung vào buổi đang mở, chọn tùy chọn có tên buổi trước khi xác nhận. Admin có thể dùng cùng file để cấp các tài khoản còn thiếu.

## Thêm từng sinh viên học ghép

1. Trong học phần → **Sinh viên → + Thêm từng sinh viên**.
2. Nhập ít nhất 2 ký tự MSSV hoặc họ tên, bấm **Tìm sinh viên** hoặc Enter. Tên tiếng Việt tìm có dấu/không dấu đều được. Mỗi lượt hiện tối đa 20 kết quả; nếu còn nhiều hãy nhập cụ thể hơn.
3. Kiểm tra MSSV, họ tên và lớp sinh viên gốc, đánh dấu người cần thêm. Có thể giữ lựa chọn qua nhiều lượt tìm, bỏ chọn từng người, tối đa 50 người/lượt xác nhận.
4. Mặc định người mới tham gia từ buổi sau. Nếu có buổi đang mở, checkbox **Thêm cả vào buổi đang mở: [tên buổi]** cho phép bổ sung đúng buổi đó.
5. Người đã ghi danh được ghi rõ và không chọn lại ở chế độ mặc định. Nếu họ chưa có trong buổi đang mở, bật checkbox trên để chọn bổ sung; không tạo ghi danh trùng. Người đã có trong buổi đang mở luôn bị vô hiệu hóa trong kết quả chọn.
6. Bấm **Thêm sinh viên đã chọn**. Danh sách học phần, nhãn lớp và bộ lọc cập nhật ngay. Không thay lớp sinh viên gốc, tài khoản hoặc mật khẩu của sinh viên.

API mới, chỉ cho giảng viên sở hữu học phần đang hoạt động:

- `GET /api/course-sections/:courseSectionId/students/search?q=...`: chỉ tìm sinh viên đang hoạt động; trả id, họ tên, MSSV, mã lớp và trạng thái đã ghi danh. Không trả email, mật khẩu hoặc thông tin phiên.
- `POST /api/course-sections/:courseSectionId/students`: body `{studentIds:[...], includeInOpenSession?:boolean, openSessionId?:string}`; cần đăng nhập và CSRF như các API ghi khác. Yêu cầu chọn buổi hiện tại phải gửi đúng ID buổi đang hiển thị.
- Kiểm tra toàn bộ danh sách chọn trước khi ghi danh: ID sai/không tồn tại, tài khoản khóa hoặc không phải sinh viên đều trả 400, không thêm phần hợp lệ trong cùng lượt đó. Buổi đã đóng, sai học phần hoặc thay đổi trả 409 trước khi ghi danh. ID học phần sai/quyền sai bị chặn như API thêm từ lớp.
- Thêm lẻ và thêm từ lớp dùng chung hàm ghi danh, khóa học phần/buổi và quy tắc lịch sử; buổi đã đóng không bị thêm người vào.

Đã kiểm tra API (nhóm 10–12 trong `test:history`) và trình duyệt thật với dữ liệu giả: tìm không dấu/MSSV, chọn nhiều người qua các lượt tìm, mặc định từ buổi sau, bổ sung lại người đã có và thêm người mới vào đúng buổi mở. Đối chiếu DB: học phần tăng 1 → 2 → 3, buổi đang mở chỉ tăng 1 → 3 khi chủ động chọn bổ sung, buổi đã đóng giữ 1. Các bộ `test:attendance` và `test:student` cũng qua. Dữ liệu thử dùng database riêng và được dọn sau kiểm tra.

![Form thêm từng sinh viên, dùng dữ liệu giả](lecturer-individual-students.jpg)

## Form tạo học phần gọn trong một màn hình

- Gõ tên môn không dấu hoặc mã môn ngay trong ô **Môn học**, rồi chọn gợi ý. Không cần chọn năm/học kỳ trước. Có thể dùng phím lên/xuống và Enter để chọn; Escape đóng gợi ý. Gõ lại từ khóa sẽ xóa lựa chọn cũ để tránh gửi nhầm môn.
- **Lọc môn theo tiến trình** mặc định đóng và tùy chọn. Mở khi muốn lọc theo năm đào tạo/học kỳ; mặc định tìm trong cả 75 môn. Có học kỳ 1, 2 và 3. Nếu đổi bộ lọc khiến môn đang chọn không còn phù hợp, môn đó được bỏ chọn.
- Danh mục có 75 mã môn duy nhất, tổng hợp tiến trình và danh sách môn đã học người dùng cung cấp cho khóa 2023–2027: thêm 35 mã mới, bỏ 3 mã quân sự có trong danh mục cũ, giữ đủ 14 kỹ năng mềm và các môn cũ còn lại. Không tự suy đoán học phần khác ngoài hai danh sách cung cấp.
- Bỏ các mã quốc phòng/quân sự `190081`, `190082`, `190083`, `190084` và hai mục Chuyên đề SHĐK 0 tín chỉ `000025`, `000026` theo yêu cầu. Vẫn giữ giáo dục thể chất, với nguyên mã dạng `191.00`, `192.13`, `193.15`.
- Mỗi mã chỉ có một lựa chọn môn; mảng `periods` lưu các năm/học kỳ có môn trong dữ liệu cung cấp. Ví dụ `320045` lọc được tại năm 3/HK1 và năm 4/HK1. Các kỹ năng mềm có trong cả hai nguồn giữ cả học kỳ cũ và học kỳ mới. Đây là thông tin từ hai danh sách của người dùng, không khẳng định mọi lần học đều là học kỳ chuẩn của CTĐT.
- Chỉ giữ mã, tên, tín chỉ và các kỳ của môn; không đưa nhóm học cá nhân, điểm thi, GPA hay kết quả học tập vào danh mục. Mã môn luôn là chữ để giữ `000002`; tín chỉ lẻ như `0,67` được giữ nguyên.
- Chọn **Môn chưa có trong danh mục…** trong gợi ý để nhập tên và mã 6 chữ số hoặc dạng `191.00` nếu có. Môn này dùng để tạo học phần, chưa tự thêm vào danh mục chung.
- **Học kỳ mở lớp** gộp học kỳ và năm học thành một lựa chọn, ví dụ **HK1 · 2026–2027**. Lựa chọn lần trước được nhớ theo tài khoản trong phiên trình duyệt, kể cả khi tải lại trang; lưu trữ trình duyệt bị chặn thì vẫn dùng được form. Không có lựa chọn trước sẽ mặc định HK1 của năm hiện tại.
- **Nhóm học phần** mặc định Nhóm 01; chọn nhóm 01–50 hoặc **Nhóm khác…** để nhập số 1–999.
- Chọn một hoặc nhiều **Lớp sinh viên** bằng checkbox; nếu có hơn 6 lớp sẽ hiện thêm ô tìm kiếm. Có thể chọn **Thêm sinh viên sau** để tạo học phần rỗng.
- **Lịch học** và **Xem lại thông tin** mặc định thu gọn. Lịch không bắt buộc, tối đa 5 ngày, chọn thứ và tiết 1–15. Tiết kết thúc phải bằng hoặc lớn hơn tiết bắt đầu. Lịch hiện là ghi chú, chưa tự mở buổi.
- Bấm **Tạo lớp học phần** trực tiếp; không có bước Tiếp tục/Quay lại. Trường hợp có học phần tương tự, form hiện cảnh báo và nút xem học phần cũ; muốn tạo thêm phải xác nhận đã kiểm tra. Đây là hỗ trợ trên form, chưa phải ràng buộc duy nhất ở DB.
- Nếu tạo học phần xong nhưng thêm một lớp nguồn bị lỗi, **Thử lại thêm sinh viên** chỉ xử lý phần còn thiếu trên cùng học phần. Nếu mất kết nối khi tạo chưa rõ kết quả, cần kiểm tra danh sách trước khi tạo lại.

![Form gộp, dùng tài khoản và lớp giả để kiểm tra](lecturer-course-single-form.jpg)

Đã kiểm tra form gộp trên trình duyệt và API thật: tìm môn trực tiếp không chọn năm/học kỳ, tìm không dấu, chọn bằng Enter, sửa từ khóa không giữ môn cũ, bộ lọc tùy chọn, nhớ học kỳ mở lớp khi mở lại, chọn lớp ghép, chặn lịch sai, cảnh báo trùng, môn ngoài danh mục và thêm sinh viên sau. Đã thử riêng lớp giả B ngừng hoạt động khi nhập, sau đó mở lại B và thử lại: vẫn chỉ tạo một học phần cho lượt đó và đúng hai sinh viên, không trùng bản ghi. Đã dọn dữ liệu giả; sáu tập dữ liệu nghiệp vụ có sẵn và sáu trang HTML cũ được đối chiếu giữ nguyên.

## Tìm đúng môn và lớp

Danh sách học phần có hai cột riêng: **Lớp sinh viên** và **Nhóm học phần**. Mã lớp lấy từ lớp hiện tại của sinh viên đã ghi danh; nhóm học ghép hiển thị đủ các mã lớp, không lặp lại cùng một lớp. Khóa tài khoản sinh viên không làm mất nhãn lớp. Học phần chưa có sinh viên thuộc lớp nào hiển thị **Chưa thêm lớp sinh viên**.

- Gõ tên môn, mã lớp sinh viên hoặc tên nhóm vào ô tìm kiếm; hỗ trợ chữ thường và tên tiếng Việt không dấu.
- Bộ lọc **Lớp sinh viên** chỉ chứa các lớp đang có trong học phần của giảng viên. Chọn DA23TTC vẫn tìm được nhóm ghép có DA23TTC.
- Có thể dùng đồng thời tìm kiếm, bộ lọc lớp và học kỳ. Chọn **Tất cả lớp**, **Tất cả học kỳ** và xóa từ khóa để xem lại toàn bộ.
- Thêm sinh viên từ lớp xong, nhãn lớp và bộ lọc được cập nhật ngay. Bấm **Tải lại** để lấy thay đổi từ tab khác.
- Tên lớp cũng hiện ở đầu trang học phần, hộp mở buổi, màn hình điểm danh và trình chiếu QR.

Nhãn lớp trên danh sách học phần vẫn theo ghi danh/hồ sơ hiện tại. Riêng buổi mở mới đã lưu danh sách, họ tên và mã lớp riêng; màn điểm danh, trình chiếu và Excel của buổi dùng dữ liệu đã lưu. Buổi cũ chưa có danh sách riêng có ghi chú giới hạn tương thích. Xem [quy tắc lịch sử](lich-su-diem-danh.md).

![Bảng học phần có lớp sinh viên và bộ lọc, dùng dữ liệu giả](lecturer-class-filter-preview.jpg)

## Phạm vi giao diện
- Khi mất kết nối trực tiếp, QR cũ bị xóa. Có nút kết nối lại; danh sách được kiểm tra bổ sung mỗi 15 giây khi tab đang hiển thị, kể cả buổi đã đóng.
- Phiên đăng nhập hết hạn hoặc bị thu hồi sẽ ẩn dữ liệu và yêu cầu đăng nhập lại.
- Giảng viên có thể xóa học phần sau khi xem trước dữ liệu bị ảnh hưởng và nhập xác nhận. Chưa có chức năng sửa học phần, rút sinh viên khỏi học phần, đổi kết quả có mặt thành vắng, thống kê cả học kỳ hoặc lên lịch buổi tự động.
- Khi thêm sinh viên, mặc định từ buổi sau; có checkbox bổ sung đúng buổi đang mở. Buổi mới lưu danh sách riêng, buổi cũ giữ chế độ tương thích và không tự migration. Chưa phục hồi tự động sai lệch lịch sử đã phát sinh trước chặng này; xem lich-su-diem-danh.md.

## Những gì đã kiểm tra

Kiểm tra trên trình duyệt với tài khoản và lớp giả riêng: đăng nhập, tạo lớp học phần, thêm hai lớp nguồn, nhập lặp bỏ qua người đã có, mở buổi, QR động, ẩn/hiện và trình chiếu QR, tìm/lọc danh sách, bổ sung thủ công, tải Excel, kết thúc buổi, tải lại đúng đường dẫn buổi và đăng nhập lại sau khi thu hồi phiên.

Hai tab nhận thay đổi khi sinh viên điểm danh và khi đóng buổi. Bổ sung thủ công sau đóng buổi được tab khác nhận qua kiểm tra định kỳ. File Excel tải từ trình duyệt đã được đọc lại để kiểm tra nội dung, bao gồm MSSV có số 0 đầu. Thử gửi QR tới API xác nhận quét lặp không tạo bản ghi trùng và buổi đã đóng từ chối điểm danh QR. API chặn người chưa đăng nhập, sai vai trò và giảng viên khác truy cập buổi không thuộc mình.

Các bộ kiểm tra sẵn có `test:admin` (16 nhóm) và `test:attendance` (10 kiểm tra) đều đạt. Đã dọn dữ liệu giả; nội dung sáu tập dữ liệu nghiệp vụ có trước kiểm tra khớp trước/sau. Các file HTML cũ được đối chiếu và giữ nguyên.

Chưa kiểm tra camera bằng điện thoại thật, màn hình máy chiếu thật hoặc tải nhiều người đồng thời. Nên thử thêm một lượt giảng viên trên máy tính và sinh viên trên điện thoại với kết nối đang dùng của dự án.

![Màn hình điểm danh bằng dữ liệu kiểm thử](lecturer-demo-preview.jpg)

## File giao diện

- `server/public/giang-vien.html`: bố cục, form và hộp thoại.
- `server/public/assets/giang-vien.css`: giao diện riêng của giảng viên.
- `server/public/assets/giang-vien.js`: điều hướng, gọi API và nhận Socket.IO.
- `server/src/app.js`: trang chủ `/` chọn giao diện theo vai trò của tài khoản đang đăng nhập.
- `server/src/controllers/lopHocPhanController.js`: bổ sung mảng `studentClasses` cho danh sách học phần; giữ các trường API cũ. Thông tin lớp được đọc theo lô trong phạm vi học phần của giảng viên, không trả danh sách tài khoản sinh viên trong API này.
- `server/public/assets/danh-muc-mon-cntt.json`: danh mục 75 môn, mã, tên, tín chỉ và các năm/học kỳ có môn trong hai danh sách cung cấp; không lưu điểm cá nhân.
- `server/public/assets/form-lop-hoc-phan.js`: form gộp, gợi ý môn có tìm kiếm, lựa chọn, kiểm tra và xử lý thêm lớp lỗi một phần.
- `server/src/models/LopHocPhan.js` và controller học phần: thêm `subjectCode` tùy chọn, giữ tương thích học phần cũ và API cũ không gửi mã môn. Không cần di chuyển hay cập nhật dữ liệu cũ.
