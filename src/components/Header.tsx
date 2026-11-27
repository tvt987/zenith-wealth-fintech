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
  return (
    <header className="no-print sticky top-0 z-40 border-b border-[var(--zw-border)] bg-[var(--zw-bg)]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        {/* Brand Lockup */}
        <a
          href="#top"
          className="flex shrink-0 items-center gap-2.5 focus:outline-none"
          aria-label="Zenith Wealth Terminal"
        >
          <ZenithLogoIcon className="h-9 w-9 shrink-0" />
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="text-sm font-bold tracking-[0.14em] text-[var(--zw-ink)] sm:hidden">
                ZENITH
              </span>
              <span className="hidden whitespace-nowrap text-[14px] font-bold tracking-[0.12em] text-[var(--zw-ink)] sm:inline">
                ZENITH WEALTH
              </span>
              <span className="hidden whitespace-nowrap rounded border border-[#d4a853]/45 bg-[#d4a853]/14 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold tracking-wider text-[#d4a853] sm:inline-block">
                V3.0 PRO
              </span>
            </div>
            <p className="hidden whitespace-nowrap font-mono-tabular text-[10px] tracking-[0.14em] text-[var(--zw-ink-muted)] sm:block">
              {t.brandSubtitle}
            </p>
          </div>
        </a>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-5 xl:flex" aria-label="Primary Navigation">
          <a
            href="#fire-simulator"
            className="whitespace-nowrap text-xs font-medium tracking-wide text-[var(--zw-ink-muted)] transition-colors hover:text-[var(--zw-ink)]"
          >
            {t.navFire}
          </a>
          <a
            href="#portfolio-optimizer"
            className="whitespace-nowrap text-xs font-medium tracking-wide text-[var(--zw-ink-muted)] transition-colors hover:text-[var(--zw-ink)]"
          >
            {t.navPortfolio}
          </a>
          <a
            href="#stress-test"
            className="whitespace-nowrap text-xs font-medium tracking-wide text-[var(--zw-ink-muted)] transition-colors hover:text-[var(--zw-ink)]"
          >
            {t.navStress}
          </a>
          <a
            href="#tax-goals"
            className="whitespace-nowrap text-xs font-medium tracking-wide text-[var(--zw-ink-muted)] transition-colors hover:text-[var(--zw-ink)]"
          >
            {t.navTaxGoals}
          </a>
          <a
            href="#tax-fx-lab"
            className="whitespace-nowrap text-xs font-medium tracking-wide text-[var(--zw-ink-muted)] transition-colors hover:text-[var(--zw-gold)]"
          >
            {t.navFxLab}
          </a>
          <a
            href="#private-advisory"
            className="whitespace-nowrap text-xs font-medium tracking-wide text-[var(--zw-ink-muted)] transition-colors hover:text-[var(--zw-ink)]"
          >
            {t.navAdvisory}
          </a>
          <button
            type="button"
            onClick={onOpenSavedPlans}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs font-medium tracking-wide text-[var(--zw-ink-muted)] transition-colors hover:text-[var(--zw-gold)]"
          >
            <BookmarkIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{t.navPlans}</span>
            <span className="rounded-full bg-[#d4a853]/18 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#d4a853]">
              {savedPlansCount}
            </span>
          </button>
        </nav>

        {/* Terminal Control Cluster */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Currency Toggle */}
          <div
            className="inline-flex rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface)] p-0.5"
            role="group"
            aria-label="Currency toggle"
          >
            <button
              type="button"
              onClick={() => onCurrencyChange('VND')}
              data-testid="currency-vnd"
              className={`cursor-pointer rounded-md px-2 py-1 font-mono-tabular text-[11px] font-semibold transition-colors ${
                currency === 'VND'
                  ? 'bg-[#d4a853] text-[#070a0f]'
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
                  ? 'bg-[#d4a853] text-[#070a0f]'
                  : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
              }`}
            >
              USD
            </button>
          </div>

          {/* Locale Toggle */}
          <div
            className="inline-flex rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface)] p-0.5"
            role="group"
            aria-label="Language toggle"
          >
            <button
              type="button"
              onClick={() => onLocaleChange('vi')}
              data-testid="locale-vi"
              className={`cursor-pointer rounded-md px-2 py-1 font-mono-tabular text-[11px] font-semibold transition-colors ${
                locale === 'vi'
                  ? 'bg-[var(--zw-ink)] text-[var(--zw-bg)]'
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
                  ? 'bg-[var(--zw-ink)] text-[var(--zw-bg)]'
                  : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
              }`}
            >
              EN
            </button>
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onThemeToggle}
            data-testid="theme-toggle"
            aria-label={theme === 'dark' ? 'Switch to Ivory Daylight' : 'Switch to Midnight Vault'}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface)] text-[var(--zw-ink-muted)] transition-colors hover:border-[#d4a853]/60 hover:text-[var(--zw-gold)]"
          >
            {theme === 'dark' ? <SunIcon className="h-4 w-4" /> : <MoonIcon className="h-4 w-4" />}
          </button>

          {/* Saved Plans Mobile/Compact Button */}
          <button
            type="button"
            onClick={onOpenSavedPlans}
            aria-label={t.navPlans}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface)] text-[var(--zw-ink-muted)] transition-colors hover:border-[#d4a853]/60 hover:text-[var(--zw-gold)] xl:hidden"
          >
            <BookmarkIcon className="h-4 w-4" />
          </button>

          {/* Print A4 Mandate Button */}
          <button
            type="button"
            onClick={onPrintBlueprint}
            data-testid="print-blueprint-btn"
            className="hidden shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#d4a853]/45 bg-[#d4a853]/12 px-3 py-1.5 text-xs font-semibold text-[#d4a853] transition-colors hover:bg-[#d4a853] hover:text-[#070a0f] md:inline-flex"
          >
            <PrinterIcon className="h-3.5 w-3.5" />
            <span>{t.printBlueprint}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
