# Danh sách điểm danh theo từng buổi

Chặng đã được người dùng chốt: **thêm sinh viên mặc định từ buổi sau**, có lựa chọn **thêm vào buổi đang mở**. Giữ các trang thử cũ, chưa đổi React/PHP và chưa cập nhật bộ prompt bàn giao.

## Cách sử dụng

1. Đăng nhập bằng tài khoản giảng viên, mở học phần → Sinh viên → Thêm sinh viên từ lớp.
2. Chọn lớp nguồn. Mặc định không chọn ô bổ sung vào buổi đang mở: sinh viên được ghi danh vào học phần để tham gia các buổi mở tiếp theo.
3. Nếu sinh viên cần điểm danh ngay, chọn **Thêm cả vào buổi đang mở: [tên buổi]** trước khi xác nhận. Chỉ áp dụng đúng buổi được hiển thị.
4. Nếu đã ghi danh từ buổi sau rồi đổi ý, có thể chọn lại lớp nguồn và đánh dấu ô trên. Người đã ghi danh nhưng chưa có trong buổi sẽ được bổ sung, không tạo ghi danh hoặc thành viên trùng.
5. Nếu buổi đó đã đóng trong lúc đang thao tác, máy chủ trả lỗi 409 trước khi ghi danh trong lượt bổ sung đó. Tải lại lớp và kiểm tra lại; không tự bổ sung sang buổi mới khác.
6. Sinh viên chưa được bổ sung vào buổi đang mở sẽ thấy thông báo tham gia từ buổi sau. Buổi không thuộc danh sách của mình không xuất hiện trong lịch sử và không tính vắng.

