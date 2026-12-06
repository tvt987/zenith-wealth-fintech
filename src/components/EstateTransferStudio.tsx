import { memo, useState, type MouseEvent } from 'react';
import type {
  Currency,
  EstateHeirCount,
  EstateLiquidityGrade,
  EstateTransferInput,
  EstateTransferResult,
  Locale,
} from '../types/wealth';
import { formatCompactCurrency, formatPercent } from '../engines/format';
import {
  CheckIcon,
  DownloadIcon,
  FileTextIcon,
  LandmarkIcon,
  PrinterIcon,
  ShieldCheckIcon,
} from './Icons';

export interface EstateTransferStudioProps {
  locale: Locale;
  currency: Currency;
  input: EstateTransferInput;
  result: EstateTransferResult;
  onUpdateInput: (patch: Partial<EstateTransferInput>) => void;
  onSelectHeirCount: (count: EstateHeirCount) => void;
  onSlideHeirShare: (index: number, nextShare: number) => void;
  onApplyPreset: (mode: 'equal' | 'legacy') => void;
  onExportMarkdown: () => void;
  onPrintDossier: () => void;
}

const CHART_W = 700;
const CHART_H = 296;
const PAD = { top: 20, right: 24, bottom: 38, left: 74 };
const PLOT_W = CHART_W - PAD.left - PAD.right;
const PLOT_H = CHART_H - PAD.top - PAD.bottom;

function liquidityGradeStyle(grade: EstateLiquidityGrade): string {
  switch (grade) {
    case 'SOVEREIGN':
      return 'border-[var(--zw-emerald)]/40 bg-[var(--zw-emerald)]/12 text-[var(--zw-emerald)]';
    case 'ADEQUATE':
      return 'border-[var(--zw-cyan)]/40 bg-[var(--zw-cyan)]/12 text-[var(--zw-cyan)]';
    case 'TIGHT':
      return 'border-[var(--zw-gold)]/45 bg-[var(--zw-gold-soft)] text-[var(--zw-gold)]';
    case 'ILLIQUID_RISK':
      return 'border-[var(--zw-crimson)]/45 bg-[var(--zw-crimson)]/12 text-[var(--zw-crimson)]';
  }
}

