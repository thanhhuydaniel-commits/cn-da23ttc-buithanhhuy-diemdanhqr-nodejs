# Form tạo học phần — bản thử ngày 05/11/2026

Đăng nhập bằng tài khoản giảng viên → **+ Tạo lớp học phần**. Nhấn Ctrl+F5 nếu trình duyệt đang giữ script cũ.

## Bố cục mới

- Ngành → tìm môn trực tiếp; giữ bộ lọc tiến trình sau nút Lọc môn.
- Bộ chọn ngành có ô gõ tìm tên không dấu hoặc mã viết tắt như CNTT. Chọn gợi ý bằng chuột hoặc phím lên/xuống và Enter; Escape đóng bộ chọn. Gõ tìm không tạo ngành mới.
- Năm học, học kỳ và nhóm là ba lựa chọn riêng. Năm học hiện năm trước/hiện tại/sau, có Năm học khác để nhập năm bắt đầu 2000–2098.
- Lần đầu học kỳ để người dùng chọn, không suy đoán từ tháng. Nhớ năm học/học kỳ và ngành theo tài khoản trong sessionStorage; đọc được cả giá trị học kỳ gộp đã lưu trước đây. Nhóm có 01–06 và Nhóm khác (1–999).
- Chọn theo lớp hoặc Thêm sau là hai lựa chọn rõ ràng. Danh sách lớp thu gọn, hỗ trợ tìm khi có nhiều lớp; lớp đã chọn hiện thành nhãn có nút bỏ. Không lọc lớp sinh viên theo ngành vì vẫn hỗ trợ học ghép.
- Cập nhật tìm lớp: ô tìm luôn hiện khi mở bộ chọn, kể cả chỉ có 1–2 lớp. Tìm mã/tên lớp không dấu, giữ các lớp đã chọn qua nhiều từ khóa. Enter trong ô tìm chỉ chuyển đến kết quả, không gửi form; Escape đóng bộ chọn. Không tạo lớp mới khi gõ.
- Lịch học thu gọn; bỏ khối Xem lại thông tin lặp lại và phần tín chỉ/năm đào tạo thường trực.
- Giữ chặn trùng, kiểm tra lịch, thêm nhiều lớp, xử lý tạo thành công nhưng thêm lớp lỗi một phần và tình huống chưa rõ kết quả tạo. Không thay API/backend hoặc các trang thử cũ.

## Danh mục và phạm vi minh họa

- Giữ nguyên file danh-muc-mon-cntt.json và đủ 75 mã môn hiện có.
- File mới danh-muc-nganh-demo.json thêm Luật, Điện và Cơ khí, mỗi ngành 3 môn. Tên môn chỉ để minh họa; mã 900xxx là mã giả của bản demo, không phải mã chính thức TVU.
- Hai môn có sẵn Pháp luật đại cương (450015), Anh văn không chuyên 1 (410291) được dùng chung cho bốn bộ lọc ngành. Không sao chép thành mã môn mới. Tổng 84 mã môn duy nhất.
- Danh sách gợi ý và ghi chú sau chọn thể hiện môn minh họa. Không gán tín chỉ hoặc năm/học kỳ trong tiến trình cho môn giả vì chưa có dữ liệu xác minh.
- Ngành hiện là bộ lọc danh mục trên form, không phải quản lý ngành trong database hoặc giới hạn quyền giảng viên/sinh viên. Học phần vẫn lưu subjectCode, subjectName, nhóm và semester như trước. Chưa làm CRUD ngành/môn cho Admin, chưa tích hợp danh mục trường.

## Xác minh

Trình duyệt và API thật trên app thử cổng 3001/MongoDB 27018, database riêng:

- Tìm không dấu, chọn bằng Enter, đổi ngành loại môn cũ không còn phù hợp; tìm mã môn dùng chung chỉ có một kết quả.
- CNTT, Luật, Điện, Cơ khí và Tất cả ngành hiện đúng. Bộ lọc năm đào tạo/học kỳ trong chương trình vẫn dùng được.
- Chọn hai lớp tạo học phần Nhóm 01 có đúng hai ghi danh; cảnh báo trùng chặn nút tạo.
- Năm học khác 2023–2024, Nhóm 07, Thêm sau: tạo đúng thông tin và không thêm ghi danh.
- Nhóm 02 có một lớp, lịch Thứ 2 tiết 5–9: lưu đúng; lịch kết thúc trước bắt đầu bị chặn.
- Đối chiếu DB thử: 3 học phần, số ghi danh tương ứng 2/0/1, không tạo bản trùng.
- Form tại 1280×800 và 390×844 không tràn ngang; ở trạng thái thông thường đã chọn một lớp, không cần cuộn nội dung. Màn hình thấp hoặc mở thêm tùy chọn vẫn có thể cuộn.
- Không có lỗi JavaScript mới trong trình duyệt. Cú pháp JS, ID form, mã môn duy nhất và git diff --check đạt.
- Đối chiếu snapshot 27/10: chỉ form-lop-hoc-phan.js, giang-vien-demo.css, giang-vien-demo.html thay đổi trong các file cũ. Các file backend, 75 môn CNTT và trang cũ khớp nguyên bản. Thêm JSON ngành demo, ghi chú và ảnh minh họa.
- Không đọc nội dung .env, không thay dữ liệu thật, không chạy seed/test vào DB đồ án. Dữ liệu/process thử riêng được dọn sau kiểm tra.

Chưa kiểm tra trên điện thoại vật lý cho thay đổi này. Bộ bàn giao ZIP 27/10 là snapshot cũ, chưa được đóng gói lại sau chặng này.

Kiểm tra bổ sung tìm ngành/lớp: dùng database riêng khác, đúng hai lớp giả; tìm co khi, CNTT, mã lớp, tên lớp không dấu và từ khóa không có kết quả. Chọn qua nhiều lượt tìm rồi tạo học phần thật qua API: thêm đúng hai sinh viên. Đã kiểm tra chuột/bàn phím, Enter không gửi nhầm form, bộ chọn ngành trên viewport 390px không tràn ngang và không có lỗi JavaScript. Dữ liệu thử được dọn, không sửa tài khoản hay dữ liệu đồ án.

![Form mới trên dữ liệu giả](form-hoc-phan-da-nganh.jpg)

![Tìm ngành không dấu](tim-nganh-form-hoc-phan.jpg)

![Tìm lớp ngay trong bộ chọn](tim-lop-form-hoc-phan.jpg)
