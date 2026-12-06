import { useEffect, useMemo, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import type { CopyDictionary } from '../i18n/translations';
import type { AdvisoryTier, BookingConfirmation, Currency, Locale } from '../types/wealth';
import {
  MBBANK_CONFIG,
  buildVietQrPayload,
  sanitizeVietQrMemo,
} from '../engines/vietqr';
import { formatCurrency } from '../engines/format';
import { CheckIcon, CloseIcon, CopyIcon, ShieldCheckIcon } from './Icons';

interface BookingModalProps {
  tier: AdvisoryTier | null;
  t: CopyDictionary;
  locale: Locale;
  currency: Currency;
  onClose: () => void;
}

export function BookingModal({ tier, t, locale, currency, onClose }: BookingModalProps) {
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [aumBracket, setAumBracket] = useState('5B - 25B VND');
  const [preferredDate, setPreferredDate] = useState('2026-12-05');
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedField, setCopiedField] = useState<'account' | 'memo' | null>(null);

  const liveRefCode = useMemo(() => {
    if (confirmation) return confirmation.referenceCode;
    const suffix = tier ? tier.code.replace(/[^A-Z]/g, '').slice(-4) : 'PRIV';
    return `ZNW2026${suffix}`;
  }, [confirmation, tier]);

  const transferMemo = useMemo(() => {
    const raw = `${liveRefCode} ${clientName || 'PRIVATE CLIENT'}`;
    return sanitizeVietQrMemo(raw);
  }, [liveRefCode, clientName]);

  const vietQrPayload = useMemo(() => {
    if (!tier) return '';
    return buildVietQrPayload(tier.feeVnd, transferMemo);
  }, [tier, transferMemo]);

  useEffect(() => {
    if (!vietQrPayload) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(vietQrPayload, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 240,
      color: {
        dark: '#070a0f',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [vietQrPayload]);

  if (!tier) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = clientName.trim() || (locale === 'vi' ? 'Khách Hàng Private' : 'Private Client');
    const trimmedEmail = clientEmail.trim() || 'client@zenithwealth.vn';
    const randomCode = `ZNW-${String(2026)}-${String(
      1000 + ((trimmedName.length * 317 + tier.feeVnd) % 8999),
    )}`;
    const memo = sanitizeVietQrMemo(`${randomCode} ${trimmedName}`);
    const payload = buildVietQrPayload(tier.feeVnd, memo);

    setConfirmation({
      referenceCode: randomCode,
      tierId: tier.id,
      tierName: tier.name,
      clientName: trimmedName,
      clientEmail: trimmedEmail,
      aumBracket,
      preferredDate,
      feeVnd: tier.feeVnd,
      vietQrPayload: payload,
      createdAtIso: new Date().toISOString(),
    });
  };

  const handleCopy = async (field: 'account' | 'memo', value: string) => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setCopiedField(null);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#070a0f]/84 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--zw-border)] px-5 py-4">
          <div>
            <span className="font-mono-tabular text-[10px] font-bold tracking-[0.16em] text-[var(--zw-gold)]">
              {`${tier.code} · ${tier.cadence[locale].toUpperCase()}`}
            </span>
            <h3 id="booking-modal-title" className="mt-0.5 text-lg font-bold text-[var(--zw-ink)]">
              {t.bookingTitle}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--zw-ink-muted)]">{t.bookingSubtitle}</p>
          </div>
          <button
            type="button"
            data-testid="close-booking-modal"
            onClick={onClose}
            aria-label={t.closeBtn}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--zw-border)] text-[var(--zw-ink-muted)] hover:border-[#d4a853] hover:text-[var(--zw-ink)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Body Grid: Form (Left) + Live MBBank VietQR (Right) */}
        <div className="grid gap-6 p-5 md:grid-cols-12">
          <div className="space-y-4 md:col-span-7">
            <div className="rounded-xl border border-[#d4a853]/35 bg-[#d4a853]/8 p-3.5">
              <div className="text-xs font-semibold text-[var(--zw-ink)]">{tier.name[locale]}</div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="font-mono-tabular text-xl font-bold text-[var(--zw-gold)]">
                  {formatCurrency(tier.feeVnd, currency, locale)}
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--zw-ink-muted)]">
                  {formatCurrency(tier.feeVnd, 'VND', locale)}
                </span>
              </div>
            </div>

            {confirmation ? (
              <div
                data-testid="booking-confirmation-card"
                className="space-y-3 rounded-xl border border-[#10b981]/45 bg-[#10b981]/10 p-4"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-[#10b981]">
                  <ShieldCheckIcon className="h-5 w-5" />
                  <span>{t.bookingConfirmedTitle}</span>
                </div>
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-[var(--zw-ink-muted)]">Reference</dt>
                    <dd className="font-mono-tabular font-bold text-[var(--zw-ink)]">
                      {confirmation.referenceCode}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--zw-ink-muted)]">Session Date</dt>
                    <dd className="font-mono-tabular font-semibold text-[var(--zw-ink)]">
                      {confirmation.preferredDate}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[var(--zw-ink-muted)]">Client</dt>
                    <dd className="font-semibold text-[var(--zw-ink)]">
                      {`${confirmation.clientName} (${confirmation.clientEmail})`}
                    </dd>
                  </div>
                </dl>
                <button
                  type="button"
                  onClick={() => setConfirmation(null)}
                  className="cursor-pointer text-xs font-semibold text-[var(--zw-gold)] underline-offset-4 hover:underline"
                >
                  {locale === 'vi' ? 'Chỉnh sửa thông tin lịch hẹn' : 'Edit mandate details'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label
                    htmlFor="booking-name"
                    className="mb-1 block text-xs font-medium text-[var(--zw-ink-muted)]"
                  >
                    {t.fieldFullName}
                  </label>
                  <input
                    id="booking-name"
                    data-testid="booking-name-input"
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder={locale === 'vi' ? 'Nguyễn Minh Quân' : 'Alexander Nguyen'}
                    className="w-full rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-3 py-2 text-xs text-[var(--zw-ink)] focus:border-[#d4a853] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="booking-email"
                    className="mb-1 block text-xs font-medium text-[var(--zw-ink-muted)]"
                  >
                    {t.fieldEmail}
                  </label>
                  <input
                    id="booking-email"
                    data-testid="booking-email-input"
                    type="email"
                    required
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="executive@company.vn"
                    className="w-full rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-3 py-2 text-xs text-[var(--zw-ink)] focus:border-[#d4a853] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="booking-aum"
                      className="mb-1 block text-xs font-medium text-[var(--zw-ink-muted)]"
                    >
                      {t.fieldAum}
                    </label>
                    <select
                      id="booking-aum"
                      value={aumBracket}
                      onChange={(e) => setAumBracket(e.target.value)}
                      className="w-full rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 py-2 text-xs text-[var(--zw-ink)] focus:border-[#d4a853] focus:outline-none"
                    >
                      <option value="1B - 5B VND">1 – 5 tỷ ₫ ($40K–$200K)</option>
                      <option value="5B - 25B VND">5 – 25 tỷ ₫ ($200K–$1M)</option>
                      <option value="25B+ VND">&gt; 25 tỷ ₫ ($1M+ UHNW)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="booking-date"
                      className="mb-1 block text-xs font-medium text-[var(--zw-ink-muted)]"
                    >
                      {t.fieldDate}
                    </label>
                    <input
                      id="booking-date"
                      type="date"
                      value={preferredDate}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      className="w-full rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 py-2 font-mono-tabular text-xs text-[var(--zw-ink)] focus:border-[#d4a853] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  data-testid="confirm-booking-btn"
                  className="mt-2 w-full cursor-pointer rounded-xl bg-[var(--zw-forest)] px-4 py-2.5 text-xs font-bold tracking-wide text-[var(--zw-forest-ink)] transition-colors hover:bg-[var(--zw-forest-hover)]"
                >
                  {t.confirmBookingBtn}
                </button>
              </form>
            )}
          </div>

          {/* Right: Live Local-Generated MBBank VietQR Card */}
          <div className="flex flex-col items-center justify-between rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/70 p-4 text-center md:col-span-5">
            <div>
              <div className="font-mono-tabular text-[10px] font-bold tracking-wider text-[var(--zw-gold)]">
                {t.vietQrSectionTitle}
              </div>
              <p className="mt-1 text-[11px] text-[var(--zw-ink-muted)]">{t.vietQrScanHint}</p>
            </div>

            <div className="my-3 rounded-xl border border-[#d4a853]/35 bg-white p-2.5 shadow-sm">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="MBBank VietQR Payment Code"
                  loading="lazy"
                  decoding="async"
                  data-testid="vietqr-img"
                  className="h-44 w-44 object-contain"
                />
              ) : (
                <div className="flex h-44 w-44 items-center justify-center font-mono-tabular text-xs text-slate-500">
                  Generating QR...
                </div>
              )}
            </div>

            <div className="w-full space-y-2 text-left text-[11px]">
              <div className="flex items-center justify-between rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 py-1.5">
                <div>
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">
                    {`${MBBANK_CONFIG.bankName} · BIN ${MBBANK_CONFIG.bankBin}`}
                  </div>
                  <div className="font-mono-tabular font-bold text-[var(--zw-ink)]">
                    {MBBANK_CONFIG.accountNumber}
                  </div>
                  <div className="font-mono-tabular text-[10px] font-semibold text-[var(--zw-gold)]">
                    {MBBANK_CONFIG.accountName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('account', MBBANK_CONFIG.accountNumber)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--zw-border)] px-2 py-1 text-[10px] font-semibold text-[var(--zw-ink)] hover:border-[#d4a853]"
                >
                  {copiedField === 'account' ? (
                    <CheckIcon className="h-3 w-3 text-[#10b981]" />
                  ) : (
                    <CopyIcon className="h-3 w-3" />
                  )}
                  <span>{copiedField === 'account' ? t.copiedLabel : t.copyAccountBtn}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 py-1.5">
                <div className="min-w-0">
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">Memo</div>
                  <div className="truncate font-mono-tabular text-[11px] font-semibold text-[var(--zw-ink)]">
                    {transferMemo}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('memo', transferMemo)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[var(--zw-border)] px-2 py-1 text-[10px] font-semibold text-[var(--zw-ink)] hover:border-[#d4a853]"
                >
                  {copiedField === 'memo' ? (
                    <CheckIcon className="h-3 w-3 text-[#10b981]" />
                  ) : (
                    <CopyIcon className="h-3 w-3" />
                  )}
                  <span>{copiedField === 'memo' ? t.copiedLabel : t.copyMemoBtn}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
