import type { CopyDictionary } from '../i18n/translations';
import type { AdvisoryTier, Currency, Locale } from '../types/wealth';
import { ADVISORY_TIERS } from '../data/advisory';
import { formatCurrency } from '../engines/format';
import { CheckIcon, QrCodeIcon, ShieldCheckIcon } from './Icons';

interface AdvisorySectionProps {
  t: CopyDictionary;
  locale: Locale;
  currency: Currency;
  onSelectTier: (tier: AdvisoryTier) => void;
}

export function AdvisorySection({ t, locale, currency, onSelectTier }: AdvisorySectionProps) {
  return (
    <section
      id="private-advisory"
      className="scroll-mt-20 border-b border-[var(--zw-border)] bg-[var(--zw-surface)]/45 py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono-tabular text-[11px] font-semibold tracking-[0.16em] text-[var(--zw-gold)]">
            {t.advisoryTag}
          </p>
          <h2 className="font-editorial mt-1.5 text-3xl font-semibold tracking-tight text-[var(--zw-ink)] sm:text-4xl">
            {t.advisoryTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--zw-ink-muted)]">
            {t.advisoryDesc}
          </p>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          {ADVISORY_TIERS.map((tier) => (
            <article
              key={tier.id}
              className={`zw-card relative flex flex-col justify-between overflow-hidden rounded-2xl p-5 sm:p-6 transition-all ${
                tier.highlighted
                  ? 'border-[var(--zw-forest)] ring-1 ring-[var(--zw-forest)]/20'
                  : 'hover:border-[var(--zw-border-strong)]'
              }`}
            >
              {tier.highlighted && (
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[var(--zw-forest)] via-[var(--zw-gold)] to-[var(--zw-forest)]"
                />
              )}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono-tabular text-[10px] font-bold tracking-wider ${
                      tier.highlighted
                        ? 'bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
                        : 'border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] text-[var(--zw-gold)]'
                    }`}
                  >
                    {tier.badge[locale]}
                  </span>
                  <span className="font-mono-tabular text-[10px] font-medium text-[var(--zw-ink-muted)]">
                    {tier.code}
                  </span>
                </div>

                <h3 className="font-editorial mt-4 text-2xl font-semibold text-[var(--zw-ink)]">{tier.name[locale]}</h3>
                <p className="mt-1 font-mono-tabular text-xs text-[var(--zw-ink-muted)]">
                  {tier.aumRange[locale]}
                </p>

                <div className="mt-5 border-y border-[var(--zw-border)] py-4">
                  <div className="font-mono-tabular text-2xl font-bold text-[var(--zw-ink)] sm:text-[26px]">
                    {formatCurrency(tier.feeVnd, currency, locale)}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--zw-ink-muted)]">
                    {tier.cadence[locale]}
                  </div>
                </div>

                <ul className="mt-5 space-y-3">
                  {tier.deliverables.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--zw-ink-muted)]">
                      <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--zw-emerald)]" />
                      <span>{item[locale]}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-2">
                <button
                  type="button"
                  data-testid={`book-${tier.id}`}
                  onClick={() => onSelectTier(tier)}
                  className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold tracking-wide transition-colors ${
                    tier.highlighted
                      ? 'bg-[var(--zw-forest)] text-[var(--zw-forest-ink)] hover:bg-[var(--zw-forest-hover)]'
                      : 'border border-[var(--zw-gold)]/55 bg-[var(--zw-gold-soft)] text-[var(--zw-gold)] hover:bg-[var(--zw-gold)] hover:text-white'
                  }`}
                >
                  <QrCodeIcon className="h-4 w-4" />
                  <span>{t.bookMandateBtn}</span>
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Institutional Custody & MBBank VietQR Assurance Strip */}
        <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)]/80 px-4 py-3.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5 text-xs text-[var(--zw-ink-muted)]">
            <ShieldCheckIcon className="h-4 w-4 shrink-0 text-[#10b981]" />
            <span>
              {locale === 'vi'
                ? 'Hỗ trợ quyết toán trực tiếp chuẩn NAPAS 247 VietQR qua MBBank (BIN 970422 · TRUONG VAN TINH) · Xuất Private Wealth Mandate PDF A4 tức thì.'
                : 'Direct NAPAS 247 VietQR onboarding settlement via MBBank (BIN 970422 · TRUONG VAN TINH) · Instant printable A4 Private Wealth Mandate PDF.'}
            </span>
          </div>
          <span className="shrink-0 font-mono-tabular text-[11px] font-semibold text-[var(--zw-gold)]">
            MBBANK · 970422 · 0325456574
          </span>
        </div>
      </div>
    </section>
  );
}
