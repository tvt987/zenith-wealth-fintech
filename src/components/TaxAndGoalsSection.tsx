import type { CopyDictionary } from '../i18n/translations';
import type {
  Currency,
  LifeGoal,
  Locale,
  MultiGoalPlanResult,
  VietnamTaxConfig,
  VietnamTaxDragResult,
} from '../types/wealth';
import { formatCompactCurrency, formatPercent } from '../engines/format';
import { CheckIcon, ScaleIcon, SyncIcon, TargetIcon } from './Icons';

interface TaxAndGoalsSectionProps {
  t: CopyDictionary;
  locale: Locale;
  currency: Currency;
  taxConfig: VietnamTaxConfig;
  taxResult: VietnamTaxDragResult;
  goalsResult: MultiGoalPlanResult;
  onUpdateTaxConfig: (patch: Partial<VietnamTaxConfig>) => void;
  onUpdateGoal: (goalId: string, patch: Partial<LifeGoal>) => void;
  onSyncRetirementGoal: () => void;
}

const TAX_W = 540;
const TAX_H = 216;
const TAX_PAD = { top: 16, right: 18, bottom: 30, left: 66 };
const TAX_PLOT_W = TAX_W - TAX_PAD.left - TAX_PAD.right;
const TAX_PLOT_H = TAX_H - TAX_PAD.top - TAX_PAD.bottom;

function categoryTag(category: LifeGoal['category'], locale: Locale): string {
  if (category === 'real-estate') return locale === 'vi' ? 'BẤT ĐỘNG SẢN' : 'REAL ESTATE';
  if (category === 'tuition') return locale === 'vi' ? 'DU HỌC QUỐC TẾ' : 'OVERSEAS TUITION';
  return locale === 'vi' ? 'HƯU TRÍ FIRE' : 'RETIREMENT FIRE';
}

function categoryAccent(category: LifeGoal['category']): string {
  if (category === 'real-estate') return '#d4a853';
  if (category === 'tuition') return '#06b6d4';
  return '#10b981';
}

