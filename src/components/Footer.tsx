import type { Locale } from '../types/wealth';
import { MBBANK_CONFIG } from '../engines/vietqr';
import { ZenithLogoIcon } from './Icons';

interface FooterProps {
  locale: Locale;
}

export function Footer({ locale }: FooterProps) {
  const isVi = locale === 'vi';

  return (
    <footer className="no-print border-t border-[var(--zw-border)] bg-[var(--zw-bg)] py-10 pb-14">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="grid gap-6 border-b border-[var(--zw-border)] pb-8 md:grid-cols-12">
          <div className="space-y-3 md:col-span-6">
            <div className="flex items-center gap-2.5">
              <ZenithLogoIcon className="h-8 w-8" />
              <div>
                <div className="font-editorial text-lg font-bold tracking-[0.08em] text-[var(--zw-ink)]">
                  ZENITH WEALTH
                </div>
                <div className="font-mono-tabular text-[10px] tracking-[0.16em] text-[var(--zw-ink-muted)]">
                  {isVi
                    ? 'ZÜRICH BAHNHOFSTRASSE · BÀN TƯ VẤN SÀI GÒN'
                    : 'ZÜRICH BAHNHOFSTRASSE · SAIGON PRIVATE DESK'}
                </div>
              </div>
            </div>
            <p className="max-w-lg text-xs leading-relaxed text-[var(--zw-ink-muted)]">
              {isVi
                ? 'Nền tảng Swiss Private Banking 3D WebGL2 & Quản trị Gia sản Định lượng Full-Stack bởi Trương Văn Tình · TVT Studio.'
                : 'Zurich Bahnhofstrasse 3D WebGL2 Private Banking & Quantitative Wealth Platform by Truong Van Tinh · TVT Studio.'}
            </p>
          </div>

          <div className="space-y-2 md:col-span-3">
            <div className="font-mono-tabular text-[10px] font-bold uppercase tracking-wider text-[var(--zw-gold)]">
              {isVi ? 'Thanh Toán VietQR Bàn Ủy Thác' : 'Private Desk VietQR Settlement'}
            </div>
            <div className="space-y-1 font-mono-tabular text-xs text-[var(--zw-ink-muted)]">
              <div>{`${MBBANK_CONFIG.bankName} · BIN ${MBBANK_CONFIG.bankBin}`}</div>
              <div className="font-semibold text-[var(--zw-ink)]">
                {MBBANK_CONFIG.accountNumber}
              </div>
              <div>{MBBANK_CONFIG.accountName}</div>
            </div>
          </div>

          <div className="space-y-2 md:col-span-3">
            <div className="font-mono-tabular text-[10px] font-bold uppercase tracking-wider text-[var(--zw-gold)]">
              {isVi ? 'Văn Phòng Định Lượng' : 'Quantitative Desks'}
            </div>
            <div className="space-y-1 text-xs text-[var(--zw-ink-muted)]">
              <div>
                {isVi ? 'Zürich · Phòng Trưng Bày Bahnhofstrasse' : 'Zurich · Bahnhofstrasse Gallery'}
              </div>
              <div>{isVi ? 'TP. Hồ Chí Minh · Quận 1' : 'Ho Chi Minh City · District 1'}</div>
              <div className="font-mono-tabular text-[11px] text-[var(--zw-ink)]">
                tinhkun102@gmail.com
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col justify-between gap-2 text-[11px] text-[var(--zw-ink-muted)] sm:flex-row sm:items-center">
          <p className="max-w-2xl">
            {isVi
              ? 'Mô hình FISTA Markowitz, Monte Carlo GBM 200 kịch bản, Tái cân bằng 0 VND và Di sản Family Trust phục vụ hoạch định định lượng chuyên sâu.'
              : 'FISTA Markowitz Optimization, 200-Path GBM Monte Carlo, Zero-Sum VND Rebalancing, and Family Trust models for quantitative wealth planning.'}
          </p>
          <span className="font-mono-tabular shrink-0 font-semibold text-[var(--zw-ink)]">
            Zenith Wealth Private · TVT Studio 2026
          </span>
        </div>
      </div>
    </footer>
  );
}
