import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

function foldVietnamese(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function SearchableSelect({
  label,
  value,
  options = [],
  placeholder = "Chọn...",
  allowEmpty = true,
  searchable,
  searchPlaceholder = "Tìm kiếm...",
  disabled = false,
  onChange,
  labelClassName = "mb-1.5 block text-xs font-semibold text-[#4e647b]",
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);
  const labelId = useId();
  const buttonId = useId();

  const isSearchable = searchable ?? options.length > 6;

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }

    if (isSearchable) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }

    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSearchable, open]);

  const filteredOptions = useMemo(() => {
    if (!isSearchable || !query.trim()) return options;
    const q = foldVietnamese(query);
    return options.filter((opt) =>
      foldVietnamese(`${opt.label} ${opt.description || ""}`).includes(q)
    );
  }, [isSearchable, options, query]);

  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption ? selectedOption.label : placeholder;

  return (
    <div ref={containerRef} className="relative">
      {label ? (
        <span id={labelId} className={labelClassName}>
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
        onClick={() => setOpen((prev) => !prev)}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border bg-white px-3.5 py-2 text-left text-sm transition disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-65 sm:min-h-[42px] ${
          open
            ? "border-[#0288d1] ring-2 ring-[#0288d1]/20"
            : "border-[#c6d4e4] hover:border-[#9fb6cf]"
        }`}
      >
        <span className={`truncate ${selectedOption ? "font-semibold text-[#152a42]" : "text-[#4e647b]"}`}>
          {displayLabel}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#4e647b] transition-transform duration-150 ${
            open ? "rotate-180 text-[#0759a2]" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-[#dce5ee] bg-white shadow-lg">
          {isSearchable ? (
            <div className="border-b border-[#eef3f8] p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#4e647b]" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="min-h-[40px] w-full rounded-lg border border-[#c6d4e4] bg-[#f4f6f9] py-1.5 pl-8 pr-7 text-base text-[#152a42] outline-none placeholder:text-[#627387] focus:border-[#0288d1] focus:bg-white sm:min-h-[36px] sm:text-xs"
                />
                {query ? (
                  <button
                    type="button"
                    aria-label="Xóa từ khóa"
                    onClick={() => setQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#4e647b] hover:text-[#152a42]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <ul
            role="listbox"
            aria-labelledby={label ? labelId : undefined}
            className="max-h-60 overflow-y-auto p-1.5"
          >
            {allowEmpty && !query.trim() ? (
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={value === ""}
                  onClick={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-sm transition ${
                    value === ""
                      ? "bg-[#e9f2fc] font-semibold text-[#073f77]"
                      : "text-[#152a42] hover:bg-[#f4f7fb]"
                  }`}
                >
                  <span className="truncate">{placeholder}</span>
                  {value === "" ? <Check className="h-4 w-4 shrink-0 text-[#0759a2]" /> : null}
                </button>
              </li>
            ) : null}

            {filteredOptions.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-[#4e647b]">
                Không tìm thấy kết quả phù hợp.
              </li>
            ) : (
              filteredOptions.map((opt) => {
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
                      <span className="min-w-0">
                        <span className="block truncate">{opt.label}</span>
                        {opt.description ? (
                          <span className="block truncate text-xs font-normal text-[#4e647b]">
                            {opt.description}
                          </span>
                        ) : null}
                      </span>
                      {active ? <Check className="h-4 w-4 shrink-0 text-[#0759a2]" /> : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
