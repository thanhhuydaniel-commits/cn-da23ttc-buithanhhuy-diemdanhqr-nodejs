const ExcelJS = require("exceljs");

const MAX_ROWS = 500;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const HEADER_SCAN_ROWS = 50;

function loiDuLieuNhap(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function cellText(cell) {
  const value = cell.value;
  if (value == null) return "";
  if (typeof value === "string") return value.normalize("NFC").trim();
  if (Array.isArray(value.richText)) {
    return value.richText.map((part) => part.text).join("").normalize("NFC").trim();
  }
  return null;
}

function headerKey(text) {
  return text.normalize("NFD").toLowerCase().replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/[^a-z0-9]/g, "");
}

function timCotSinhVien(sheet) {
  for (let rowNumber = 1; rowNumber <= Math.min(sheet.rowCount, HEADER_SCAN_ROWS); rowNumber++) {
    const headers = [];
    sheet.getRow(rowNumber).eachCell((cell, column) => {
      if (cell.isMerged) return;
      const text = cellText(cell);
      if (text) headers.push({ key: headerKey(text), column });
    });
    const find = (...names) => headers.filter((item) => names.includes(item.key)).map((item) => item.column);
    const code = find("mssv", "masv", "masinhvien");
    const studentClass = find("malop", "malopsinhvien");
    const fullName = find("hoten", "hovaten", "hotensinhvien");
    const nameParts = [find("holot", "hodem", "hovatenlot", "hovatendem"), find("ten")];
    if (!code.length || !studentClass.length || (!fullName.length && !nameParts.every((part) => part.length))) continue;

    const nameColumns = fullName.length ? [fullName] : nameParts;
    if ([code, studentClass, ...nameColumns].some((columns) => columns.length !== 1)) {
      throw loiDuLieuNhap(`Dòng ${rowNumber} có tiêu đề cột trùng. Kiểm tra lại cột MSSV, họ tên và mã lớp.`);
    }
    const classNames = find("tenlop", "tenlopsinhvien");
    return {
      rowNumber, code: code[0], names: nameColumns.map(([index]) => index),
      studentClass: studentClass[0], className: classNames.length === 1 ? classNames[0] : null,
    };
  }
  throw loiDuLieuNhap("Không tìm thấy cột MSSV/Mã SV, Họ tên (hoặc Họ lót và Tên) và Mã lớp trong 50 dòng đầu.");
}

async function docExcelSinhVien(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4 || buffer.length > MAX_FILE_BYTES) {
    throw loiDuLieuNhap("File không hợp lệ hoặc vượt quá 2 MB.");
  }
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw loiDuLieuNhap("Không đọc được file. Hãy chọn file Excel .xlsx hợp lệ.");
  }
  if (workbook.worksheets.length !== 1) {
    throw loiDuLieuNhap("File nhập cần có đúng một sheet.");
  }

  const sheet = workbook.worksheets[0];
  const columns = timCotSinhVien(sheet);
  const rows = [];
  const rowsByCode = new Map();
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber <= columns.rowNumber) return;

    const cells = [columns.code, ...columns.names, columns.studentClass].map((index) => row.getCell(index));
    const values = cells.map(cellText);
    if (values.every((value) => value === "")) return;
    if (rows.length === MAX_ROWS) throw loiDuLieuNhap("File có hơn 500 dòng sinh viên. Hãy chia thành các file nhỏ hơn.");

    const studentCode = values[0] || "";
    const fullName = values.slice(1, -1).filter(Boolean).join(" ");
    const studentClassCode = (values.at(-1) || "").toUpperCase();
    const errors = [];
    if (values[0] === null) errors.push("MSSV phải là văn bản, không dùng số hoặc công thức");
    else if (!/^\d{8,30}$/.test(studentCode)) errors.push("MSSV phải gồm 8–30 chữ số");
    if (values.slice(1, -1).includes(null)) errors.push("Họ tên phải là văn bản");
    else if (!fullName || fullName.length > 120) errors.push("Họ tên phải có từ 1 đến 120 ký tự");
    if (!/^[A-Z0-9][A-Z0-9_-]{0,29}$/.test(studentClassCode)) errors.push("Mã lớp không hợp lệ");
    if (cells.some((cell) => cell.isMerged)) errors.push("Không sử dụng ô gộp trong các cột nhập");

    const className = columns.className ? cellText(row.getCell(columns.className)) : "";
    const studentClassName = className && className.length <= 120 ? className : studentClassCode;
    const record = { rowNumber, studentCode, fullName, studentClassCode, studentClassName, errors };
    rows.push(record);
    if (!errors.length) {
      if (!rowsByCode.has(studentCode)) rowsByCode.set(studentCode, []);
      rowsByCode.get(studentCode).push(record);
    }
  });

  if (!rows.length) throw loiDuLieuNhap("File chưa có sinh viên để nhập.");
  for (const [first, ...duplicates] of rowsByCode.values()) {
    if (duplicates.every(row => row.fullName === first.fullName && row.studentClassCode === first.studentClassCode)) {
      for (const row of duplicates) row.duplicate = true;
    } else {
      for (const row of [first, ...duplicates]) row.errors.push("MSSV trùng trong file nhưng khác họ tên hoặc mã lớp");
    }
  }
  return rows;
}

module.exports = { docExcelSinhVien, loiDuLieuNhap, MAX_FILE_BYTES };
