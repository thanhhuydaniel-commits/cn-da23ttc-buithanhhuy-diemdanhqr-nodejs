const ExcelJS = require("exceljs");

function formatVietnam(value, options) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : options(date);
}

const formatVietnamTime = (value) =>
  formatVietnam(value, (d) => d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false }));

const formatVietnamDate = (value) =>
  formatVietnam(value, (d) => d.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }));

const STATUS_LABEL = { PRESENT: "Có mặt", ABSENT: "Vắng", NOT_RECORDED: "Chưa điểm danh" };
const STATUS_COLOR = { PRESENT: "FFE7F6EB", ABSENT: "FFFFEEEE", NOT_RECORDED: "FFFFF7DD" };
const METHOD_LABEL = { QR: "Quét QR", MANUAL: "Thủ công" };

async function taoFileDiemDanhExcel(danhSachDiemDanh, lecturerName) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "QR Attendance";
  workbook.created = new Date(danhSachDiemDanh.serverTime);

  const sheet = workbook.addWorksheet("Diem danh", {
    views: [{ state: "normal" }],
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const widths = [6, 15, 26, 16, 20, 25, 14, 40];
  sheet.columns = widths.map((width) => ({ width }));
  sheet.getColumn(2).numFmt = "@";

  const classCodes = [...new Set(danhSachDiemDanh.students.map((sv) => sv.studentClassCode).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));

  const session = danhSachDiemDanh.attendanceSession;
  const info = [
    `Môn học: ${danhSachDiemDanh.courseSection.subjectName} · Lớp học phần: ${danhSachDiemDanh.courseSection.name}`,
    `Lớp sinh viên: ${classCodes.join(", ") || "Chưa có thông tin"}`,
    `Giảng viên: ${lecturerName}`,
    `Phiên: ${session.title}`,
    `Ngày: ${formatVietnamDate(session.openedAt)}`,
  ];

  info.forEach((text, index) => {
    const rowNumber = index + 1;
    sheet.mergeCells(rowNumber, 1, rowNumber, 8);
    const cell = sheet.getCell(rowNumber, 1);
    cell.value = text;
    cell.font = { name: "Calibri", size: 11, bold: rowNumber === 1 };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    sheet.getRow(rowNumber).height = Math.max(20, Math.ceil(text.length / 130) * 16);
  });

  sheet.getRow(6).height = 8;

  const header = sheet.getRow(7);
  header.values = ["STT", "MSSV", "Họ tên", "Lớp sinh viên", "Trạng thái", "Thời điểm ghi nhận", "Hình thức", "Lý do"];
  header.height = 24;
  header.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 11, bold: true };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = { bottom: { style: "thin" } };
  });

  danhSachDiemDanh.students.forEach((sv, index) => {
    const values = [
      index + 1,
      String(sv.studentCode || ""),
      String(sv.fullName || ""),
      String(sv.studentClassCode || "—"),
      STATUS_LABEL[sv.status] || "Chưa điểm danh",
      formatVietnamTime(sv.attendedAt),
      METHOD_LABEL[sv.method] || "—",
      String(sv.note || "—"),
    ];

    const row = sheet.addRow(values);
    row.eachCell((cell) => {
      cell.font = { name: "Calibri", size: 11 };
      cell.alignment = { vertical: "middle", wrapText: true };
      cell.border = { bottom: { style: "hair", color: { argb: "FFD9D9D9" } } };
    });

    // Chỉ tô màu ô trạng thái.
    row.getCell(5).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: STATUS_COLOR[sv.status] || STATUS_COLOR.NOT_RECORDED },
    };

    const lines = values.map((value, columnIndex) =>
      String(value).split(/\r?\n/).reduce(
        (sum, line) => sum + Math.max(1, Math.ceil(line.length / (widths[columnIndex] - 2))),
        0
      )
    );
    row.height = Math.max(20, Math.max(...lines) * 14);
  });

  sheet.autoFilter = {
    from: { row: 7, column: 1 },
    to: { row: 7 + danhSachDiemDanh.students.length, column: 8 },
  };
  sheet.pageSetup.printArea = "A1:H" + Math.max(7, sheet.rowCount);

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

module.exports = { taoFileDiemDanhExcel };