Có thể dùng **Sinh viên → Thêm từng sinh viên**, tìm theo MSSV/họ tên rồi chọn riêng người học ghép. Thêm lẻ dùng cùng quy tắc trên, không thay lớp sinh viên gốc. Người đã ghi danh từ buổi sau vẫn chọn bổ sung vào buổi đang mở được; buổi đã đóng giữ nguyên. Xem [hướng dẫn thêm lẻ](giao-dien-giang-vien.md#thêm-từng-sinh-viên-học-ghép).

Khi mở một buổi mới, server lưu riêng danh sách sinh viên, họ tên, MSSV và mã lớp tại lúc mở. Các thay đổi hồ sơ/lớp về sau không thay nhãn trên buổi đã lưu riêng. Khóa tài khoản không xóa sinh viên khỏi danh sách buổi.

## Dữ liệu và kiểm tra quyền

- `DiemDanhSession.rosterVersion = 1`, `participants[]`: studentId, studentCode, fullName, studentClassCode, addedAt, addedBy.
- Không đặt default cho các trường mới, để nhận diện buổi cũ chưa có danh sách riêng. Danh sách nằm trong cùng document buổi, tránh tạo buổi mới và danh sách thành hai bước ghi rời nhau.
- Khi import tạo GhiDanh mới, lưu `attendanceStartsAt` sau thời điểm mở của các buổi đã có. Không ghi lại thời điểm của người đã ghi danh khi nhập lặp.
- API import giữ tương thích body cũ `{studentClassId}` và mặc định từ buổi sau. Bổ sung buổi hiện tại gửi `{studentClassId, includeInOpenSession:true, openSessionId}`. Chặn lựa chọn không phải boolean, ID thiếu/sai, sai chủ học phần và buổi đóng.
- Phản hồi giữ addedCount/skippedCount và thêm openSessionAddedCount, appliedSessionId, attendanceAppliesFrom.
- Mở buổi và import cùng học phần được xếp thứ tự trong tiến trình Node. Bổ sung buổi đang mở dùng thêm khóa buổi, cùng thứ tự với đóng buổi/điểm danh. Khi cần cả hai khóa, lấy khóa học phần trước khóa buổi.
- QR và thủ công kiểm tra danh sách **buổi**, thay vì chỉ kiểm tra có GhiDanh ở học phần. Không thuộc buổi thì không được ghi nhận bằng cả hai cách.
- Roster, nhãn lớp ở buổi/trình chiếu, lịch sử SV và Excel dùng cùng quy tắc tham gia. API SV không gửi danh sách thành viên khác ra trình duyệt.

## Tương thích dữ liệu cũ

Không chạy migration hàng loạt hoặc viết lại buổi cũ khi khởi động/đọc dữ liệu.

- Buổi không có rosterVersion vẫn dùng ghi danh cũ; các GhiDanh được tạo từ chặng này bị loại khỏi buổi mở trước attendanceStartsAt. Như vậy thêm sinh viên mới không làm họ bị tính vào các buổi cũ.
- Ghi danh cũ có thể thiếu mốc bắt đầu tham gia. Chỉ dùng `attendanceStartsAt` khi trường này đã được lưu. Với buổi chưa chốt danh sách, họ tên lấy từ hồ sơ hiện tại. Mã lớp dựa trên lịch sử chuyển lớp đã ghi nhận. Nếu không có lần chuyển nào sau thời điểm mở buổi, hệ thống dùng mã lớp hiện tại.
- Nếu GV chủ động chọn bổ sung vào một **buổi cũ đang mở**, server giữ danh sách đang đọc được của buổi đó, bổ sung người được chọn và lưu riêng danh sách từ thời điểm thao tác. Không làm vậy với buổi đã đóng.
- Lịch sử sai đã phát sinh trước khi sửa không tự được phục hồi. Muốn xử lý cần đối chiếu dữ liệu và bàn phương án riêng.

## Kiểm thử

Chạy backend và MongoDB thử, rồi trong `server`:

```powershell
npm.cmd run test:history
npm.cmd run test:attendance
npm.cmd run test:student
npm.cmd run test:admin
```

Đã chạy trên database riêng, server cổng 3001/MongoDB cổng 27018 vì database ứng dụng cổng 27017 đang không chạy. Không khởi động hay thay đổi dữ liệu thật, không đọc nội dung `.env`; chỉ dùng cấu hình có sẵn qua cơ chế nạp biến môi trường khi chạy ứng dụng.

Kết quả chặng lịch sử ban đầu: history 9 nhóm; attendance 10 tình huống; bộ student; admin 16 nhóm — tất cả đều qua. Chặng thêm lẻ tiếp theo đã mở rộng history thành 12 nhóm và chạy lại history, attendance, student đều qua. Các bài dùng fixture riêng, tự dọn và đối chiếu 6 collection trước/sau trong database thử. Có kiểm tra Excel, riêng tư, quyền, thêm sau khi đóng, bổ sung sau khi đã ghi danh, nhập lặp, thay đổi hồ sơ/khóa và đua đóng/mở buổi với import.

Trên trình duyệt đã thử đủ hai lựa chọn: mặc định chỉ thêm học phần, SV không thấy buổi cũ/không bị vắng; chọn bổ sung lại thì buổi mở tăng từ 1 lên 2, buổi đóng vẫn giữ 1. Không có lỗi JavaScript được ghi nhận. Không cần kiểm thử lại camera vật lý cho thay đổi danh sách này; chưa xác nhận camera điện thoại trong lượt này.

Ảnh dùng dữ liệu giả: `attendance-history-default.jpg`, `attendance-history-current.jpg`, `attendance-history-student-pending.jpg`.

## Phạm vi còn lại

Chưa có UI chuyển nhóm/rút học phần, bổ sung một người vào buổi đã đóng khi nhập thiếu, audit log sửa kết quả, mở lại buổi hoặc xem lớp ngừng hoạt động ở cổng SV. Đây là chặng tách riêng, không tự gán là đã hoàn tất khi có snapshot.

Khóa đang nằm trong một tiến trình Node; triển khai nhiều tiến trình cần cơ chế phối hợp tương ứng. Mỗi danh sách được lưu trong document MongoDB; cần xem lại giới hạn kích thước nếu triển khai học phần ghép quy mô rất lớn. Hiện chưa có đo tải toàn trường.
