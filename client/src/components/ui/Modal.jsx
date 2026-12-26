import { useEffect } from "react";
import { X } from "lucide-react";

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon: Icon,
  maxWidth = "max-w-lg",
  children,
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#002855]/45 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-[#dce5ee] bg-white shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#dce5ee] bg-[#f8fbff] px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            {Icon ? (
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e9f2fc] text-[#0759a2]"
                aria-hidden="true"
              >
                <Icon className="h-5 w-5" />
              </div>
            ) : null}
            <div className="min-w-0">
              <h2 className="text-base font-bold tracking-tight text-[#002855] sm:text-[17px]">
                {title}
              </h2>
              {subtitle ? (
                <p className="mt-0.5 text-xs leading-relaxed text-[#4e647b] sm:text-sm">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-[#4e647b] transition hover:bg-[#e9f2fc] hover:text-[#002855]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">{children}</div>
      </div>
    </div>
  );
}
