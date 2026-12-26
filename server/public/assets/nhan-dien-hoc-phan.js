(() => {
  "use strict";

  function foldText(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[–—]/g, "-")
      .replace(/\s+/g, " ")
      .trim();
  }

  function textKey(value) {
    return foldText(value)
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  }

  function groupKey(value) {
    const matches = [
      ...foldText(value).matchAll(/\bnhom\s*0*(\d{1,3})\b/g),
    ];

    if (matches.length === 1) {
      return "group:" + Number(matches[0][1]);
    }

    return "text:" + textKey(value);
  }

  function semesterKey(value) {
    const text = foldText(value);
    const years = text.match(/\b20\d{2}\b/g) || [];

    const match = text.match(
      /(?:hoc\s*ky|hk)\s*(iii|ii|i|[123]|he)(?=\s|[-,;:]|$)/
    );

    if (!match || years.length !== 2) {
      return "text:" + textKey(value);
    }

    const terms = {
      i: "1",
      ii: "2",
      iii: "3",
      he: "he",
    };

    return JSON.stringify([
      terms[match[1]] || match[1],
      ...years,
    ]);
  }

  function cungHocPhan(a, b) {
    const codeA = String(a.subjectCode || "").trim();
    const codeB = String(b.subjectCode || "").trim();

    const sameSubject =
      codeA && codeB
        ? codeA === codeB
        : textKey(a.subjectName) === textKey(b.subjectName);

    return (
      sameSubject &&
      groupKey(a.name) === groupKey(b.name) &&
      semesterKey(a.semester) === semesterKey(b.semester)
    );
  }

  function taoKhoaHocPhan(hocPhanChon) {
    const code = String(hocPhanChon.subjectCode || "").trim();

    return JSON.stringify([
      code
        ? "code:" + code
        : "name:" + textKey(hocPhanChon.subjectName),
      groupKey(hocPhanChon.name),
      semesterKey(hocPhanChon.semester),
    ]);
  }

  const identity = {
    cungHocPhan,
    taoKhoaHocPhan,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = identity;
  } else {
    window.NhanDienHocPhan = identity;
  }
})();