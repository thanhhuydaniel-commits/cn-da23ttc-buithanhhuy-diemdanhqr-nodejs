import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

const TONES = {
  success: {
    wrap: "border-emerald-200 bg-emerald-50 text-emerald-900",
    Icon: CheckCircle2,
  },
  error: {
    wrap: "border-rose-200 bg-rose-50 text-rose-900",
    Icon: AlertCircle,
  },
  info: {
    wrap: "border-sky-200 bg-sky-50 text-sky-900",
    Icon: Info,
  },
};

export function Alert({ tone = "info", message, onDismiss, className = "" }) {
  if (!message) return null;
  const { wrap, Icon } = TONES[tone] || TONES.info;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm ${wrap} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1 leading-relaxed">{message}</p>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
          className="rounded p-0.5 opacity-60 transition hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
