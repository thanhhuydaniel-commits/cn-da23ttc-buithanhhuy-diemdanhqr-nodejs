const ExcelJS = require("exceljs");

const FONT_NAME = "Times New Roman";

const THIN_BLACK_BORDER = {
  top: { style: "thin", color: { argb: "FF000000" } },
  left: { style: "thin", color: { argb: "FF000000" } },
  bottom: { style: "thin", color: { argb: "FF000000" } },
  right: { style: "thin", color: { argb: "FF000000" } },
};

const HEADER_FILL = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE0E0E0" },
};

const STATUS_LABEL = {
  PRESENT: "Có mặt",
  ABSENT: "Vắng",
  NOT_RECORDED: "Chưa điểm danh",
};

const METHOD_LABEL = {
  QR: "Quét QR",
  MANUAL: "Thủ công",
};

function formatVietnam(value, options) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : options(date);
}

const formatVietnamTime = (value) =>
  formatVietnam(value, (d) =>
    d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false })
  );

const formatVietnamDate = (value) =>
  formatVietnam(value, (d) =>
    d.toLocaleDateString("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    })
  );

function tachHoTen(fullName) {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length <= 1) {
    return { hoLot: "", ten: parts[0] || "" };
  }

  return {
    hoLot: parts.slice(0, -1).join(" "),
    ten: parts[parts.length - 1],
  };
}