export function TaxAndGoalsSection({
  t,
  locale,
  currency,
  taxConfig,
  taxResult,
  goalsResult,
  onUpdateTaxConfig,
  onUpdateGoal,
  onSyncRetirementGoal,
}: TaxAndGoalsSectionProps) {
  const { series } = taxResult;
  const maxYear = Math.max(1, series.length - 1);
  const maxVal = Math.max(1, taxResult.finalGrossWealthVnd * 1.08);

  const xScale = (yr: number) => TAX_PAD.left + (yr / maxYear) * TAX_PLOT_W;
  const yScale = (val: number) =>
    TAX_PAD.top + TAX_PLOT_H - (Math.max(0, val) / maxVal) * TAX_PLOT_H;

  const grossPath = series
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(pt.grossWealthVnd).toFixed(1)}`)
    .join(' ');
  const optPath = series
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(pt.optimizedWealthVnd).toFixed(1)}`)
    .join(' ');
  const netPath = series
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(pt.netWealthVnd).toFixed(1)}`)
    .join(' ');

  // Shaded alpha band between Zenith Optimized and Current High-Drag path
  const alphaBandPath = [
    ...series.map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(pt.optimizedWealthVnd).toFixed(1)}`,
    ),
    ...series
      .slice()
      .reverse()
      .map(
        (pt) => `L ${xScale(pt.year).toFixed(1)} ${yScale(pt.netWealthVnd).toFixed(1)}`,
      ),
    'Z',
  ].join(' ');

  const yTicks = [0, 0.33, 0.66, 1].map((r) => ({
    val: maxVal * r,
    y: yScale(maxVal * r),
  }));
  const xTicks = [0, Math.round(maxYear * 0.5), maxYear];

  // Drag component shares for stacked bar
  const dragTotal = Math.max(1, taxResult.totalWealthDragVnd);
  const transferShare = (taxResult.cumulativeTransferTaxVnd / dragTotal) * 100;
  const dividendShare = (taxResult.cumulativeDividendTaxVnd / dragTotal) * 100;
  const terShare = (taxResult.cumulativeTerFeeVnd / dragTotal) * 100;
  const oppShare = Math.max(0, 100 - transferShare - dividendShare - terShare);

  return (
    <section
      id="tax-goals"
      className="scroll-mt-20 border-b border-[var(--zw-border)] bg-[var(--zw-bg)] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Title */}
        <div className="max-w-3xl">
          <p className="font-mono-tabular text-[11px] font-semibold tracking-[0.16em] text-[var(--zw-gold)]">
            {t.taxGoalsTag}
          </p>
          <h2 className="font-editorial mt-1.5 text-3xl font-semibold tracking-tight text-[var(--zw-ink)] sm:text-4xl">
            {t.taxGoalsTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--zw-ink-muted)]">
            {t.taxGoalsDesc}
          </p>
        </div>

        <div className="mt-7 grid gap-6 lg:grid-cols-12">
          {/* LEFT 6 COLS: Vietnam Tax & Fee Drag Optimizer */}
          <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--zw-border)] pb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ScaleIcon className="h-4 w-4 shrink-0 text-[var(--zw-gold)]" />
                    <h3 className="text-sm font-bold text-[var(--zw-ink)] sm:text-[15px]">
                      {t.taxPanelTitle}
                    </h3>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--zw-ink-muted)]">
                    {t.taxPanelSubtitle}
                  </p>
                </div>

                {/* Quick Fee Regime Presets */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    data-testid="tax-preset-active"
                    onClick={() => onUpdateTaxConfig({ fundTerPct: 1.85, annualTurnoverPct: 50 })}
                    className={`cursor-pointer rounded-md border px-2 py-1 font-mono-tabular text-[10px] font-semibold transition-colors ${
                      taxConfig.fundTerPct >= 1.5
                        ? 'border-[#f43f5e]/50 bg-[#f43f5e]/12 text-[#f43f5e]'
                        : 'border-[var(--zw-border)] text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                    }`}
                  >
                    Active 1.85%
                  </button>
                  <button
                    type="button"
                    data-testid="tax-preset-etf"
                    onClick={() => onUpdateTaxConfig({ fundTerPct: 0.35, annualTurnoverPct: 15 })}
                    className={`cursor-pointer rounded-md border px-2 py-1 font-mono-tabular text-[10px] font-semibold transition-colors ${
                      taxConfig.fundTerPct <= 0.5
                        ? 'border-[#10b981]/50 bg-[#10b981]/12 text-[#10b981]'
                        : 'border-[var(--zw-border)] text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                    }`}
                  >
                    ETF 0.35%
                  </button>
                </div>
              </div>

              {/* Statutory Vietnam Tax Rate Pills */}
              <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[10px]">
                <span className="rounded-md border border-[#d4a853]/35 bg-[#d4a853]/10 px-2 py-1 font-semibold text-[var(--zw-gold)]">
                  {`VN TRANSFER TAX: ${taxConfig.securitiesTransferTaxPct.toFixed(1)}%`}
                </span>
                <span className="rounded-md border border-[#06b6d4]/35 bg-[#06b6d4]/10 px-2 py-1 font-semibold text-[#06b6d4]">
                  {`VN DIVIDEND PIT: ${taxConfig.dividendWithholdingTaxPct.toFixed(1)}%`}
                </span>
                <span className="rounded-md border border-[#10b981]/35 bg-[#10b981]/10 px-2 py-1 font-semibold text-[#10b981]">
                  {`ZENITH OPT TER: ${taxConfig.optimizedTerPct.toFixed(2)}%`}
                </span>
              </div>

              {/* 3 Interactive Tax/Fee Drag Sliders */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="tax-horizon" className="text-[var(--zw-ink-muted)]">
                      {t.taxHorizonLabel}
                    </label>
                    <span className="font-mono-tabular font-bold text-[var(--zw-ink)]">
                      {`${taxConfig.horizonYears} ${t.yearsUnit}`}
                    </span>
                  </div>
                  <input
                    id="tax-horizon"
                    data-testid="tax-horizon-slider"
                    type="range"
                    min={10}
                    max={30}
                    step={1}
                    value={taxConfig.horizonYears}
                    onChange={(e) => onUpdateTaxConfig({ horizonYears: Number(e.target.value) })}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, #d4a853 ${((taxConfig.horizonYears - 10) / 20) * 100}%, rgba(148,163,184,0.22) ${((taxConfig.horizonYears - 10) / 20) * 100}%)`,
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="tax-turnover" className="text-[var(--zw-ink-muted)]">
                      {t.taxTurnoverLabel}
                    </label>
                    <span className="font-mono-tabular font-bold text-[var(--zw-ink)]">
                      {`${taxConfig.annualTurnoverPct}%`}
                    </span>
                  </div>
                  <input
                    id="tax-turnover"
                    data-testid="tax-turnover-slider"
                    type="range"
                    min={5}
                    max={100}
                    step={5}
                    value={taxConfig.annualTurnoverPct}
                    onChange={(e) =>
                      onUpdateTaxConfig({ annualTurnoverPct: Number(e.target.value) })
                    }
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, #06b6d4 ${((taxConfig.annualTurnoverPct - 5) / 95) * 100}%, rgba(148,163,184,0.22) ${((taxConfig.annualTurnoverPct - 5) / 95) * 100}%)`,
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="tax-ter" className="text-[var(--zw-ink-muted)]">
                      {t.taxFundTerLabel}
                    </label>
                    <span className="font-mono-tabular font-bold text-[#f43f5e]">
                      {`${taxConfig.fundTerPct.toFixed(2)}%`}
                    </span>
                  </div>
                  <input
                    id="tax-ter"
                    data-testid="tax-ter-slider"
                    type="range"
                    min={0.15}
                    max={2.5}
                    step={0.05}
                    value={taxConfig.fundTerPct}
                    onChange={(e) => onUpdateTaxConfig({ fundTerPct: Number(e.target.value) })}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, #f43f5e ${((taxConfig.fundTerPct - 0.15) / 2.35) * 100}%, rgba(148,163,184,0.22) ${((taxConfig.fundTerPct - 0.15) / 2.35) * 100}%)`,
                    }}
                  />
                </div>
              </div>

              {/* Dual-Curve Tax & Fee Compounding SVG Chart */}
              <div className="overflow-hidden rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)]/65 p-2">
                <svg
                  viewBox={`0 0 ${TAX_W} ${TAX_H}`}
                  className="h-auto w-full select-none"
                  role="img"
                  aria-label={t.taxPanelTitle}
                  data-testid="vietnam-tax-drag-svg"
                >
                  <defs>
                    <linearGradient id="zwTaxAlphaBand" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0.06" />
                    </linearGradient>
                  </defs>

                  {yTicks.map((tk, idx) => (
                    <g key={idx}>
                      <line
                        x1={TAX_PAD.left}
                        y1={tk.y}
                        x2={TAX_PAD.left + TAX_PLOT_W}
                        y2={tk.y}
                        stroke="currentColor"
                        strokeOpacity="0.10"
                        strokeDasharray="3 4"
                      />
                      <text
                        x={TAX_PAD.left - 8}
                        y={tk.y + 3.5}
                        textAnchor="end"
                        className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[9.5px]"
                      >
                        {formatCompactCurrency(tk.val, currency, locale)}
                      </text>
                    </g>
                  ))}

                  {xTicks.map((yr) => (
                    <text
                      key={yr}
                      x={xScale(yr)}
                      y={TAX_H - 8}
                      textAnchor={yr === 0 ? 'start' : yr === maxYear ? 'end' : 'middle'}
                      className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[9.5px]"
                    >
                      {`Y${yr} · ${series[yr]?.calendarYear ?? ''}`}
                    </text>
                  ))}

                  {/* Shaded Tax/Fee Alpha Preserved */}
                  <path d={alphaBandPath} fill="url(#zwTaxAlphaBand)" />

                  {/* Gross Reference */}
                  <path
                    d={grossPath}
                    fill="none"
                    stroke="#d4a853"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                    strokeOpacity="0.75"
                  />
                  {/* Zenith Optimized Net Path */}
                  <path
                    d={optPath}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  {/* Current High-Drag Net Path */}
                  <path
                    d={netPath}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  />
                </svg>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[10px] text-[var(--zw-ink-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3 border-t-2 border-dashed border-[#d4a853]" />
                    {locale === 'vi' ? 'Gộp (0% Thuế/Phí)' : 'Gross (0-Drag)'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#10b981]" />
                    {locale === 'vi' ? 'Zenith ETF Tối Ưu Thuế' : 'Zenith Tax-Optimized ETF'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#f43f5e]" />
                    {locale === 'vi' ? 'Sau Thuế VN + TER Hiện Tại' : 'After VN Tax + Current TER'}
                  </span>
                </div>
              </div>

              {/* Stacked Cost Drag Composition Bar */}
              <div className="space-y-2">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--zw-surface-elevated)]">
                  <div
                    style={{ width: `${Math.max(1, transferShare)}%` }}
                    className="bg-[#d4a853]"
                    title="0.1% Transfer Tax"
                  />
                  <div
                    style={{ width: `${Math.max(1, dividendShare)}%` }}
                    className="bg-[#06b6d4]"
                    title="5% Dividend Withholding"
                  />
                  <div
                    style={{ width: `${Math.max(1, terShare)}%` }}
                    className="bg-[#f43f5e]"
                    title="Fund TER Fees"
                  />
                  <div
                    style={{ width: `${Math.max(1, oppShare)}%` }}
                    className="bg-[#8b5cf6]"
                    title="Compounding Opportunity Loss"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono-tabular text-[10px] sm:grid-cols-4">
                  <div>
                    <span className="text-[var(--zw-gold)]">{t.taxTransferLabel.split(' ')[0]} 0.1%</span>
                    <div className="font-bold text-[var(--zw-ink)]">
                      {formatCompactCurrency(taxResult.cumulativeTransferTaxVnd, currency, locale)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#06b6d4]">PIT 5.0%</span>
                    <div className="font-bold text-[var(--zw-ink)]">
                      {formatCompactCurrency(taxResult.cumulativeDividendTaxVnd, currency, locale)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#f43f5e]">Fund TER</span>
                    <div className="font-bold text-[var(--zw-ink)]">
                      {formatCompactCurrency(taxResult.cumulativeTerFeeVnd, currency, locale)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#a78bfa]">
                      {locale === 'vi' ? 'Lãi Kép Mất' : 'Lost Growth'}
                    </span>
                    <div className="font-bold text-[var(--zw-ink)]">
                      {formatCompactCurrency(
                        taxResult.compoundingOpportunityLossVnd,
                        currency,
                        locale,
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Highlight KPIs */}
            <div className="mt-4 grid grid-cols-3 gap-2.5 border-t border-[var(--zw-border)] pt-4">
              <div className="rounded-xl border border-[#10b981]/35 bg-[#10b981]/10 p-2.5">
                <div className="text-[10px] text-[var(--zw-ink-muted)]">{t.taxAlphaSavedLabel}</div>
                <div
                  data-testid="tax-alpha-saved"
                  className="mt-0.5 font-mono-tabular text-sm font-bold text-[#10b981] sm:text-base"
                >
                  {formatCompactCurrency(taxResult.zenithTaxAlphaSavedVnd, currency, locale, {
                    signed: true,
                  })}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-2.5">
                <div className="text-[10px] text-[var(--zw-ink-muted)]">{t.taxTotalDragLabel}</div>
                <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[#f43f5e] sm:text-base">
                  {`-${formatCompactCurrency(taxResult.totalWealthDragVnd, currency, locale)}`}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-2.5">
                <div className="text-[10px] text-[var(--zw-ink-muted)]">{t.taxAnnualBpsLabel}</div>
                <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[var(--zw-ink)] sm:text-base">
                  {`${taxResult.currentAnnualDragBps} → ${taxResult.optimizedAnnualDragBps} bps`}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT 6 COLS: Multi-Milestone Life Goals Planner (Retirement + Overseas Tuition + Real Estate) */}
          <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--zw-border)] pb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <TargetIcon className="h-4 w-4 shrink-0 text-[#06b6d4]" />
                    <h3 className="text-sm font-bold text-[var(--zw-ink)] sm:text-[15px]">
                      {t.goalsPanelTitle}
                    </h3>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--zw-ink-muted)]">
                    {t.goalsPanelSubtitle}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="sync-retirement-goal-btn"
                  onClick={onSyncRetirementGoal}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d4a853]/45 bg-[#d4a853]/12 px-2.5 py-1.5 text-[10px] font-semibold text-[var(--zw-gold)] transition-colors hover:bg-[#d4a853] hover:text-[#070a0f]"
                >
                  <SyncIcon className="h-3 w-3" />
                  <span>{t.goalsSyncFireBtn}</span>
                </button>
              </div>

              {/* 3 Multi-Goal Summary Counters */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-2.5">
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Mục Tiêu Đạt Chuẩn' : 'Funded Milestones'}
                  </div>
                  <div
                    data-testid="goals-funded-count"
                    className="mt-0.5 font-mono-tabular text-base font-bold text-[#10b981]"
                  >
                    {`${goalsResult.fullyFundedCount} / ${goalsResult.totalEnabledCount}`}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-2.5">
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Tổng Mục Tiêu (Thực)' : 'Total Goals (Real)'}
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-base font-bold text-[var(--zw-gold)]">
                    {formatCompactCurrency(goalsResult.totalGoalsRealVnd, currency, locale)}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-2.5">
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Tài Sản Dư Sau Mục Tiêu' : 'Post-Goals Net Corpus'}
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-base font-bold text-[#06b6d4]">
                    {formatCompactCurrency(goalsResult.residualWealthRealVnd, currency, locale)}
                  </div>
                </div>
              </div>

              {/* 3 Interactive Editable Milestone Cards */}
              <div className="space-y-3">
                {goalsResult.evaluations.map((ev) => {
                  const accent = categoryAccent(ev.goal.category);
                  const cappedPct = Math.min(100, Math.max(0, ev.fundedRatioPct));
                  const statusClass =
                    ev.status === 'FULLY_FUNDED'
                      ? 'border-[#10b981]/40 bg-[#10b981]/15 text-[#10b981]'
                      : ev.status === 'ON_TRACK'
                        ? 'border-[#d4a853]/40 bg-[#d4a853]/15 text-[var(--zw-gold)]'
                        : 'border-[#f43f5e]/40 bg-[#f43f5e]/15 text-[#f43f5e]';

                  const statusText =
                    ev.status === 'FULLY_FUNDED'
                      ? locale === 'vi'
                        ? 'ĐỦ VỐN'
                        : 'FUNDED'
                      : ev.status === 'ON_TRACK'
                        ? locale === 'vi'
                          ? 'GẦN ĐẠT'
                          : 'ON TRACK'
                        : locale === 'vi'
                          ? 'THIẾU HỤT'
                          : 'GAP';

                  const maxAmount = ev.goal.category === 'retirement' ? 50_000_000_000 : 18_000_000_000;
                  const minAmount = ev.goal.category === 'retirement' ? 5_000_000_000 : 1_000_000_000;
                  const amountStep = 500_000_000;

                  return (
                    <div
                      key={ev.goal.id}
                      data-testid={`goal-card-${ev.goal.category}`}
                      className={`rounded-xl border p-3.5 transition-all ${
                        ev.goal.enabled
                          ? 'border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/55'
                          : 'border-[var(--zw-border)]/50 bg-[var(--zw-bg)]/40 opacity-60'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={ev.goal.enabled}
                              onChange={(e) =>
                                onUpdateGoal(ev.goal.id, { enabled: e.target.checked })
                              }
                              aria-label={`Toggle ${ev.goal.title[locale]}`}
                              className="h-3.5 w-3.5 cursor-pointer accent-[#d4a853]"
                            />
                            <span
                              className="rounded px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold tracking-wider"
                              style={{
                                backgroundColor: `${accent}20`,
                                color: accent,
                              }}
                            >
                              {categoryTag(ev.goal.category, locale)}
                            </span>
                            <span className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                              {`${ev.targetCalendarYear} (+${ev.goal.targetYearOffset}Y)`}
                            </span>
                          </div>
                          <div className="mt-1 text-xs font-bold text-[var(--zw-ink)]">
                            {ev.goal.title[locale]}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-xs font-bold text-[var(--zw-ink)]">
                            {formatPercent(Math.min(999, ev.fundedRatioPct), 0)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold ${statusClass}`}
                          >
                            {ev.status === 'FULLY_FUNDED' && <CheckIcon className="h-2.5 w-2.5" />}
                            {statusText}
                          </span>
                        </div>
                      </div>

                      {/* Funding Ratio Bar */}
                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--zw-bg)]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(3, cappedPct)}%`,
                            backgroundColor:
                              ev.status === 'FULLY_FUNDED'
                                ? '#10b981'
                                : ev.status === 'ON_TRACK'
                                  ? '#d4a853'
                                  : '#f43f5e',
                          }}
                        />
                      </div>

                      {/* Quick Inline Sliders for Target Amount & Horizon Year */}
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-[var(--zw-ink-muted)]">
                              {locale === 'vi' ? 'Mục Tiêu (Giá Trị Thực)' : 'Target (Real Value)'}
                            </span>
                            <span className="font-mono-tabular font-bold text-[var(--zw-ink)]">
                              {formatCompactCurrency(ev.goal.targetAmountRealVnd, currency, locale)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={minAmount}
                            max={maxAmount}
                            step={amountStep}
                            value={ev.goal.targetAmountRealVnd}
                            aria-label={`${ev.goal.title[locale]} target amount`}
                            onChange={(e) =>
                              onUpdateGoal(ev.goal.id, {
                                targetAmountRealVnd: Number(e.target.value),
                              })
                            }
                            className="zw-slider"
                            style={{
                              background: `linear-gradient(to right, ${accent} ${((ev.goal.targetAmountRealVnd - minAmount) / (maxAmount - minAmount)) * 100}%, rgba(148,163,184,0.22) ${((ev.goal.targetAmountRealVnd - minAmount) / (maxAmount - minAmount)) * 100}%)`,
                            }}
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-[var(--zw-ink-muted)]">
                              {locale === 'vi' ? 'Năm Đạt Mục Tiêu' : 'Target Year'}
                            </span>
                            <span className="font-mono-tabular font-bold text-[var(--zw-ink)]">
                              {`${ev.targetCalendarYear} (${ev.goal.targetYearOffset} ${t.yearsUnit})`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={3}
                            max={30}
                            step={1}
                            value={ev.goal.targetYearOffset}
                            aria-label={`${ev.goal.title[locale]} target year`}
                            onChange={(e) =>
                              onUpdateGoal(ev.goal.id, {
                                targetYearOffset: Number(e.target.value),
                              })
                            }
                            className="zw-slider"
                            style={{
                              background: `linear-gradient(to right, ${accent} ${((ev.goal.targetYearOffset - 3) / 27) * 100}%, rgba(148,163,184,0.22) ${((ev.goal.targetYearOffset - 3) / 27) * 100}%)`,
                            }}
                          />
                        </div>
                      </div>

                      {/* Telemetry Footer: Nominal Cost & Dedicated Sinking DCA */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--zw-border)]/70 pt-2 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                        <span>
                          {locale === 'vi'
                            ? `Danh nghĩa (+${ev.goal.goalInflationPct}%/n): `
                            : `Future Nominal (+${ev.goal.goalInflationPct}%/y): `}
                          <strong className="text-[var(--zw-ink)]">
                            {formatCompactCurrency(ev.futureCostNominalVnd, currency, locale)}
                          </strong>
                        </span>
                        <span>
                          {locale === 'vi' ? 'DCA riêng cần: ' : 'Sinking DCA: '}
                          <strong className="text-[#06b6d4]">
                            {`${formatCompactCurrency(ev.requiredMonthlyDcaVnd, currency, locale)}${locale === 'vi' ? '/th' : '/mo'}`}
                          </strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
