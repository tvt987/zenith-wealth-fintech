export interface StudioShortcutItem {
  keys: string;
  labelEn: string;
  labelVi: string;
}

interface StudioShortcutLegendProps {
  locale: 'en' | 'vi';
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  items: readonly StudioShortcutItem[];
}

export function StudioShortcutLegend({
  locale,
  open,
  onToggle,
  onClose,
  items,
}: StudioShortcutLegendProps) {
  const isVi = locale === 'vi';

  return (
    <div className="no-print fixed bottom-3 left-3 z-40 flex max-w-[calc(100vw-24px)] flex-col items-start gap-2">
      {open && (
        <div
          role="dialog"
          aria-label={isVi ? 'Phím tắt điều khiển Studio' : 'Studio Keyboard Shortcuts'}
          data-testid="studio-shortcut-dialog"
          className="zw-card w-[280px] max-w-[calc(100vw-24px)] rounded-xl border border-[var(--zw-border-strong)] bg-[var(--zw-surface)]/96 p-3.5 shadow-xl backdrop-blur-md"
        >
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-[var(--zw-border)] pb-1.5">
            <span className="font-mono-tabular text-[10px] font-bold tracking-[0.14em] uppercase text-[var(--zw-forest)] dark:text-[var(--zw-gold)]">
              {isVi ? 'PHÍM TẮT STUDIO PRO' : 'STUDIO PRO SHORTCUTS'}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={isVi ? 'Đóng bảng phím tắt' : 'Close shortcuts'}
              className="font-mono-tabular cursor-pointer rounded border border-[var(--zw-border-strong)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--zw-ink-muted)] transition-colors hover:text-[var(--zw-ink)]"
            >
              ESC
            </button>
          </div>

          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {items.map((item) => (
              <li
                key={item.keys}
                className="flex items-center justify-between gap-2 text-[11px] text-[var(--zw-ink)]"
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
      )}

      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={isVi ? 'Mở bảng phím tắt Studio (?)' : 'Toggle Studio Shortcuts (?)'}
        data-testid="studio-shortcut-pill"
        className="font-mono-tabular inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--zw-border-strong)] bg-[var(--zw-surface)]/95 px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-[var(--zw-ink)] uppercase shadow-md backdrop-blur-md transition-all hover:border-[var(--zw-gold)]"
      >
        <kbd className="rounded-full bg-[var(--zw-forest)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--zw-forest-ink)]">
          ?
        </kbd>
        <span className="hidden sm:inline">
          {isVi ? 'PHÍM TẮT' : 'SHORTCUTS'}
        </span>
      </button>
    </div>
  );
}
