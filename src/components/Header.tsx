import type { CopyDictionary } from '../i18n/translations';
import type { Currency, Locale, Theme } from '../types/wealth';
import { BookmarkIcon, MoonIcon, PrinterIcon, SunIcon, ZenithLogoIcon } from './Icons';

interface HeaderProps {
  t: CopyDictionary;
  locale: Locale;
  currency: Currency;
  theme: Theme;
  savedPlansCount: number;
  onLocaleChange: (locale: Locale) => void;
  onCurrencyChange: (currency: Currency) => void;
  onThemeToggle: () => void;
  onOpenSavedPlans: () => void;
  onPrintBlueprint: () => void;
}

export function Header({
  t,
  locale,
  currency,
  theme,
  savedPlansCount,
  onLocaleChange,
  onCurrencyChange,
  onThemeToggle,
  onOpenSavedPlans,
  onPrintBlueprint,
}: HeaderProps) {
  const navItems = [
    { href: '#frontier-3d-stage', label: locale === 'vi' ? '3D Đường Biên' : '3D Frontier', highlight: true },
    { href: '#fire-simulator', label: t.navFire, highlight: false },
    { href: '#portfolio-optimizer', label: t.navPortfolio, highlight: false },
    { href: '#stress-test', label: t.navStress, highlight: false },
    { href: '#tax-goals', label: t.navTaxGoals, highlight: false },
    { href: '#tax-fx-lab', label: t.navFxLab, highlight: false },
    { href: '#estate-transfer', label: t.navEstate, highlight: false },
    { href: '#private-advisory', label: t.navAdvisory, highlight: false },
  ];

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[var(--zw-border)] bg-[var(--zw-surface)]/95 backdrop-blur-md">
      {/* Primary Swiss Private Bank Masthead */}
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        {/* Brand Lockup */}
        <a
          href="#top"
          className="flex shrink-0 items-center gap-2.5 focus:outline-none"
          aria-label="Zenith Wealth Private Banking"
        >
          <ZenithLogoIcon className="h-9 w-9 shrink-0" />
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-2 whitespace-nowrap">
              <span className="font-editorial text-lg font-bold tracking-[0.06em] text-[var(--zw-ink)] sm:hidden">
                ZENITH
              </span>
              <span className="font-editorial hidden whitespace-nowrap text-[19px] font-bold tracking-[0.08em] text-[var(--zw-ink)] sm:inline">
                ZENITH WEALTH
              </span>
              <span className="hidden whitespace-nowrap rounded-full border border-[var(--zw-gold)]/45 bg-[var(--zw-gold-soft)] px-2 py-0.5 font-mono-tabular text-[9.5px] font-bold tracking-[0.12em] text-[var(--zw-gold)] sm:inline-block">
                V5.0 PRIVATE
              </span>
            </div>
            <p className="hidden whitespace-nowrap font-mono-tabular text-[9.5px] tracking-[0.16em] text-[var(--zw-ink-muted)] sm:block">
              {t.brandSubtitle}
            </p>
          </div>
        </a>

        {/* Utility Control Cluster */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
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
              className={`cursor-pointer rounded-md px-2 py-1 font-mono-tabular text-[11px] font-semibold transition-colors ${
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
              className={`cursor-pointer rounded-md px-2 py-1 font-mono-tabular text-[11px] font-semibold transition-colors ${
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
              className={`cursor-pointer rounded-md px-2 py-1 font-mono-tabular text-[11px] font-semibold transition-colors ${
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
              className={`cursor-pointer rounded-md px-2 py-1 font-mono-tabular text-[11px] font-semibold transition-colors ${
                locale === 'en'
                  ? 'bg-[var(--zw-ink)] text-[var(--zw-surface)]'
                  : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
              }`}
            >
              EN
            </button>
          </div>

          {/* Dark Sovereign Vault / Swiss Alabaster Daylight Toggle */}
          <button
            type="button"
            onClick={onThemeToggle}
            data-testid="theme-toggle"
            aria-label={
              theme === 'dark'
                ? 'Switch to Swiss Alabaster Daylight'
                : 'Switch to Dark Sovereign Vault'
            }
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 text-[11px] font-semibold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]"
          >
            {theme === 'dark' ? (
              <SunIcon className="h-3.5 w-3.5 text-[var(--zw-gold)]" />
            ) : (
              <MoonIcon className="h-3.5 w-3.5 text-[var(--zw-forest)]" />
            )}
            <span className="hidden whitespace-nowrap lg:inline">
              {theme === 'dark'
                ? locale === 'vi'
                  ? 'Alabaster'
                  : 'Daylight'
                : locale === 'vi'
                  ? 'Dark Vault'
                  : 'Dark Vault'}
            </span>
          </button>

          {/* Saved Client Profiles */}
          <button
            type="button"
            onClick={onOpenSavedPlans}
            aria-label={t.navPlans}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 text-xs font-semibold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]"
          >
            <BookmarkIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-gold)]" />
            <span className="hidden whitespace-nowrap sm:inline">{t.navPlans}</span>
            <span className="rounded-full bg-[var(--zw-gold-soft)] px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[var(--zw-gold)]">
              {savedPlansCount}
            </span>
          </button>

          {/* Print A4 Mandate CTA */}
          <button
            type="button"
            onClick={onPrintBlueprint}
            data-testid="print-blueprint-btn"
            className="hidden shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--zw-forest)] px-3 py-1.5 text-xs font-semibold text-[var(--zw-forest-ink)] transition-colors hover:bg-[var(--zw-forest-hover)] md:inline-flex"
          >
            <PrinterIcon className="h-3.5 w-3.5" />
            <span>{t.printBlueprint}</span>
          </button>
        </div>
      </div>

      {/* Crisp Horizontal Workspace Navigation Pill Rail (Zero Cramped Wrapping) */}
      <div className="border-t border-[var(--zw-border)]/80 bg-[var(--zw-bg)]/90">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <nav
            className="flex items-center gap-1.5 overflow-x-auto py-1.5 sm:gap-2"
            aria-label="Primary Workspace Navigation"
          >
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wide transition-colors ${
                  item.highlight
                    ? 'border-[var(--zw-gold)]/55 bg-[var(--zw-gold-soft)] text-[var(--zw-gold)] hover:bg-[var(--zw-gold)] hover:text-white'
                    : 'border-transparent bg-[var(--zw-surface)]/80 text-[var(--zw-ink-muted)] hover:border-[var(--zw-border-strong)] hover:bg-[var(--zw-surface)] hover:text-[var(--zw-forest)] dark:hover:text-[var(--zw-gold)]'
                }`}
              >
                {item.highlight && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--zw-gold)]" />
                )}
                <span>{item.label}</span>
              </a>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
}
