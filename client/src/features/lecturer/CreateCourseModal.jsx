import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, BookPlus, Check, ChevronDown, Plus, Search, Trash2, X } from "lucide-react";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { Modal } from "../../components/ui/Modal";
import { Alert } from "../../components/ui/Alert";
import { TIME_ZONE, coursePath, cungHocPhan, foldText } from "./lecturerUtils";

const DAYS = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];
const PERIODS = Array.from({ length: 15 }, (_, i) => String(i + 1));

const TERM_OPTIONS = [
  { value: "1", label: "Học kỳ 1" },
  { value: "2", label: "Học kỳ 2" },
  { value: "3", label: "Học kỳ 3" },
];

const GROUP_OPTIONS = [
  ...[1, 2, 3, 4, 5, 6].map((n) => ({
    value: String(n),
    label: `Nhóm ${String(n).padStart(2, "0")}`,
  })),
  { value: "custom", label: "Nhóm khác…" },
];

function getCurrentYear() {
  return Number(
    new Intl.DateTimeFormat("en", { year: "numeric", timeZone: TIME_ZONE }).format(new Date())
  );
}

function CustomSelect({
  label,
  value,
  options,
  placeholder = "Chọn...",
  disabled = false,
  onChange,
  compact = false,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const labelId = useId();
  const buttonId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selected = options.find((opt) => opt.value === value);

  return (
    <div ref={containerRef} className="relative">
      {label ? (
        <span id={labelId} className="mb-1.5 block text-xs font-semibold text-[#4e647b]">
          {label}
        </span>
      ) : null}
      <button
        id={buttonId}
        type="button"
        disabled={disabled}
        aria-labelledby={label ? `${labelId} ${buttonId}` : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-[9px] border bg-white px-3 text-left text-sm transition disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60 ${
          compact ? "min-h-[38px] py-1.5" : "min-h-[42px] py-2"
        } ${
          open
            ? "border-[#0759a2] ring-2 ring-[#0759a2]/20"
            : "border-[#c6d4e4] hover:border-[#9fb6cf]"
        }`}
      >
        <span className={`truncate ${selected ? "font-semibold text-[#152a42]" : "text-[#627387]"}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#4e647b] transition-transform duration-150 ${
            open ? "rotate-180 text-[#0759a2]" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <ul
          role="listbox"
          aria-labelledby={label ? labelId : undefined}
          className="absolute left-0 right-0 z-40 mt-1.5 max-h-56 overflow-y-auto rounded-xl border border-[#dce5ee] bg-white p-1.5 shadow-lg"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={opt.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-sm transition ${
                    active
                      ? "bg-[#e9f2fc] font-semibold text-[#073f77]"
                      : "text-[#152a42] hover:bg-[#f4f7fb]"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {active ? <Check className="h-4 w-4 shrink-0 text-[#0759a2]" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export function CreateCourseModal({
  open,
  onClose,
  courses,
  classes,
  onReloadCourses,
  onOpenCourse,
}) {
  const { user } = useAuth();
  const currentYear = getCurrentYear();
  const yearList = useMemo(() => [currentYear - 1, currentYear, currentYear + 1], [currentYear]);
  const preferenceKey = `qr-attendance:create-period:${user?.id || user?._id || "lecturer"}`;

  const [catalog, setCatalog] = useState(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const [majorId, setMajorId] = useState("cntt");
  const [subjectQuery, setSubjectQuery] = useState("");
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [subjectDropdownOpen, setSubjectDropdownOpen] = useState(false);
  const [activeSubjectIndex, setActiveSubjectIndex] = useState(0);
  const [customSubjectName, setCustomSubjectName] = useState("");
  const [customSubjectCode, setCustomSubjectCode] = useState("");

  const [offeringYear, setOfferingYear] = useState(String(currentYear));
  const [customYear, setCustomYear] = useState("");
  const [offeringTerm, setOfferingTerm] = useState("");
  const [groupValue, setGroupValue] = useState("1");
  const [customGroup, setCustomGroup] = useState("");

  const [enrollmentMode, setEnrollmentMode] = useState("now");
  const [selectedClassIds, setSelectedClassIds] = useState([]);
  const [classSearch, setClassSearch] = useState("");
  const [classMenuOpen, setClassMenuOpen] = useState(false);

  const [schedules, setSchedules] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [pendingImport, setPendingImport] = useState(null);
  const [uncertain, setUncertain] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (pendingImport || uncertain) return;

    setError("");
    setSubjectQuery("");
    setSelectedSubject(null);
    setSubjectDropdownOpen(false);
    setActiveSubjectIndex(0);
    setCustomSubjectName("");
    setCustomSubjectCode("");
    setGroupValue("1");
    setCustomGroup("");
    setEnrollmentMode(classes.length ? "now" : "later");
    setSelectedClassIds([]);
    setClassSearch("");
    setClassMenuOpen(false);
    setSchedules([]);

    let pref = "";
    let prefMajor = "cntt";
    try {
      pref = sessionStorage.getItem(preferenceKey) || "";
      prefMajor = sessionStorage.getItem(`${preferenceKey}:major`) || "cntt";
    } catch {
      // ignore storage errors
    }
    const [y, t] = pref.split(":");
    const validY = /^20\d{2}$/.test(y) && Number(y) <= 2098;
    setOfferingYear(validY ? (yearList.includes(Number(y)) ? y : "custom") : String(currentYear));
    setCustomYear(validY ? y : "");
    setOfferingTerm(["1", "2", "3"].includes(t) ? t : "1");
    setMajorId(prefMajor);

    let cancelled = false;
    setLoadingCatalog(true);
    api
      .get("/api/catalog")
      .then((data) => {
        if (!cancelled) {
          setCatalog(data);
          const hasMajor = data?.majors?.some((m) => m.id === prefMajor);
          if (!hasMajor && data?.majors?.length) {
            setMajorId(data.majors[0].id);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Không tải được danh mục môn.");
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, classes.length, currentYear, pendingImport, preferenceKey, uncertain, yearList]);

  const majorOptions = useMemo(() => {
    const list = catalog?.majors || [{ id: "cntt", name: "Công nghệ thông tin" }];
    return [...list.map((m) => ({ value: m.id, label: m.name })), { value: "all", label: "Tất cả ngành" }];
  }, [catalog]);

  const yearOptions = useMemo(
    () => [
      ...yearList.map((y) => ({ value: String(y), label: `${y}–${y + 1}` })),
      { value: "custom", label: "Năm học khác…" },
    ],
    [yearList]
  );

  const dayOptions = useMemo(() => DAYS.map((d) => ({ value: d, label: d })), []);
  const periodOptions = useMemo(() => PERIODS.map((p) => ({ value: p, label: `Tiết ${p}` })), []);

  const filteredSubjects = useMemo(() => {
    if (!catalog?.subjects) return [];
    const exactLabel =
      selectedSubject && selectedSubject !== "custom"
        ? `${selectedSubject.code} — ${selectedSubject.name}`
        : selectedSubject === "custom"
        ? "Môn chưa có trong danh mục"
        : "";
    const q = exactLabel && subjectQuery === exactLabel ? "" : foldText(subjectQuery);

    return catalog.subjects.filter((item) => {
      if (majorId !== "all" && !item.majorIds.includes(majorId)) return false;
      if (!q) return true;
      return foldText(`${item.code} ${item.name}`).includes(q);
    });
  }, [catalog, majorId, selectedSubject, subjectQuery]);

  const filteredClasses = useMemo(() => {
    const q = foldText(classSearch);
    return classes.filter((c) => !q || foldText(`${c.code} ${c.name}`).includes(q));
  }, [classes, classSearch]);

  const effectiveYear = offeringYear === "custom" ? customYear.trim() : offeringYear;
  const effectiveGroup = groupValue === "custom" ? Number(customGroup) : Number(groupValue);

  const draftPayload = useMemo(() => {
    let subj = null;
    if (selectedSubject === "custom") {
      const name = customSubjectName.trim();
      const code = customSubjectCode.trim();
      if (name && (!code || /^(?:\d{6}|\d{3}\.\d{2})$/.test(code))) {
        subj = { name, code };
      }
    } else if (selectedSubject) {
      subj = selectedSubject;
    }

    if (!subj) return null;
    if (!Number.isInteger(effectiveGroup) || effectiveGroup < 1 || effectiveGroup > 999) return null;
    if (!/^20\d{2}$/.test(effectiveYear) || Number(effectiveYear) > 2098) return null;
    if (!["1", "2", "3"].includes(offeringTerm)) return null;

    return {
      subjectName: subj.name,
      subjectCode: subj.code,
      name: `Nhóm ${String(effectiveGroup).padStart(2, "0")}`,
      semester: `Học kỳ ${offeringTerm} — Năm học ${effectiveYear}–${Number(effectiveYear) + 1}`,
    };
  }, [customSubjectCode, customSubjectName, effectiveGroup, effectiveYear, offeringTerm, selectedSubject]);

  const duplicateCourses = useMemo(() => {
    if (!draftPayload) return [];
    return courses.filter((c) => cungHocPhan(c, draftPayload));
  }, [courses, draftPayload]);

  function rememberPeriod(y, t) {
    if (/^20\d{2}$/.test(y) && Number(y) <= 2098 && ["1", "2", "3"].includes(t)) {
      try {
        sessionStorage.setItem(preferenceKey, `${y}:${t}`);
      } catch {
        // ignore
      }
    }
  }

  function selectSubject(item) {
    setSelectedSubject(item);
    setSubjectQuery(
      item === "custom" ? "Môn chưa có trong danh mục" : `${item.code} — ${item.name}`
    );
    setSubjectDropdownOpen(false);
  }

  async function runPendingImport(job) {
    const failed = [];
    let remaining = [...job.remaining];
    let added = job.added;
    let skipped = job.skipped;
    const empty = [...job.empty];

    for (const classId of job.remaining) {
      try {
        const res = await api.post(`${coursePath(job.id)}/students/import`, {
          studentClassId: classId,
        });
        remaining = remaining.filter((id) => id !== classId);
        added += res.addedCount;
        skipped += res.skippedCount;
        if (!res.totalStudents) empty.push(job.classNames.get(classId));
      } catch (err) {
        failed.push(`${job.classNames.get(classId)}: ${err.message}`);
      }
    }

    if (failed.length) {
      setPendingImport({ ...job, remaining, added, skipped, empty });
      setError(
        `Học phần đã tạo thành công. Còn ${remaining.length} lớp chưa thêm xong:\n${failed.join(
          "\n"
        )}\nBấm "Thử lại thêm sinh viên" để tiếp tục.`
      );
      return;
    }

    await onReloadCourses();
    const notice =
      job.totalClasses > 0
        ? `Đã tạo học phần, thêm ${added} sinh viên; bỏ qua ${skipped} người đã có.${
            empty.length ? ` Lớp chưa có sinh viên đang hoạt động: ${empty.join(", ")}.` : ""
          }`
        : "Đã tạo học phần. Bạn có thể thêm sinh viên sau.";
    setPendingImport(null);
    onClose();
    onOpenCourse(job.id, "students", notice);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting || pendingImport || uncertain) return;
    setError("");

    let subjectObj;
    if (selectedSubject === "custom") {
      const name = customSubjectName.trim();
      const code = customSubjectCode.trim();
      if (!name || name.length > 150) {
        setError("Nhập tên môn học.");
        return;
      }
      if (code && !/^(?:\d{6}|\d{3}\.\d{2})$/.test(code)) {
        setError("Mã môn gồm 6 chữ số hoặc dạng 191.00.");
        return;
      }
      subjectObj = { name, code };
    } else {
      if (!selectedSubject || subjectQuery !== `${selectedSubject.code} — ${selectedSubject.name}`) {
        setError("Chọn một môn học trong danh sách gợi ý.");
        return;
      }
      subjectObj = selectedSubject;
    }

    if (!/^20\d{2}$/.test(effectiveYear) || Number(effectiveYear) > 2098) {
      setError("Nhập năm bắt đầu từ 2000 đến 2098.");
      return;
    }
    if (!["1", "2", "3"].includes(offeringTerm)) {
      setError("Chọn học kỳ mở lớp.");
      return;
    }
    if (!Number.isInteger(effectiveGroup) || effectiveGroup < 1 || effectiveGroup > 999) {
      setError("Nhập số nhóm từ 1 đến 999.");
      return;
    }
    if (enrollmentMode === "now" && selectedClassIds.length === 0) {
      setClassMenuOpen(true);
      setError("Chọn ít nhất một lớp sinh viên hoặc chọn Thêm sau.");
      return;
    }

    const scheduleNotes = [];
    for (const row of schedules) {
      const start = Number(row.start);
      const end = Number(row.end);
      if (end < start) {
        setError("Tiết kết thúc phải bằng hoặc lớn hơn tiết bắt đầu.");
        return;
      }
      scheduleNotes.push(`${row.day}, tiết ${start}–${end}`);
    }
    const scheduleNote = scheduleNotes.join("; ");
    if (scheduleNote.length > 200) {
      setError("Lịch học vượt quá 200 ký tự.");
      return;
    }

    if (duplicateCourses.length > 0) {
      setError("Học phần này đã tồn tại. Hãy vào học phần đã có hoặc chọn nhóm/học kỳ khác.");
      return;
    }

    const payload = {
      subjectName: subjectObj.name,
      subjectCode: subjectObj.code,
      name: `Nhóm ${String(effectiveGroup).padStart(2, "0")}`,
      semester: `Học kỳ ${offeringTerm} — Năm học ${effectiveYear}–${Number(effectiveYear) + 1}`,
      scheduleNote,
    };

    const classIds = enrollmentMode === "now" ? selectedClassIds : [];
    const classNamesMap = new Map(
      classes.filter((c) => classIds.includes(c.id)).map((c) => [c.id, c.code])
    );

    setSubmitting(true);
    try {
      const created = await api.post("/api/course-sections", payload);
      const job = {
        id: created.courseSection.id,
        remaining: [...classIds],
        totalClasses: classIds.length,
        added: 0,
        skipped: 0,
        empty: [],
        classNames: classNamesMap,
      };
      setPendingImport(job);
      await runPendingImport(job);
    } catch (err) {
      if (err.status === 409) {
        await onReloadCourses().catch(() => {});
        setError(err.message);
      } else if (!err.status || err.status >= 500) {
        setUncertain(true);
        setError(
          `Chưa xác nhận được kết quả tạo học phần. Hãy kiểm tra danh sách trước khi tạo lại để tránh trùng. ${
            err.message || ""
          }`
        );
      } else {
        setError(err.message || "Không tạo được lớp học phần.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const locked = submitting || Boolean(pendingImport) || uncertain || loadingCatalog;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) {
          setPendingImport(null);
          setUncertain(false);
          onClose();
        }
      }}
      icon={BookPlus}
      title="Tạo lớp học phần"
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <fieldset disabled={locked} className="space-y-4 disabled:opacity-70">
          {/* Ngành đào tạo */}
          <CustomSelect
            label="Ngành đào tạo"
            value={majorId}
            options={majorOptions}
            placeholder="Chọn ngành đào tạo"
            disabled={locked}
            onChange={(nextMajor) => {
              setMajorId(nextMajor);
              try {
                sessionStorage.setItem(`${preferenceKey}:major`, nextMajor);
              } catch {
                // ignore
              }
              if (
                selectedSubject &&
                selectedSubject !== "custom" &&
                nextMajor !== "all" &&
                !selectedSubject.majorIds.includes(nextMajor)
              ) {
                setSelectedSubject(null);
                setSubjectQuery("");
              }
            }}
          />

          {/* Môn học */}
          <div className="relative">
            <label
              htmlFor="subject-autocomplete"
              className="mb-1.5 block text-xs font-semibold text-[#4e647b]"
            >
              Môn học
            </label>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
              <input
                id="subject-autocomplete"
                type="text"
                role="combobox"
                aria-expanded={subjectDropdownOpen}
                aria-autocomplete="list"
                autoComplete="off"
                value={subjectQuery}
                onFocus={() => setSubjectDropdownOpen(true)}
                onBlur={() => setTimeout(() => setSubjectDropdownOpen(false), 160)}
                onChange={(e) => {
                  setSelectedSubject(null);
                  setSubjectQuery(e.target.value);
                  setActiveSubjectIndex(0);
                  setSubjectDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  const total = filteredSubjects.length + 1; // + custom option
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSubjectDropdownOpen(true);
                    setActiveSubjectIndex((prev) => (prev + 1) % total);
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSubjectDropdownOpen(true);
                    setActiveSubjectIndex((prev) => (prev - 1 + total) % total);
                  } else if (e.key === "Enter" && subjectDropdownOpen) {
                    e.preventDefault();
                    const picked =
                      activeSubjectIndex < filteredSubjects.length
                        ? filteredSubjects[activeSubjectIndex]
                        : "custom";
                    selectSubject(picked);
                  } else if (e.key === "Escape" && subjectDropdownOpen) {
                    e.preventDefault();
                    e.stopPropagation();
                    setSubjectDropdownOpen(false);
                  }
                }}
                placeholder="Tìm tên hoặc mã môn (vd: Lập trình Web, 220105)..."
                className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-9 text-sm text-[#152a42] outline-none placeholder:text-[#627387] focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
              />
              {subjectQuery ? (
                <button
                  type="button"
                  aria-label="Xóa môn đang chọn"
                  onClick={() => {
                    setSelectedSubject(null);
                    setSubjectQuery("");
                    setSubjectDropdownOpen(true);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#4e647b] hover:bg-slate-100 hover:text-[#152a42]"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>

            {subjectDropdownOpen && catalog ? (
              <div className="absolute left-0 right-0 z-40 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[#dce5ee] bg-white p-1.5 shadow-lg">
                {filteredSubjects.length === 0 ? (
                  <p className="px-3 py-2.5 text-xs text-[#4e647b]">
                    Không tìm thấy môn phù hợp. Bạn có thể thêm môn chưa có trong danh mục bên dưới.
                  </p>
                ) : (
                  filteredSubjects.map((item, idx) => {
                    const isFocused = idx === activeSubjectIndex;
                    const isChosen =
                      selectedSubject &&
                      selectedSubject !== "custom" &&
                      selectedSubject.code === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => selectSubject(item)}
                        className={`flex min-h-[40px] w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition ${
                          isChosen || isFocused
                            ? "bg-[#e9f2fc] text-[#073f77]"
                            : "text-[#152a42] hover:bg-[#f4f7fb]"
                        }`}
                      >
                        <span className="font-semibold">{item.name}</span>
                        <span className="shrink-0 rounded-md bg-[#eef4fb] px-2 py-0.5 text-xs font-semibold tabular-nums text-[#002855]">
                          {item.code}
                        </span>
                      </button>
                    );
                  })
                )}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectSubject("custom")}
                  className={`mt-1 flex min-h-[40px] w-full items-center gap-1.5 rounded-lg border-t border-[#dce5ee] px-3 py-2 text-left text-sm font-semibold text-[#0759a2] transition hover:bg-[#e9f2fc] ${
                    activeSubjectIndex === filteredSubjects.length ? "bg-[#e9f2fc]" : ""
                  }`}
                >
                  <Plus className="h-4 w-4" />
                  <span>Môn chưa có trong danh mục…</span>
                </button>
              </div>
            ) : null}
          </div>

          {selectedSubject === "custom" ? (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#dce5ee] bg-[#f4f7fb] p-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#152a42]">
                  Tên môn chưa có trong danh mục
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={customSubjectName}
                  onChange={(e) => setCustomSubjectName(e.target.value)}
                  placeholder="Nhập tên môn học"
                  className="min-h-[40px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 text-sm outline-none focus:border-[#0759a2]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#152a42]">
                  Mã môn (nếu có)
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={customSubjectCode}
                  onChange={(e) => setCustomSubjectCode(e.target.value)}
                  placeholder="000002 hoặc 191.00"
                  className="min-h-[40px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 text-sm outline-none focus:border-[#0759a2]"
                />
              </div>
            </div>
          ) : null}

          {/* Năm học, Học kỳ (3 học kỳ chuẩn TTSV), Nhóm */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <CustomSelect
              label="Năm học"
              value={offeringYear}
              options={yearOptions}
              disabled={locked}
              onChange={(val) => {
                setOfferingYear(val);
                if (val !== "custom") rememberPeriod(val, offeringTerm);
              }}
            />

            <CustomSelect
              label="Học kỳ"
              value={offeringTerm}
              options={TERM_OPTIONS}
              placeholder="Chọn học kỳ"
              disabled={locked}
              onChange={(val) => {
                setOfferingTerm(val);
                rememberPeriod(effectiveYear, val);
              }}
            />

            <CustomSelect
              label="Nhóm"
              value={groupValue}
              options={GROUP_OPTIONS}
              disabled={locked}
              onChange={setGroupValue}
            />
          </div>

          {offeringYear === "custom" || groupValue === "custom" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {offeringYear === "custom" ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#152a42]">
                    Năm bắt đầu (2000–2098)
                  </label>
                  <input
                    type="number"
                    min={2000}
                    max={2098}
                    value={customYear}
                    onChange={(e) => {
                      setCustomYear(e.target.value);
                      rememberPeriod(e.target.value, offeringTerm);
                    }}
                    placeholder="Ví dụ: 2026"
                    className="min-h-[40px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 text-sm outline-none focus:border-[#0759a2]"
                  />
                </div>
              ) : null}
              {groupValue === "custom" ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#152a42]">
                    Số nhóm khác (1–999)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={customGroup}
                    onChange={(e) => setCustomGroup(e.target.value)}
                    placeholder="Ví dụ: 12"
                    className="min-h-[40px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 text-sm outline-none focus:border-[#0759a2]"
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Sinh viên tham gia */}
          <div className="space-y-2.5 rounded-xl border border-[#dce5ee] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#152a42]">Sinh viên tham gia</span>
              <div className="inline-flex gap-1.5 rounded-lg border border-[#dce5ee] bg-[#f4f7fb] p-1">
                <button
                  type="button"
                  aria-pressed={enrollmentMode === "now"}
                  onClick={() => setEnrollmentMode("now")}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition ${
                    enrollmentMode === "now"
                      ? "bg-white text-[#073f77] shadow-xs ring-1 ring-[#b8d0e8]"
                      : "text-[#4e647b] hover:text-[#152a42]"
                  }`}
                >
                  Chọn theo lớp
                </button>
                <button
                  type="button"
                  aria-pressed={enrollmentMode === "later"}
                  onClick={() => setEnrollmentMode("later")}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition ${
                    enrollmentMode === "later"
                      ? "bg-white text-[#073f77] shadow-xs ring-1 ring-[#b8d0e8]"
                      : "text-[#4e647b] hover:text-[#152a42]"
                  }`}
                >
                  Thêm sau
                </button>
              </div>
            </div>

            {enrollmentMode === "now" ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setClassMenuOpen((v) => !v)}
                  className="flex min-h-[42px] w-full items-center justify-between rounded-[9px] border border-[#c6d4e4] bg-white px-3 text-sm font-semibold text-[#152a42] hover:border-[#9fb6cf]"
                >
                  <span>
                    {selectedClassIds.length > 0
                      ? `Đã chọn ${selectedClassIds.length} lớp sinh viên`
                      : "Chọn lớp sinh viên"}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#4e647b] transition ${classMenuOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {classMenuOpen ? (
                  <div className="space-y-2 rounded-xl border border-[#dce5ee] bg-[#f4f7fb] p-3">
                    <input
                      type="search"
                      value={classSearch}
                      onChange={(e) => setClassSearch(e.target.value)}
                      placeholder="Tìm mã hoặc tên lớp sinh viên..."
                      className="min-h-[38px] w-full rounded-[9px] border border-[#c6d4e4] bg-white px-3 text-sm outline-none focus:border-[#0759a2]"
                    />
                    <div className="max-h-44 space-y-1 overflow-y-auto">
                      {filteredClasses.length === 0 ? (
                        <p className="py-2 text-center text-xs text-[#4e647b]">
                          {classes.length
                            ? "Không có lớp phù hợp tìm kiếm."
                            : "Chưa có lớp sinh viên. Chọn Thêm sau hoặc nhờ ADMIN tạo lớp."}
                        </p>
                      ) : (
                        filteredClasses.map((cls) => {
                          const checked = selectedClassIds.includes(cls.id);
                          return (
                            <label
                              key={cls.id}
                              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-white"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedClassIds((prev) =>
                                    checked
                                      ? prev.filter((id) => id !== cls.id)
                                      : [...prev, cls.id]
                                  )
                                }
                              />
                              <span className="font-semibold text-[#152a42]">{cls.code}</span>
                              {cls.name !== cls.code ? (
                                <span className="truncate text-xs text-[#4e647b]">{cls.name}</span>
                              ) : null}
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : null}

                {selectedClassIds.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {classes
                      .filter((c) => selectedClassIds.includes(c.id))
                      .map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            setSelectedClassIds((prev) => prev.filter((id) => id !== c.id))
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-[#e9f2fc] px-2.5 py-1 text-xs font-semibold text-[#073f77] hover:bg-[#d7e7f9]"
                        >
                          <span>{c.code}</span>
                          <X className="h-3 w-3" />
                        </button>
                      ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Lịch học */}
          <details className="rounded-xl border border-[#dce5ee] p-3.5">
            <summary className="cursor-pointer text-sm font-semibold text-[#152a42]">
              Thêm lịch học (tùy chọn)
            </summary>
            <div className="mt-3 space-y-2.5">
              {schedules.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-[1.2fr_1fr_1fr_auto]"
                >
                  <CustomSelect
                    compact
                    value={row.day}
                    options={dayOptions}
                    onChange={(val) =>
                      setSchedules((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, day: val } : item))
                      )
                    }
                  />
                  <CustomSelect
                    compact
                    value={row.start}
                    options={periodOptions}
                    onChange={(val) =>
                      setSchedules((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, start: val } : item))
                      )
                    }
                  />
                  <CustomSelect
                    compact
                    value={row.end}
                    options={periodOptions}
                    onChange={(val) =>
                      setSchedules((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, end: val } : item))
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setSchedules((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Xóa lịch"
                    className="inline-flex min-h-[38px] items-center justify-center rounded-[9px] border border-[#c6d4e4] px-2.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {schedules.length < 5 ? (
                <button
                  type="button"
                  onClick={() =>
                    setSchedules((prev) => [...prev, { day: "Thứ 2", start: "1", end: "3" }])
                  }
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[9px] border border-[#c6d4e4] bg-white px-3 py-1.5 text-xs font-semibold text-[#152a42] hover:bg-[#edf4fb]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Thêm lịch học</span>
                </button>
              ) : null}
            </div>
          </details>
        </fieldset>

        {duplicateCourses.length > 0 ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="space-y-2">
                <p className="font-semibold">
                  Học phần này đã có. Chọn nhóm hoặc học kỳ khác nếu cần.
                </p>
                <div className="flex flex-wrap gap-2">
                  {duplicateCourses.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCourse(c.id, "students");
                      }}
                      className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Vào học phần · {c.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        <Alert tone="error" message={error} onDismiss={() => setError("")} />

        <div className="flex flex-wrap justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setPendingImport(null);
              setUncertain(false);
              onClose();
            }}
            className="min-h-[42px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] hover:bg-slate-50"
          >
            Hủy
          </button>

          {pendingImport ? (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void runPendingImport(pendingImport)}
                className="min-h-[42px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064985]"
              >
                Thử lại thêm sinh viên
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  await onReloadCourses();
                  const id = pendingImport.id;
                  setPendingImport(null);
                  onClose();
                  onOpenCourse(id, "students");
                }}
                className="min-h-[42px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42]"
              >
                Vào học phần đã tạo
              </button>
            </>
          ) : uncertain ? (
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                await onReloadCourses();
                setUncertain(false);
                onClose();
              }}
              className="min-h-[42px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white"
            >
              Kiểm tra danh sách học phần
            </button>
          ) : (
            <button
              type="submit"
              disabled={locked || duplicateCourses.length > 0}
              className="min-h-[42px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#064985] disabled:opacity-50"
            >
              {submitting ? "Đang tạo..." : "Tạo lớp học phần"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