function formatSemesterHeading(semester) {
  return String(semester || "")
    .replace(/[—–]/g, " - ")
    .replace(/\s*-\s*/g, " - ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function styleTextCell(cell, { bold = false, size = 11, horizontal = "left", wrapText = false } = {}) {
  cell.font = { name: FONT_NAME, size, bold };
  cell.alignment = { vertical: "middle", horizontal, wrapText };
}

async function taoFileDiemDanhExcel(danhSachDiemDanh, lecturerName) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Đại học Trà Vinh";
  workbook.created = new Date(danhSachDiemDanh.serverTime);

  const sheet = workbook.addWorksheet("DanhSachDiemDanh", {
    views: [{ state: "normal" }],
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  // Cấu trúc 9 cột theo mẫu danh sách sinh viên TVU (DanhSachSinhVien_*.xlsx)
  const widths = [6, 14, 22, 11, 13, 17, 22, 13, 28];
  sheet.columns = widths.map((width) => ({ width }));
  sheet.getColumn(2).numFmt = "@";

  const course = danhSachDiemDanh.courseSection;
  const session = danhSachDiemDanh.attendanceSession;

  // Dòng 1–2: Tên trường và Quốc hiệu - Tiêu ngữ
  sheet.mergeCells("A1:C1");
  sheet.getCell("A1").value = "Đại học Trà Vinh";
  styleTextCell(sheet.getCell("A1"), { horizontal: "center" });

  sheet.mergeCells("G1:I1");
  sheet.getCell("G1").value = "Cộng Hòa Xã Hội Chủ Nghĩa Việt Nam";
  styleTextCell(sheet.getCell("G1"), { horizontal: "center" });

  sheet.mergeCells("A2:C2");
  sheet.getCell("A2").value = "Quản lý kế hoạch giảng dạy";
  styleTextCell(sheet.getCell("A2"), { horizontal: "center" });

  sheet.mergeCells("G2:I2");
  sheet.getCell("G2").value = "Độc lập - Tự do - Hạnh phúc";
  styleTextCell(sheet.getCell("G2"), { horizontal: "center" });

  // Dòng 4–5: Tiêu đề bảng và Học kỳ - Năm học
  sheet.mergeCells("A4:I4");
  sheet.getCell("A4").value = "BẢNG KẾT QUẢ ĐIỂM DANH HỌC PHẦN";
  styleTextCell(sheet.getCell("A4"), { bold: true, size: 12, horizontal: "center" });
  sheet.getRow(4).height = 22;

  const semesterHeading = formatSemesterHeading(course.semester);
  if (semesterHeading) {
    sheet.mergeCells("A5:I5");
    sheet.getCell("A5").value = semesterHeading;
    styleTextCell(sheet.getCell("A5"), { horizontal: "center" });
  }

  // Dòng 7–9: Thông tin học phần, giảng viên và buổi điểm danh (2 cột giống mẫu TTSV)
  const metadataRows = [
    {
      row: 7,
      leftLabel: "Học phần",
      leftValue: course.subjectName || "",
      rightLabel: "Mã học phần",
      rightValue: course.subjectCode || "",
    },
    {
      row: 8,
      leftLabel: "Tên giảng viên",
      leftValue: lecturerName || "",
      rightLabel: "Nhóm tổ",
      rightValue: course.name || "",
    },
    {
      row: 9,
      leftLabel: "Buổi điểm danh",
      leftValue: session.title || "",
      rightLabel: "Ngày điểm danh",
      rightValue: formatVietnamDate(session.openedAt),
    },
  ];

  for (const item of metadataRows) {
    sheet.getCell(item.row, 2).value = item.leftLabel;
    styleTextCell(sheet.getCell(item.row, 2));

    sheet.mergeCells(item.row, 3, item.row, 4);
    sheet.getCell(item.row, 3).value = item.leftValue;
    styleTextCell(sheet.getCell(item.row, 3), { wrapText: true });

    sheet.getCell(item.row, 6).value = item.rightLabel;
    styleTextCell(sheet.getCell(item.row, 6));

    sheet.mergeCells(item.row, 7, item.row, 9);
    sheet.getCell(item.row, 7).value = item.rightValue;
    styleTextCell(sheet.getCell(item.row, 7), { wrapText: true });

    sheet.getRow(item.row).height = 20;
  }

  // Dòng 11: Tiêu đề cột bảng dữ liệu (nền xám #E0E0E0, chữ đậm, viền đen mảnh)
  const headerRow = sheet.getRow(11);
  headerRow.values = [
    "STT",
    "Mã SV",
    "Họ lót",
    "Tên",
    "Mã lớp",
    "Trạng thái",
    "Thời điểm ghi nhận",
    "Hình thức",
    "Lý do",
  ];
  headerRow.height = 22;
  for (let col = 1; col <= 9; col += 1) {
    const cell = headerRow.getCell(col);
    cell.font = { name: FONT_NAME, size: 11, bold: true };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.fill = HEADER_FILL;
    cell.border = THIN_BLACK_BORDER;
  }

  // Dòng 12 trở đi: Danh sách sinh viên
  const leftAlignedCols = new Set([3, 9]);

  danhSachDiemDanh.students.forEach((sv, index) => {
    const { hoLot, ten } = tachHoTen(sv.fullName);
    const values = [
      index + 1,
      String(sv.studentCode || ""),
      hoLot,
      ten,
      String(sv.studentClassCode || ""),
      STATUS_LABEL[sv.status] || "Chưa điểm danh",
      formatVietnamTime(sv.attendedAt),
      METHOD_LABEL[sv.method] || "",
      String(sv.note || ""),
    ];

    const row = sheet.addRow(values);
    for (let col = 1; col <= 9; col += 1) {
      const cell = row.getCell(col);
      cell.font = { name: FONT_NAME, size: 11 };
      cell.alignment = {
        vertical: "middle",
        horizontal: leftAlignedCols.has(col) ? "left" : "center",
        wrapText: true,
      };
      cell.border = THIN_BLACK_BORDER;
    }

    const lines = values.map((value, colIndex) =>
      String(value)
        .split(/\r?\n/)
        .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / Math.max(8, widths[colIndex] - 2))), 0)
    );
    row.height = Math.max(20, Math.max(...lines) * 15);
  });

  sheet.pageSetup.printArea = "A1:I" + Math.max(11, sheet.rowCount);

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

module.exports = { taoFileDiemDanhExcel };
