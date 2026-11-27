import type { Currency, Locale } from '../types/wealth';

export const VND_PER_USD = 25400;

export function vndToCurrency(amountVnd: number, currency: Currency): number {
  return currency === 'USD' ? amountVnd / VND_PER_USD : amountVnd;
}

export function currencyToVnd(amount: number, currency: Currency): number {
  return currency === 'USD' ? Math.round(amount * VND_PER_USD) : Math.round(amount);
}

export function formatCurrency(
  amountVnd: number,
  currency: Currency,
  locale: Locale,
  options?: { signed?: boolean },
): string {
  const sign = options?.signed ? (amountVnd > 0 ? '+' : amountVnd < 0 ? '-' : '') : amountVnd < 0 ? '-' : '';
  const absVnd = Math.abs(amountVnd);

  if (currency === 'USD') {
    const usd = absVnd / VND_PER_USD;
    const formatted = new Intl.NumberFormat('en-US', {
      maximumFractionDigits: usd >= 1000 ? 0 : 2,
      minimumFractionDigits: 0,
    }).format(usd);
    return `${sign}$${formatted}`;
  }

  const formatted = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(Math.round(absVnd));
  return `${sign}${formatted} ₫`;
}

export function formatCompactCurrency(
  amountVnd: number,
  currency: Currency,
  locale: Locale,
  options?: { signed?: boolean },
): string {
  const sign = options?.signed ? (amountVnd > 0 ? '+' : amountVnd < 0 ? '-' : '') : amountVnd < 0 ? '-' : '';
  const absVnd = Math.abs(amountVnd);

  if (currency === 'USD') {
    const usd = absVnd / VND_PER_USD;
    if (usd >= 1_000_000_000) return `${sign}$${(usd / 1_000_000_000).toFixed(2)}B`;
    if (usd >= 1_000_000) return `${sign}$${(usd / 1_000_000).toFixed(2)}M`;
    if (usd >= 1_000) return `${sign}$${(usd / 1_000).toFixed(1)}K`;
    return `${sign}$${Math.round(usd)}`;
  }

  if (absVnd >= 1_000_000_000) {
    const billions = absVnd / 1_000_000_000;
    const decimals = billions >= 100 ? 0 : billions >= 10 ? 1 : 2;
    const unit = locale === 'vi' ? ' tỷ ₫' : 'B ₫';
    const num = locale === 'vi' ? billions.toFixed(decimals).replace('.', ',') : billions.toFixed(decimals);
    return `${sign}${num}${unit}`;
  }

  if (absVnd >= 1_000_000) {
    const millions = absVnd / 1_000_000;
    const decimals = millions >= 100 ? 0 : 1;
    const unit = locale === 'vi' ? ' tr ₫' : 'M ₫';
    const num = locale === 'vi' ? millions.toFixed(decimals).replace('.', ',') : millions.toFixed(decimals);
    return `${sign}${num}${unit}`;
  }

  return formatCurrency(amountVnd, 'VND', locale, options);
}

export function formatPercent(valuePct: number, decimals = 1, signed = false): string {
  const prefix = signed && valuePct > 0 ? '+' : '';
  return `${prefix}${valuePct.toFixed(decimals)}%`;
}

export function formatRatio(value: number, decimals = 2): string {
  return value.toFixed(decimals);
}
