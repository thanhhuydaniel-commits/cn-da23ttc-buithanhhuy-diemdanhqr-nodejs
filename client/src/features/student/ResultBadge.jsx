import { RESULT_META } from "./studentUtils";

export function ResultBadge({ result }) {
  const meta = RESULT_META[result] || RESULT_META.NOT_RECORDED;
  return (
    <span
      className={`inline-flex w-fit max-w-full items-center gap-1.5 rounded-md px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
