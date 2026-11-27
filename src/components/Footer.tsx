import type { CopyDictionary } from '../i18n/translations';
import { TECHCOMBANK_CONFIG } from '../engines/vietqr';
import { ZenithLogoIcon } from './Icons';

interface FooterProps {
  t: CopyDictionary;
}

export function Footer({ t }: FooterProps) {
  return (
    <footer className="no-print bg-[var(--zw-bg)] py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 border-b border-[var(--zw-border)] pb-8 md:grid-cols-12">
          <div className="space-y-3 md:col-span-6">
            <div className="flex items-center gap-2.5">
              <ZenithLogoIcon className="h-8 w-8" />
              <div>
                <div className="text-sm font-bold tracking-[0.14em] text-[var(--zw-ink)]">
                  ZENITH WEALTH
                </div>
                <div className="font-mono-tabular text-[10px] tracking-[0.16em] text-[var(--zw-ink-muted)]">
                  {t.brandSubtitle}
                </div>
              </div>
            </div>
            <p className="max-w-lg text-xs leading-relaxed text-[var(--zw-ink-muted)]">
              {t.footerTagline}
            </p>
          </div>

          <div className="space-y-2 md:col-span-3">
            <div className="font-mono-tabular text-[10px] font-bold uppercase tracking-wider text-[var(--zw-gold)]">
              Private Desk Settlement
            </div>
            <div className="space-y-1 font-mono-tabular text-xs text-[var(--zw-ink-muted)]">
              <div>{`${TECHCOMBANK_CONFIG.bankName} · BIN ${TECHCOMBANK_CONFIG.bankBin}`}</div>
              <div className="font-semibold text-[var(--zw-ink)]">
                {TECHCOMBANK_CONFIG.accountNumber}
              </div>
              <div>{TECHCOMBANK_CONFIG.accountName}</div>
            </div>
          </div>

          <div className="space-y-2 md:col-span-3">
            <div className="font-mono-tabular text-[10px] font-bold uppercase tracking-wider text-[var(--zw-gold)]">
              Quantitative Desks
            </div>
            <div className="space-y-1 text-xs text-[var(--zw-ink-muted)]">
              <div>Ho Chi Minh City · District 1</div>
              <div>Singapore · Marina Bay Financial</div>
              <div className="font-mono-tabular text-[11px] text-[var(--zw-ink)]">
                tinhkun102@gmail.com
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col justify-between gap-2 text-[11px] text-[var(--zw-ink-muted)] sm:flex-row sm:items-center">
          <p className="max-w-2xl">{t.footerDisclaimer}</p>
          <span className="shrink-0 font-mono-tabular font-semibold text-[var(--zw-ink)]">
            {t.footerRights}
          </span>
        </div>
      </div>
    </footer>
  );
}
