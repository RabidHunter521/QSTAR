import type { ReactNode } from "react";

// Colour-coded status pill. The caller passes the visible Malay label as
// children (labels differ between pages -- e.g. "Dipulangkan" on Semakan
// vs "Dikembalikan" on the Peneraju list -- and e2e tests select on that
// text, so this component never owns the wording, only the colour).

const STATUS_VARIANTS: Record<string, string> = {
  draft: "chip-draft",
  submitted: "chip-info",
  returned: "chip-warn",
  approved: "chip-ok",
  locked: "chip-solid",
  published: "chip-solid",
};

export function StatusChip({ status, children }: { status: string; children: ReactNode }) {
  const variant = STATUS_VARIANTS[status] ?? "chip-draft";
  return <span className={`chip ${variant}`}>{children}</span>;
}