function EstateTransferStudioInner({
  locale,
  currency,
  input,
  result,
  onUpdateInput,
  onSelectHeirCount,
  onSlideHeirShare,
  onApplyPreset,
  onExportMarkdown,
  onPrintDossier,
}: EstateTransferStudioProps) {
  const { series } = result;
  const maxYear = Math.max(1, series.length - 1);
  const [activeYear, setActiveYear] = useState<number>(maxYear);

  const clampedYear = Math.min(maxYear, Math.max(0, activeYear));
  const activePt = series[clampedYear] ?? series[series.length - 1];

  // Y scale spans nominal trust curve & real curves cleanly
  let maxVal = Math.max(1, input.estateAumVnd * 1.15);
  for (const pt of series) {
    maxVal = Math.max(maxVal, pt.trustNominalVnd, pt.trustRealVnd, pt.directRealVnd);
  }
  const yCeiling = maxVal * 1.08;

  const xScale = (yr: number) => PAD.left + (yr / maxYear) * PLOT_W;
  const yScale = (val: number) =>
    PAD.top + PLOT_H - (Math.max(0, val) / Math.max(1, yCeiling)) * PLOT_H;

  const trustNominalPath = series
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(pt.trustNominalVnd).toFixed(1)}`,
    )
    .join(' ');
  const trustRealPath = series
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(pt.trustRealVnd).toFixed(1)}`,
    )
    .join(' ');
  const directRealPath = series
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(pt.directRealVnd).toFixed(1)}`,
    )
    .join(' ');

  // Shaded preservation band between Trust Real and Direct Real
  const preservationBand = [
    ...series.map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(pt.trustRealVnd).toFixed(1)}`,
    ),
    ...series
      .slice()
      .reverse()
      .map(
        (pt) => `L ${xScale(pt.year).toFixed(1)} ${yScale(pt.directRealVnd).toFixed(1)}`,
      ),
    'Z',
  ].join(' ');

  // Shaded inflation erosion band between Trust Nominal and Trust Real
  const inflationBand = [
    ...series.map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(pt.trustNominalVnd).toFixed(1)}`,
    ),
    ...series
      .slice()
      .reverse()
      .map(
        (pt) => `L ${xScale(pt.year).toFixed(1)} ${yScale(pt.trustRealVnd).toFixed(1)}`,
      ),
    'Z',
  ].join(' ');

  const yTicks = [0, 0.33, 0.66, 1].map((r) => ({
    val: yCeiling * r,
    y: yScale(yCeiling * r),
  }));

  const xStep = maxYear <= 12 ? 3 : 5;
  const xTicks: number[] = [];
  for (let y = 0; y <= maxYear; y += xStep) xTicks.push(y);
  if (xTicks[xTicks.length - 1] !== maxYear) xTicks.push(maxYear);

  const handleSvgPointer = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * CHART_W;
    const clampedX = Math.min(PAD.left + PLOT_W, Math.max(PAD.left, svgX));
    const ratio = (clampedX - PAD.left) / PLOT_W;
    setActiveYear(Math.round(ratio * maxYear));
  };

  // Donut Ring Geometry for Multi-Heir + Philanthropy Allocation
  const ringR = 54;
  const ringCirc = 2 * Math.PI * ringR;
  const segments = [
    ...result.heirs.map((h) => ({
      id: h.id,
      label: locale === 'vi' ? `Thừa Kế ${h.index + 1}` : `Heir ${['I', 'II', 'III', 'IV'][h.index] ?? h.index + 1}`,
      sharePct: h.sharePct,
      color: h.color,
      trustFinalRealVnd: h.trustFinalRealVnd,
    })),
    ...(result.philanthropy.sharePct > 0
      ? [
          {
            id: 'philanthropy',
            label: locale === 'vi' ? 'Thiện Nguyện' : 'Endowment',
            sharePct: result.philanthropy.sharePct,
            color: result.philanthropy.color,
            trustFinalRealVnd: result.philanthropy.trustFinalRealVnd,
          },
        ]
      : []),
  ];

  let cumulativeOffset = 0;
  const ringArcs = segments.map((seg) => {
    const segLen = (seg.sharePct / 100) * ringCirc;
    const arc = {
      ...seg,
      dashArray: `${Math.max(0, segLen - 1.5)} ${ringCirc}`,
      dashOffset: -cumulativeOffset,
    };
    cumulativeOffset += segLen;
    return arc;
  });

  // Waterfall Comparison Bars (4 stages: Day-0 AUM, Direct After Friction, Trust After Setup, Final Real Trust vs Direct)
  const waterfallMax = Math.max(
    input.estateAumVnd,
    result.finalTrustRealVnd,
    result.finalDirectRealVnd,
    1,
  );
  const waterfallSteps = [
    {
      id: 'wf-start',
      label: locale === 'vi' ? 'Gia Sản Gốc (Y0)' : 'Starting Estate (Y0)',
      valueVnd: input.estateAumVnd,
      color: '#525B58',
      note: '100%',
    },
    {
      id: 'wf-direct-y0',
      label: locale === 'vi' ? 'Sau Ma Sát Trực Tiếp' : 'Post Direct Friction',
      valueVnd: result.directStartCorpusVnd,
      color: '#B4233C',
      note: `-${formatCompactCurrency(result.directUpfrontFrictionVnd, currency, locale)}`,
    },
    {
      id: 'wf-trust-y0',
      label: locale === 'vi' ? 'Vốn Khởi Điểm Trust' : 'Trust Day-1 Corpus',
      valueVnd: result.trustStartCorpusVnd,
      color: '#A67C2E',
      note: `-${formatCompactCurrency(result.trustSetupFeeVnd, currency, locale)}`,
    },
    {
      id: 'wf-direct-final',
      label:
        locale === 'vi'
          ? `Trực Tiếp Thực (Y${input.horizonYears})`
          : `Direct Real (Y${input.horizonYears})`,
      valueVnd: result.finalDirectRealVnd,
      color: '#0F5E72',
      note: `${result.directNetNominalReturnPct.toFixed(2)}%/yr`,
    },
    {
      id: 'wf-trust-final',
      label:
        locale === 'vi'
          ? `Family Trust Thực (Y${input.horizonYears})`
          : `Family Trust Real (Y${input.horizonYears})`,
      valueVnd: result.finalTrustRealVnd,
      color: '#0B3D2E',
      note: formatPercent(result.netRealWealthUpliftPct, 1, true),
    },
  ];

  // Liquidity Coverage Gauge
  const liqGaugeR = 34;
  const liqGaugeCirc = 2 * Math.PI * liqGaugeR;
  const liqRatioCap = Math.min(2.0, Math.max(0, result.liquidityCoverageRatio)) / 2.0;
  const liqDashOffset = liqGaugeCirc * (1 - liqRatioCap);

  const totalAllocationCheck =
    result.normalizedHeirSharesPct.reduce((a, b) => a + b, 0) + result.normalizedPhilanthropyPct;

  return (
    <section
      id="estate-transfer"
      data-testid="estate-transfer-section"
      className="scroll-mt-20 border-b border-[var(--zw-border)] bg-[var(--zw-bg)] py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Swiss Private Banking Editorial Header */}
        <div className="flex flex-col gap-6 border-b border-[var(--zw-border)] pb-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2.5">
              <span className="h-px w-6 bg-[var(--zw-gold)]" />
              <p className="font-mono-tabular text-[11px] font-semibold tracking-[0.18em] text-[var(--zw-gold)]">
                {locale === 'vi'
                  ? 'ZENITH v4.0 · CHUYỂN GIAO DI SẢN ĐA THẾ HỆ · FAMILY HOLDING & TRUST SIMULATOR'
                  : 'ZENITH v4.0 · GENERATIONAL WEALTH TRANSFER · FAMILY HOLDING & ESTATE LIQUIDITY'}
              </p>
            </div>
            <h2 className="font-editorial mt-2 text-3xl font-semibold tracking-tight text-[var(--zw-ink)] sm:text-4xl">
              {locale === 'vi'
                ? 'Hoạch Định Kế Thừa Gia Sản, Quỹ Tín Thác Gia Tộc & Thanh Khoản Chuyển Giao'
                : 'Generational Wealth Transfer, Family Trust & Estate Liquidity Studio'}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--zw-ink-muted)]">
              {locale === 'vi'
                ? 'Mô hình hóa phân bổ tài sản đa thế hệ cho 2–4 người thừa kế kết hợp Quỹ Thiện Nguyện (0–20%), đối chiếu trực tiếp giữa Thanh Lý Trực Tiếp (thuế/phí chuyển nhượng + trượt giá thanh khoản) và Cấu Trúc Family Holding / Trust qua 10–30 năm sau bào mòn lạm phát.'
                : 'Architect multi-generational allocations across 2–4 heirs plus a 0–20% Philanthropic Endowment, contrasting Direct Liquidation (transfer fees & forced fire-sale market impact) against a Structured Family Holding / Trust Vehicle over 10–30 years in real purchasing power.'}
            </p>
          </div>

          {/* 1-Click Private Mandate Summary Actions */}
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="export-estate-md-btn"
              onClick={onExportMarkdown}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--zw-ink)] shadow-xs transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-[var(--zw-gold)]" />
              <span>
                {locale === 'vi' ? 'Xuất Private Mandate (.md)' : 'Export Mandate (.md)'}
              </span>
            </button>

            <button
              type="button"
              data-testid="print-estate-dossier-btn"
              onClick={onPrintDossier}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[var(--zw-forest)] px-4 py-2.5 text-xs font-semibold tracking-wide text-[var(--zw-forest-ink)] transition-colors hover:bg-[var(--zw-forest-hover)]"
            >
              <PrinterIcon className="h-3.5 w-3.5" />
              <span>
                {locale === 'vi' ? 'In Hồ Sơ Di Sản A4' : 'Print A4 Estate Dossier'}
              </span>
            </button>
          </div>
        </div>

        {/* 4 Executive Swiss Ledger KPI Tiles */}
        <div className="mt-7 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div className="zw-card rounded-xl p-4">
            <div className="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
              {locale === 'vi'
                ? `Gia Sản Trust Thực (Y${input.horizonYears})`
                : `Trust Real Estate (Y${input.horizonYears})`}
            </div>
            <div
              data-testid="estate-trust-final-real"
              className="mt-1.5 font-mono-tabular text-xl font-bold text-[var(--zw-emerald)] sm:text-2xl"
            >
              {formatCompactCurrency(result.finalTrustRealVnd, currency, locale)}
            </div>
            <div className="mt-1 font-mono-tabular text-[11px] text-[var(--zw-ink-muted)]">
              {locale === 'vi'
                ? `Danh nghĩa: ${formatCompactCurrency(result.finalTrustNominalVnd, currency, locale)}`
                : `Nominal: ${formatCompactCurrency(result.finalTrustNominalVnd, currency, locale)}`}
            </div>
          </div>

          <div className="zw-card rounded-xl p-4">
            <div className="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
              {locale === 'vi'
                ? 'Giá Trị Bảo Toàn Ròng (Trust vs Trực Tiếp)'
                : 'Net Real Wealth Preserved'}
            </div>
            <div
              data-testid="estate-wealth-preserved"
              className={`mt-1.5 font-mono-tabular text-xl font-bold sm:text-2xl ${
                result.netRealWealthPreservedVnd >= 0
                  ? 'text-[var(--zw-gold)]'
                  : 'text-[var(--zw-crimson)]'
              }`}
            >
              {formatCompactCurrency(result.netRealWealthPreservedVnd, currency, locale, {
                signed: true,
              })}
            </div>
            <div className="mt-1 font-mono-tabular text-[11px] text-[var(--zw-ink-muted)]">
              {`${formatPercent(result.netRealWealthUpliftPct, 2, true)} · ${locale === 'vi' ? 'Tiết kiệm Y0' : 'Day-0 Saved'} ${formatCompactCurrency(result.upfrontFeeSavingsVnd, currency, locale, { signed: true })}`}
            </div>
          </div>

          <div className="zw-card rounded-xl p-4">
            <div className="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
              {locale === 'vi' ? 'Tỷ Lệ Bao Phủ Thanh Khoản' : 'Estate Liquidity Coverage'}
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span
                data-testid="estate-liquidity-ratio"
                className="font-mono-tabular text-xl font-bold text-[var(--zw-ink)] sm:text-2xl"
              >
                {`${result.liquidityCoverageRatio.toFixed(2)}x`}
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold ${liquidityGradeStyle(result.liquidityGrade)}`}
              >
                {result.liquidityGrade}
              </span>
            </div>
            <div className="mt-1 font-mono-tabular text-[11px] text-[var(--zw-ink-muted)]">
              {`${locale === 'vi' ? 'Đệm thanh khoản' : 'Liquid Sleeve'}: ${formatCompactCurrency(result.immediateLiquidityReserveVnd, currency, locale)}`}
            </div>
          </div>

          <div className="zw-card rounded-xl p-4">
            <div className="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
              {locale === 'vi'
                ? `Bào Mòn Lạm Phát (${input.horizonYears} Năm)`
                : `Inflation Erosion (${input.horizonYears}Y)`}
            </div>
            <div
              data-testid="estate-inflation-erosion"
              className="mt-1.5 font-mono-tabular text-xl font-bold text-[var(--zw-crimson)] sm:text-2xl"
            >
              {`-${formatCompactCurrency(result.totalInflationErosionVnd, currency, locale)}`}
            </div>
            <div className="mt-1 font-mono-tabular text-[11px] text-[var(--zw-ink-muted)]">
              {locale === 'vi'
                ? `Phân phối thực lũy kế: ${formatCompactCurrency(result.cumulativeTrustDistributionsRealVnd, currency, locale)}`
                : `Cum. Real Payouts: ${formatCompactCurrency(result.cumulativeTrustDistributionsRealVnd, currency, locale)}`}
            </div>
          </div>
        </div>

        {/* Main Workbench: Left Controls (5 Cols) + Right Interactive SVG Stage (7 Cols) */}
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* LEFT 5 COLS: Generational Allocation & Trust Structuring Controls */}
          <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-5 lg:col-span-5">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--zw-border)] pb-3.5">
                <div className="flex items-center gap-2">
                  <LandmarkIcon className="h-4 w-4 text-[var(--zw-gold)]" />
                  <h3 className="text-sm font-bold text-[var(--zw-ink)]">
                    {locale === 'vi'
                      ? 'Cấu Trúc Di Sản & Tỷ Trọng Thừa Kế'
                      : 'Estate Structuring & Beneficiary Shares'}
                  </h3>
                </div>
                <span
                  data-testid="estate-total-share-badge"
                  className="inline-flex items-center gap-1 rounded border border-[var(--zw-emerald)]/35 bg-[var(--zw-emerald)]/10 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-[var(--zw-emerald)]"
                >
                  <CheckIcon className="h-3 w-3" />
                  {`${totalAllocationCheck}%`}
                </span>
              </div>

              {/* Estate AUM Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="estate-aum-slider" className="font-medium text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Tổng Gia Sản Chuyển Giao (AUM)' : 'Consolidated Estate AUM'}
                  </label>
                  <span
                    data-testid="estate-aum-value"
                    className="font-mono-tabular font-bold text-[var(--zw-ink)]"
                  >
                    {formatCompactCurrency(input.estateAumVnd, currency, locale)}
                  </span>
                </div>
                <input
                  id="estate-aum-slider"
                  data-testid="estate-aum-slider"
                  type="range"
                  min={5_000_000_000}
                  max={100_000_000_000}
                  step={200_000_000}
                  value={input.estateAumVnd}
                  onChange={(e) => onUpdateInput({ estateAumVnd: Number(e.target.value) })}
                  className="zw-slider"
                  style={{
                    background: `linear-gradient(to right, var(--zw-forest) ${((input.estateAumVnd - 5_000_000_000) / 95_000_000_000) * 100}%, var(--zw-border) ${((input.estateAumVnd - 5_000_000_000) / 95_000_000_000) * 100}%)`,
                  }}
                />
              </div>

              {/* Heirs Count Selector (2-4) + Presets */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Số Người Thừa Kế:' : 'Heirs:'}
                  </span>
                  {([2, 3, 4] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      data-testid={`estate-heirs-${cnt}`}
                      onClick={() => onSelectHeirCount(cnt)}
                      className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono-tabular text-xs font-bold transition-colors ${
                        input.heirsCount === cnt
                          ? 'border-[var(--zw-forest)] bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
                          : 'border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="estate-preset-equal"
                    onClick={() => onApplyPreset('equal')}
                    className="cursor-pointer rounded-md border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]"
                  >
                    {locale === 'vi' ? 'Chia Đều' : 'Equal Split'}
                  </button>
                  <button
                    type="button"
                    data-testid="estate-preset-legacy"
                    onClick={() => onApplyPreset('legacy')}
                    className="cursor-pointer rounded-md border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)] hover:text-[var(--zw-gold)]"
                  >
                    {locale === 'vi' ? 'Gia Tộc G2/G3' : 'Tiered Legacy'}
                  </button>
                </div>
              </div>

              {/* Philanthropic Endowment Slider (0-20%) */}
              <div className="space-y-1.5 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-3">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="estate-philanthropy-slider"
                    className="flex items-center gap-1.5 font-semibold text-[var(--zw-ink)]"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: result.philanthropy.color }}
                    />
                    <span>
                      {locale === 'vi'
                        ? 'Quỹ Thiện Nguyện Gia Tộc (Endowment)'
                        : 'Philanthropic Endowment'}
                    </span>
                  </label>
                  <span
                    data-testid="estate-philanthropy-val"
                    className="font-mono-tabular font-bold text-[var(--zw-emerald)]"
                  >
                    {`${result.normalizedPhilanthropyPct}%`}
                  </span>
                </div>
                <input
                  id="estate-philanthropy-slider"
                  data-testid="estate-philanthropy-slider"
                  type="range"
                  min={0}
                  max={20}
                  step={1}
                  value={result.normalizedPhilanthropyPct}
                  onChange={(e) => onUpdateInput({ philanthropyPct: Number(e.target.value) })}
                  className="zw-slider"
                  style={{
                    background: `linear-gradient(to right, ${result.philanthropy.color} ${(result.normalizedPhilanthropyPct / 20) * 100}%, var(--zw-border) ${(result.normalizedPhilanthropyPct / 20) * 100}%)`,
                  }}
                />
              </div>

              {/* Per-Heir Share Sliders */}
              <div className="space-y-3">
                {result.heirs.map((heir) => {
                  const maxForHeir = 100 - result.normalizedPhilanthropyPct;
                  return (
                    <div key={heir.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor={`slider-${heir.id}`}
                          className="flex items-center gap-2 font-medium text-[var(--zw-ink)]"
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-xs"
                            style={{ backgroundColor: heir.color }}
                          />
                          <span>{heir.label[locale]}</span>
                        </label>
                        <span
                          data-testid={`estate-share-${heir.id}`}
                          className="font-mono-tabular font-bold text-[var(--zw-ink)]"
                        >
                          {`${heir.sharePct}%`}
                        </span>
                      </div>
                      <input
                        id={`slider-${heir.id}`}
                        data-testid={`estate-slider-${heir.id}`}
                        type="range"
                        min={0}
                        max={maxForHeir}
                        step={1}
                        value={heir.sharePct}
                        onChange={(e) => onSlideHeirShare(heir.index, Number(e.target.value))}
                        className="zw-slider"
                        style={{
                          background: `linear-gradient(to right, ${heir.color} ${(heir.sharePct / Math.max(1, maxForHeir)) * 100}%, var(--zw-border) ${(heir.sharePct / Math.max(1, maxForHeir)) * 100}%)`,
                        }}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Core Economic & Vehicle Friction Parameters */}
              <div className="grid grid-cols-2 gap-3 border-t border-[var(--zw-border)] pt-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="estate-horizon" className="text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? 'Chân Trời' : 'Horizon'}
                    </label>
                    <span className="font-mono-tabular font-bold text-[var(--zw-ink)]">
                      {`${input.horizonYears}Y`}
                    </span>
                  </div>
                  <input
                    id="estate-horizon"
                    data-testid="estate-horizon-slider"
                    type="range"
                    min={10}
                    max={30}
                    step={1}
                    value={input.horizonYears}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      onUpdateInput({ horizonYears: next });
                      setActiveYear(next);
                    }}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, var(--zw-gold) ${((input.horizonYears - 10) / 20) * 100}%, var(--zw-border) ${((input.horizonYears - 10) / 20) * 100}%)`,
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="estate-liquidity" className="text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? 'Đệm Thanh Khoản' : 'Liquid Reserve'}
                    </label>
                    <span className="font-mono-tabular font-bold text-[var(--zw-emerald)]">
                      {`${input.liquidityReservePct}%`}
                    </span>
                  </div>
                  <input
                    id="estate-liquidity"
                    data-testid="estate-liquidity-slider"
                    type="range"
                    min={5}
                    max={35}
                    step={1}
                    value={input.liquidityReservePct}
                    onChange={(e) => onUpdateInput({ liquidityReservePct: Number(e.target.value) })}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, var(--zw-emerald) ${((input.liquidityReservePct - 5) / 30) * 100}%, var(--zw-border) ${((input.liquidityReservePct - 5) / 30) * 100}%)`,
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="estate-direct-fee" className="text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? 'Phí Thanh Lý TT' : 'Direct Fee'}
                    </label>
                    <span className="font-mono-tabular font-bold text-[var(--zw-crimson)]">
                      {`${input.directTransferFeePct.toFixed(1)}%`}
                    </span>
                  </div>
                  <input
                    id="estate-direct-fee"
                    data-testid="estate-direct-fee-slider"
                    type="range"
                    min={1.0}
                    max={15.0}
                    step={0.5}
                    value={input.directTransferFeePct}
                    onChange={(e) => onUpdateInput({ directTransferFeePct: Number(e.target.value) })}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, var(--zw-crimson) ${((input.directTransferFeePct - 1) / 14) * 100}%, var(--zw-border) ${((input.directTransferFeePct - 1) / 14) * 100}%)`,
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="estate-trust-bps" className="text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? 'Phí Quản Trị Trust' : 'Trust Admin'}
                    </label>
                    <span className="font-mono-tabular font-bold text-[var(--zw-gold)]">
                      {`${input.trustAnnualAdminBps} bps`}
                    </span>
                  </div>
                  <input
                    id="estate-trust-bps"
                    data-testid="estate-trust-bps-slider"
                    type="range"
                    min={15}
                    max={150}
                    step={5}
                    value={input.trustAnnualAdminBps}
                    onChange={(e) => onUpdateInput({ trustAnnualAdminBps: Number(e.target.value) })}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, var(--zw-gold) ${((input.trustAnnualAdminBps - 15) / 135) * 100}%, var(--zw-border) ${((input.trustAnnualAdminBps - 15) / 135) * 100}%)`,
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="estate-inflation" className="text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? 'Lạm Phát / Năm' : 'Inflation / Yr'}
                    </label>
                    <span className="font-mono-tabular font-bold text-[var(--zw-ink)]">
                      {`${input.annualInflationPct.toFixed(1)}%`}
                    </span>
                  </div>
                  <input
                    id="estate-inflation"
                    type="range"
                    min={1.5}
                    max={8.0}
                    step={0.1}
                    value={input.annualInflationPct}
                    onChange={(e) => onUpdateInput({ annualInflationPct: Number(e.target.value) })}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, var(--zw-cyan) ${((input.annualInflationPct - 1.5) / 6.5) * 100}%, var(--zw-border) ${((input.annualInflationPct - 1.5) / 6.5) * 100}%)`,
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="estate-dividend" className="text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? 'Cổ Tức Tái Đầu Tư' : 'Dividend Yield'}
                    </label>
                    <span className="font-mono-tabular font-bold text-[var(--zw-emerald)]">
                      {`${input.dividendYieldPct.toFixed(1)}%`}
                    </span>
                  </div>
                  <input
                    id="estate-dividend"
                    type="range"
                    min={0.0}
                    max={6.0}
                    step={0.2}
                    value={input.dividendYieldPct}
                    onChange={(e) => onUpdateInput({ dividendYieldPct: Number(e.target.value) })}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, var(--zw-emerald) ${(input.dividendYieldPct / 6.0) * 100}%, var(--zw-border) ${(input.dividendYieldPct / 6.0) * 100}%)`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Compact Liquidity Reserve Readiness Gauge Footer */}
            <div className="mt-5 flex items-center gap-3.5 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-3">
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" aria-hidden="true">
                  <circle
                    cx="40"
                    cy="40"
                    r={liqGaugeR}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.12"
                    strokeWidth="6.5"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r={liqGaugeR}
                    fill="none"
                    stroke="var(--zw-forest)"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={liqGaugeCirc}
                    strokeDashoffset={liqDashOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono-tabular text-sm font-bold text-[var(--zw-ink)]">
                    {`${result.liquidityCoverageRatio.toFixed(2)}x`}
                  </span>
                  <span className="font-mono-tabular text-[8px] text-[var(--zw-ink-muted)]">LCR</span>
                </div>
              </div>
              <div className="min-w-0 text-[11px] leading-relaxed text-[var(--zw-ink-muted)]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--zw-ink)]">
                  <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-emerald)]" />
                  <span>
                    {locale === 'vi'
                      ? 'Đệm Thanh Khoản Không Bán Tháo'
                      : 'Forced-Liquidation Liquidity Shield'}
                  </span>
                </div>
                <p className="mt-0.5">
                  {locale === 'vi'
                    ? `Đệm ${formatCompactCurrency(result.immediateLiquidityReserveVnd, currency, locale)} so với nghĩa vụ chuyển tiếp ${formatCompactCurrency(result.requiredTransitionLiquidityVnd, currency, locale)} (phí chuyển giao + 24 tháng phân phối).`
                    : `Reserve ${formatCompactCurrency(result.immediateLiquidityReserveVnd, currency, locale)} vs ${formatCompactCurrency(result.requiredTransitionLiquidityVnd, currency, locale)} transition obligations (fees + 24m distributions).`}
                </p>
              </div>
            </div>
          </div>

          {/* RIGHT 7 COLS: Interactive SVG Multi-Heir Allocation + 25Y Real Purchasing Power Waterfall */}
          <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-5 lg:col-span-7">
            <div className="space-y-4">
              {/* Top Interactive Multi-Heir Donut + 5-Stage Waterfall Comparison */}
              <div className="grid gap-4 border-b border-[var(--zw-border)] pb-4 md:grid-cols-12">
                {/* Multi-Heir Allocation Ring */}
                <div className="flex items-center gap-4 md:col-span-5">
                  <div className="relative h-32 w-32 shrink-0">
                    <svg viewBox="0 0 132 132" className="h-32 w-32 -rotate-90" aria-hidden="true">
                      <circle
                        cx="66"
                        cy="66"
                        r={ringR}
                        fill="none"
                        stroke="var(--zw-border)"
                        strokeWidth="12"
                      />
                      {ringArcs.map((arc) => (
                        <circle
                          key={arc.id}
                          cx="66"
                          cy="66"
                          r={ringR}
                          fill="none"
                          stroke={arc.color}
                          strokeWidth="12"
                          strokeDasharray={arc.dashArray}
                          strokeDashoffset={arc.dashOffset}
                        />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="font-mono-tabular text-[9px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
                        {`${input.heirsCount}H + END`}
                      </span>
                      <span className="font-mono-tabular text-xs font-bold text-[var(--zw-ink)]">
                        {formatCompactCurrency(result.finalTrustRealVnd, currency, locale)}
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0 space-y-1.5 text-[11px]">
                    <div className="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--zw-gold)]">
                      {locale === 'vi' ? 'Phân Bổ Thụ Hưởng' : 'Beneficiary Split'}
                    </div>
                    {segments.map((seg) => (
                      <div key={seg.id} className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-xs"
                            style={{ backgroundColor: seg.color }}
                          />
                          <span className="truncate text-[var(--zw-ink-muted)]">{seg.label}</span>
                        </span>
                        <span className="shrink-0 font-mono-tabular font-bold text-[var(--zw-ink)]">
                          {`${seg.sharePct}%`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5-Stage Real Purchasing Power Waterfall Bars */}
                <div className="space-y-2 md:col-span-7 md:border-l md:border-[var(--zw-border)] md:pl-4">
                  <div className="flex items-center justify-between font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
                    <span>
                      {locale === 'vi'
                        ? `Thác Sức Mua Thực ${input.horizonYears} Năm (Direct vs Trust)`
                        : `${input.horizonYears}Y Real Purchasing Power Waterfall`}
                    </span>
                    <span className="text-[var(--zw-gold)]">
                      {formatPercent(result.netRealWealthUpliftPct, 1, true)}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {waterfallSteps.map((step) => {
                      const pct = Math.min(100, Math.max(6, (step.valueVnd / waterfallMax) * 100));
                      return (
                        <div key={step.id} className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="truncate font-medium text-[var(--zw-ink)]">
                              {step.label}
                            </span>
                            <span className="shrink-0 font-mono-tabular font-bold text-[var(--zw-ink)]">
                              {formatCompactCurrency(step.valueVnd, currency, locale)}{' '}
                              <span className="text-[10px] font-normal text-[var(--zw-ink-muted)]">
                                ({step.note})
                              </span>
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--zw-surface-elevated)]">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: `${pct}%`, backgroundColor: step.color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Hover Telemetry Strip for Interactive 25Y Trajectory SVG */}
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-2.5 sm:grid-cols-4">
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Năm Chuyển Giao' : 'Estate Year'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[var(--zw-gold)]">
                    {`Y${activePt.year} · ${activePt.calendarYear}`}
                  </div>
                </div>
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Family Trust (Thực)' : 'Family Trust (Real)'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[var(--zw-emerald)]">
                    {formatCompactCurrency(activePt.trustRealVnd, currency, locale)}
                  </div>
                </div>
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Thanh Lý TT (Thực)' : 'Direct Liq. (Real)'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[var(--zw-crimson)]">
                    {formatCompactCurrency(activePt.directRealVnd, currency, locale)}
                  </div>
                </div>
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Lợi Ích Trust (Thực)' : 'Trust Alpha (Real)'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[var(--zw-ink)]">
                    {formatCompactCurrency(activePt.realAdvantageVnd, currency, locale, {
                      signed: true,
                    })}
                  </div>
                </div>
              </div>

              {/* Interactive SVG Multi-Decade Real Purchasing Power Chart */}
              <div className="overflow-hidden rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)]/55 p-2">
                <svg
                  viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                  className="h-auto w-full cursor-crosshair select-none"
                  role="img"
                  aria-label={
                    locale === 'vi'
                      ? 'Biểu đồ sức mua thực 25 năm giữa Family Trust và Thanh Lý Trực Tiếp'
                      : '25-Year Real Purchasing Power Comparison: Family Trust vs Direct Liquidation'
                  }
                  data-testid="estate-transfer-svg"
                  onMouseMove={handleSvgPointer}
                  onClick={handleSvgPointer}
                >
                  <defs>
                    <linearGradient id="zwEstatePreserveBand" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0B3D2E" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#A67C2E" stopOpacity="0.10" />
                    </linearGradient>
                    <linearGradient id="zwEstateInflationBand" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#A67C2E" stopOpacity="0.14" />
                      <stop offset="100%" stopColor="#A67C2E" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Gridlines */}
                  {yTicks.map((tk, idx) => (
                    <g key={idx}>
                      <line
                        x1={PAD.left}
                        y1={tk.y}
                        x2={PAD.left + PLOT_W}
                        y2={tk.y}
                        stroke="currentColor"
                        strokeOpacity="0.10"
                        strokeDasharray={idx === 0 ? undefined : '3 4'}
                      />
                      <text
                        x={PAD.left - 8}
                        y={tk.y + 3.5}
                        textAnchor="end"
                        className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[9.5px]"
                      >
                        {formatCompactCurrency(tk.val, currency, locale)}
                      </text>
                    </g>
                  ))}

                  {/* X Axis Calendar Years */}
                  {xTicks.map((yr) => (
                    <text
                      key={yr}
                      x={xScale(yr)}
                      y={CHART_H - 10}
                      textAnchor={yr === 0 ? 'start' : yr === maxYear ? 'end' : 'middle'}
                      className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[9.5px]"
                    >
                      {`Y${yr} · ${series[yr]?.calendarYear ?? ''}`}
                    </text>
                  ))}

                  {/* Inflation Erosion & Generational Wealth Preservation Bands */}
                  <path d={inflationBand} fill="url(#zwEstateInflationBand)" />
                  <path d={preservationBand} fill="url(#zwEstatePreserveBand)" />

                  {/* Nominal Trust Reference */}
                  <path
                    d={trustNominalPath}
                    fill="none"
                    stroke="var(--zw-gold)"
                    strokeWidth="1.5"
                    strokeDasharray="5 4"
                    strokeOpacity="0.8"
                  />

                  {/* Direct Liquidation Real Purchasing Power */}
                  <path
                    d={directRealPath}
                    fill="none"
                    stroke="var(--zw-crimson)"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  />

                  {/* Structured Family Trust Real Purchasing Power */}
                  <path
                    d={trustRealPath}
                    fill="none"
                    stroke="var(--zw-emerald)"
                    strokeWidth="2.9"
                    strokeLinecap="round"
                  />

                  {/* Interactive Vertical Crosshair */}
                  <line
                    x1={xScale(activePt.year)}
                    y1={PAD.top}
                    x2={xScale(activePt.year)}
                    y2={PAD.top + PLOT_H}
                    stroke="var(--zw-gold)"
                    strokeOpacity="0.7"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={xScale(activePt.year)}
                    cy={yScale(activePt.trustNominalVnd)}
                    r="3.8"
                    fill="var(--zw-gold)"
                    stroke="var(--zw-svg-ring-stroke)"
                    strokeWidth="1.4"
                  />
                  <circle
                    cx={xScale(activePt.year)}
                    cy={yScale(activePt.trustRealVnd)}
                    r="5.2"
                    fill="var(--zw-emerald)"
                    stroke="var(--zw-svg-ring-stroke)"
                    strokeWidth="1.8"
                  />
                  <circle
                    cx={xScale(activePt.year)}
                    cy={yScale(activePt.directRealVnd)}
                    r="4.2"
                    fill="var(--zw-crimson)"
                    stroke="var(--zw-svg-ring-stroke)"
                    strokeWidth="1.4"
                  />
                </svg>
              </div>

              {/* Legend + Touch Scrubber */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-[var(--zw-ink-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--zw-emerald)]" />
                    {locale === 'vi' ? 'Family Holding / Trust (Thực)' : 'Family Trust (Real)'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--zw-crimson)]" />
                    {locale === 'vi' ? 'Thanh Lý Trực Tiếp (Thực)' : 'Direct Liquidation (Real)'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3.5 border-t-2 border-dashed border-[var(--zw-gold)]" />
                    {locale === 'vi' ? 'Trust Danh Nghĩa (Trước Lạm Phát)' : 'Trust Nominal (Pre-Inflation)'}
                  </span>
                </div>

                <div className="flex items-center gap-2 sm:w-44">
                  <label
                    htmlFor="estate-year-scrubber"
                    className="shrink-0 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]"
                  >
                    {`Y${activePt.year}/${maxYear}`}
                  </label>
                  <input
                    id="estate-year-scrubber"
                    type="range"
                    min={0}
                    max={maxYear}
                    step={1}
                    value={clampedYear}
                    onChange={(e) => setActiveYear(Number(e.target.value))}
                    aria-label="Inspect estate horizon year"
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, var(--zw-forest) ${(clampedYear / maxYear) * 100}%, var(--zw-border) ${(clampedYear / maxYear) * 100}%)`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Bottom Per-Heir & Philanthropic Endowment Real Purchasing Power Schedule */}
            <div className="mt-5 border-t border-[var(--zw-border)] pt-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
                  <FileTextIcon className="h-3.5 w-3.5 text-[var(--zw-gold)]" />
                  <span>
                    {locale === 'vi'
                      ? `Bảng Sức Mua Thực Theo Người Thừa Kế (Năm ${input.horizonYears})`
                      : `Per-Heir Real Purchasing Power Schedule (Year ${input.horizonYears})`}
                  </span>
                </div>
                <span className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                  {locale === 'vi' ? 'Đã chiết khấu lạm phát' : 'Inflation-adjusted'}
                </span>
              </div>

              {/* Desktop Ledger Table */}
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--zw-border)] font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--zw-ink-muted)]">
                      <th className="py-2 pr-2">{locale === 'vi' ? 'Thụ Hưởng' : 'Beneficiary'}</th>
                      <th className="px-2 py-2 text-right">{locale === 'vi' ? 'Tỷ Trọng' : 'Share'}</th>
                      <th className="px-2 py-2 text-right">
                        {locale === 'vi' ? 'Trực Tiếp (Thực)' : 'Direct (Real)'}
                      </th>
                      <th className="px-2 py-2 text-right">
                        {locale === 'vi' ? 'Family Trust (Thực)' : 'Trust (Real)'}
                      </th>
                      <th className="py-2 pl-2 text-right">
                        {locale === 'vi' ? 'Bảo Toàn Thêm' : 'Trust Uplift'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--zw-border)] font-mono-tabular">
                    {result.heirs.map((heir) => (
                      <tr key={heir.id} data-testid={`estate-row-${heir.id}`}>
                        <td className="py-2 pr-2 font-sans font-semibold text-[var(--zw-ink)]">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-xs"
                              style={{ backgroundColor: heir.color }}
                            />
                            <span>{heir.label[locale]}</span>
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right font-semibold text-[var(--zw-ink)]">
                          {`${heir.sharePct}%`}
                        </td>
                        <td className="px-2 py-2 text-right text-[var(--zw-ink-muted)]">
                          {formatCompactCurrency(heir.directFinalRealVnd, currency, locale)}
                        </td>
                        <td className="px-2 py-2 text-right font-bold text-[var(--zw-emerald)]">
                          {formatCompactCurrency(heir.trustFinalRealVnd, currency, locale)}
                        </td>
                        <td
                          className={`py-2 pl-2 text-right font-bold ${
                            heir.trustAdvantageRealVnd >= 0
                              ? 'text-[var(--zw-gold)]'
                              : 'text-[var(--zw-crimson)]'
                          }`}
                        >
                          {formatCompactCurrency(heir.trustAdvantageRealVnd, currency, locale, {
                            signed: true,
                          })}
                        </td>
                      </tr>
                    ))}
                    <tr data-testid="estate-row-philanthropy" className="bg-[var(--zw-surface-elevated)]/40">
                      <td className="py-2 pr-2 font-sans font-semibold text-[var(--zw-ink)]">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{ backgroundColor: result.philanthropy.color }}
                          />
                          <span>
                            {locale === 'vi'
                              ? 'Quỹ Thiện Nguyện Gia Tộc'
                              : 'Philanthropic Endowment'}
                          </span>
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right font-semibold text-[var(--zw-ink)]">
                        {`${result.philanthropy.sharePct}%`}
                      </td>
                      <td className="px-2 py-2 text-right text-[var(--zw-ink-muted)]">
                        {formatCompactCurrency(result.philanthropy.directFinalRealVnd, currency, locale)}
                      </td>
                      <td className="px-2 py-2 text-right font-bold text-[var(--zw-emerald)]">
                        {formatCompactCurrency(result.philanthropy.trustFinalRealVnd, currency, locale)}
                      </td>
                      <td className="py-2 pl-2 text-right font-bold text-[var(--zw-gold)]">
                        {formatCompactCurrency(result.philanthropy.trustAdvantageRealVnd, currency, locale, {
                          signed: true,
                        })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Mobile Compact Cards (0px overflow at 390px) */}
              <div className="space-y-2 sm:hidden">
                {result.heirs.map((heir) => (
                  <div
                    key={heir.id}
                    className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/55 p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1.5 font-semibold text-[var(--zw-ink)]">
                        <span
                          className="h-2 w-2 rounded-xs"
                          style={{ backgroundColor: heir.color }}
                        />
                        {heir.label[locale]}
                      </span>
                      <span className="font-mono-tabular font-bold text-[var(--zw-ink)]">
                        {`${heir.sharePct}%`}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between font-mono-tabular text-[11px]">
                      <span className="text-[var(--zw-emerald)] font-bold">
                        {`Trust: ${formatCompactCurrency(heir.trustFinalRealVnd, currency, locale)}`}
                      </span>
                      <span className="text-[var(--zw-gold)] font-semibold">
                        {formatCompactCurrency(heir.trustAdvantageRealVnd, currency, locale, {
                          signed: true,
                        })}
                      </span>
                    </div>
                  </div>
                ))}
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/75 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--zw-ink)]">
                      {locale === 'vi' ? 'Quỹ Thiện Nguyện' : 'Philanthropic Endowment'}
                    </span>
                    <span className="font-mono-tabular font-bold text-[var(--zw-ink)]">
                      {`${result.philanthropy.sharePct}%`}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between font-mono-tabular text-[11px]">
                    <span className="font-bold text-[var(--zw-emerald)]">
                      {`Trust: ${formatCompactCurrency(result.philanthropy.trustFinalRealVnd, currency, locale)}`}
                    </span>
                    <span className="font-semibold text-[var(--zw-gold)]">
                      {formatCompactCurrency(result.philanthropy.trustAdvantageRealVnd, currency, locale, {
                        signed: true,
                      })}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const EstateTransferStudio = memo(EstateTransferStudioInner);
export default EstateTransferStudio;
