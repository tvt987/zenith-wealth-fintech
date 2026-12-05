export interface StudioShortcutItem {
  keys: string;
  labelEn: string;
  labelVi: string;
}

interface StudioShortcutLegendProps {
  locale: 'en' | 'vi';
  open: boolean;
  onClose: () => void;
  items: readonly StudioShortcutItem[];
}

export function StudioShortcutLegend({
  locale,
  open,
  onClose,
  items,
}: StudioShortcutLegendProps) {
  if (!open) return null;
  const isVi = locale === 'vi';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Phím tắt điều khiển Studio' : 'Studio Keyboard Shortcuts'}
      data-testid="studio-shortcut-dialog"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#090D0C]/75 p-4"
    >
      <div className="zw-card w-[320px] max-w-[calc(100vw-24px)] rounded-xl border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] p-4 shadow-xl">
        <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[var(--zw-border)] pb-2">
          <span className="font-mono-tabular text-[10.5px] font-bold tracking-[0.14em] uppercase text-[var(--zw-forest)] dark:text-[var(--zw-gold)]">
            {isVi ? 'PHÍM TẮT ZÜRICH DESK' : 'ZURICH DESK SHORTCUTS'}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng bảng phím tắt' : 'Close shortcuts'}
            className="font-mono-tabular cursor-pointer rounded border border-[var(--zw-border-strong)] px-2 py-0.5 text-[10px] font-bold text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]"
          >
            ESC
          </button>
        </div>

        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {items.map((item) => (
            <li
              key={item.keys}
              className="flex items-center justify-between gap-2 text-xs text-[var(--zw-ink)]"
            >
              <span className="text-[var(--zw-ink-muted)]">
                {isVi ? item.labelVi : item.labelEn}
              </span>
              <kbd className="font-mono-tabular shrink-0 rounded border border-[var(--zw-border-strong)] bg-[var(--zw-surface-elevated)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--zw-ink)]">
                {item.keys}
              </kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
