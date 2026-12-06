import type { Currency, Locale } from '../types/wealth';
import { BookmarkIcon, FileTextIcon, PrinterIcon, ZenithLogoIcon } from './Icons';

interface HeaderProps {
  locale: Locale;
  currency: Currency;
  savedPlansCount: number;
  onLocaleChange: (locale: Locale) => void;
  onCurrencyChange: (currency: Currency) => void;
  onOpenDocs: () => void;
  onPrefetchDocs?: () => void;
  onOpenSavedPlans: () => void;
  onPrintBlueprint: () => void;
  onNavigateSection: (sectionId: string) => void;
  onToggleShortcuts: () => void;
}

export function Header({
  locale,
  currency,
  savedPlansCount,
  onLocaleChange,
  onCurrencyChange,
  onOpenDocs,
  onPrefetchDocs,
  onOpenSavedPlans,
  onPrintBlueprint,
  onNavigateSection,
  onToggleShortcuts,
}: HeaderProps) {
  const isVi = locale === 'vi';

  const navLinks = [
    { id: 'top', label: isVi ? '3D Zürich' : '3D Zurich' },
    { id: 'portfolio-optimizer', label: 'Markowitz' },
    { id: 'fire-simulator', label: 'FIRE' },
    { id: 'stress-test', label: isVi ? 'Khủng Hoảng' : 'Stress' },
    { id: 'estate-transfer', label: isVi ? 'Di Sản' : 'Estate' },
    { id: 'private-advisory', label: isVi ? 'Cố Vấn' : 'Advisory' },
  ];

  return (
    <header className="no-print sticky top-0 z-40 h-[52px] border-b border-[var(--zw-border)] bg-[var(--zw-surface)]">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-4">
        {/* Brand Lockup */}
        <div className="flex min-w-0 items-center gap-3">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onNavigateSection('top');
            }}
            className="flex shrink-0 items-center gap-2 focus:outline-none"
            aria-label="Zenith Wealth Zurich Bahnhofstrasse"
          >
            <ZenithLogoIcon className="h-8 w-8 shrink-0" />
            <div className="leading-tight">
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="font-editorial text-base font-bold tracking-[0.06em] text-[var(--zw-ink)] sm:text-lg">
                  ZENITH<span className="hidden sm:inline"> WEALTH</span>
                </span>
                <span className="font-mono-tabular hidden rounded-full border border-[var(--zw-gold)]/45 bg-[var(--zw-gold-soft)] px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[var(--zw-gold)] md:inline-block">
                  ZÜRICH
                </span>
              </div>
            </div>
          </a>

          {/* Compact Desktop Section Rail (anchors only — zero false auto-discovery button hits) */}
          <nav
            aria-label="Workspace Sections"
            className="hidden items-center gap-1 xl:flex"
          >
            {navLinks.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateSection(item.id);
                }}
                className="whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--zw-ink-muted)] transition-colors hover:bg-[var(--zw-surface-elevated)] hover:text-[var(--zw-ink)]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        {/* Right Utility Cluster (Zero Ellipsis, Zero Backdrop-Blur) */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Currency Toggle */}
          <div
            className="inline-flex rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] p-0.5"
            role="group"
            aria-label="Currency toggle"
          >
            <button
              type="button"
              onClick={() => onCurrencyChange('VND')}
              data-testid="currency-vnd"
              className={`font-mono-tabular cursor-pointer whitespace-nowrap rounded-md px-2 py-1 text-[10.5px] font-bold transition-colors ${
                currency === 'VND'
                  ? 'bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
                  : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
              }`}
            >
              VNĐ
            </button>
            <button
              type="button"
              onClick={() => onCurrencyChange('USD')}
              data-testid="currency-usd"
              className={`font-mono-tabular cursor-pointer whitespace-nowrap rounded-md px-2 py-1 text-[10.5px] font-bold transition-colors ${
                currency === 'USD'
                  ? 'bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
                  : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
              }`}
            >
              USD
            </button>
          </div>

          {/* Locale Toggle */}
          <div
            className="inline-flex rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] p-0.5"
            role="group"
            aria-label="Language toggle"
          >
            <button
              type="button"
              onClick={() => onLocaleChange('vi')}
              data-testid="locale-vi"
              className={`font-mono-tabular cursor-pointer whitespace-nowrap rounded-md px-2 py-1 text-[10.5px] font-bold transition-colors ${
                locale === 'vi'
                  ? 'bg-[var(--zw-ink)] text-[var(--zw-surface)]'
                  : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
              }`}
            >
              VI
            </button>
            <button
              type="button"
              onClick={() => onLocaleChange('en')}
              data-testid="locale-en"
              className={`font-mono-tabular cursor-pointer whitespace-nowrap rounded-md px-2 py-1 text-[10.5px] font-bold transition-colors ${
                locale === 'en'
                  ? 'bg-[var(--zw-ink)] text-[var(--zw-surface)]'
                  : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
              }`}
            >
              EN
            </button>
          </div>

          {/* Project Docs & Engineering Dossier Launcher (Docked in Masthead — Zero HUD Overlap) */}
          <button
            type="button"
            onClick={onOpenDocs}
            onMouseEnter={onPrefetchDocs}
            onFocus={onPrefetchDocs}
            data-testid="project-docs-launcher"
            aria-label={isVi ? 'Mở Tài Liệu Kỹ Thuật Dự Án' : 'Open Project Documentation & Tech Dossier'}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--zw-gold)]/70 bg-[var(--zw-gold-soft)] px-2 sm:px-2.5 text-[11px] font-bold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)] hover:bg-[var(--zw-forest)] hover:text-[var(--zw-forest-ink)]"
          >
            <FileTextIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-gold)]" />
            <span className="hidden sm:inline">{isVi ? 'Tài Liệu' : 'Docs & Tech'}</span>
          </button>

          {/* Client Profiles */}
          <button
            type="button"
            onClick={onOpenSavedPlans}
            data-testid="open-saved-plans-btn"
            aria-label={isVi ? 'Hồ sơ đã lưu' : 'Client Profiles'}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 text-[11px] font-semibold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)]"
          >
            <BookmarkIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-gold)]" />
            <span className="hidden sm:inline">{isVi ? 'Hồ Sơ' : 'Profiles'}</span>
            <span className="font-mono-tabular rounded-full bg-[var(--zw-gold-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--zw-gold)]">
              {savedPlansCount}
            </span>
          </button>

          {/* Print A4 Mandate */}
          <button
            type="button"
            onClick={onPrintBlueprint}
            data-testid="print-blueprint-btn"
            className="hidden h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--zw-forest)] px-2.5 text-[11px] font-semibold text-[var(--zw-forest-ink)] transition-colors hover:bg-[var(--zw-forest-hover)] md:inline-flex"
          >
            <PrinterIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{isVi ? 'Ủy Thác A4' : 'Mandate A4'}</span>
          </button>

          {/* Keyboard Shortcuts Dialog Trigger (Docked in Masthead — Zero Fixed Bottom Dock Overlap!) */}
          <button
            type="button"
            onClick={onToggleShortcuts}
            data-testid="studio-shortcut-pill"
            aria-label={isVi ? 'Phím tắt (?)' : 'Keyboard Shortcuts (?)'}
            className="font-mono-tabular hidden h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] text-xs font-bold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)] sm:inline-flex"
          >
            ?
          </button>
        </div>
      </div>
    </header>
  );
}
