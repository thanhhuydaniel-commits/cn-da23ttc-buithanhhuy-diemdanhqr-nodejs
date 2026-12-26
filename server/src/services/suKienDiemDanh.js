function thongBaoThayDoiDiemDanh(req, session) {
  const io = req.app.get("io");
  if (!io) return;

  try {
    const attendanceSessionId = session._id.toString();

    io.to("attendance:" + attendanceSessionId).emit(
      "attendance:records-changed",
      {
        attendanceSessionId,
        courseSectionId: session.courseSectionId.toString(),
      }
    );
  } catch (error) {
    // Điểm danh đã lưu thành công.
    // Lỗi thông báo không đổi kết quả đã lưu.
    console.error(
      "Lỗi thông báo điểm danh:",
      error.name
    );
  }
}

module.exports = { thongBaoThayDoiDiemDanh };