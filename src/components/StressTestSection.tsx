import { useState, type MouseEvent } from 'react';
import type { CopyDictionary } from '../i18n/translations';
import type {
  CrisisRegimeId,
  Currency,
  Locale,
  ResilienceGrade,
  StressTestSuiteResult,
} from '../types/wealth';
import { formatCompactCurrency, formatPercent } from '../engines/format';
import { ActivityIcon, ShieldCheckIcon, SparklesIcon } from './Icons';

interface StressTestSectionProps {
  t: CopyDictionary;
  locale: Locale;
  currency: Currency;
  suite: StressTestSuiteResult;
  onApplyDefensiveHedge: () => void;
  onApplyMaxSharpe: () => void;
}

const CHART_W = 680;
const CHART_H = 264;
const PAD = { top: 20, right: 20, bottom: 34, left: 48 };
const PLOT_W = CHART_W - PAD.left - PAD.right;
const PLOT_H = CHART_H - PAD.top - PAD.bottom;

function gradeBadgeClass(grade: ResilienceGrade): string {
  switch (grade) {
    case 'FORTRESS':
      return 'border-[#10b981]/45 bg-[#10b981]/15 text-[#10b981]';
    case 'RESILIENT':
      return 'border-[#06b6d4]/45 bg-[#06b6d4]/15 text-[#06b6d4]';
    case 'MODERATE':
      return 'border-[#d4a853]/45 bg-[#d4a853]/15 text-[#d4a853]';
    case 'FRAGILE':
      return 'border-[#f43f5e]/45 bg-[#f43f5e]/15 text-[#f43f5e]';
  }
}

function gradeColorHex(grade: ResilienceGrade): string {
  switch (grade) {
    case 'FORTRESS':
      return '#10b981';
    case 'RESILIENT':
      return '#06b6d4';
    case 'MODERATE':
      return '#d4a853';
    case 'FRAGILE':
      return '#f43f5e';
  }
}

export function StressTestSection({
  t,
  locale,
  currency,
  suite,
  onApplyDefensiveHedge,
  onApplyMaxSharpe,
}: StressTestSectionProps) {
  const [selectedRegimeId, setSelectedRegimeId] = useState<CrisisRegimeId>('vn-bear-2022');
  const [activeMonth, setActiveMonth] = useState<number>(10);

  const active =
    suite.regimes.find((r) => r.regime.id === selectedRegimeId) ?? suite.regimes[0];

  const maxMonth = active.monthlyPath.length - 1;
  const clampedMonth = Math.min(maxMonth, Math.max(0, activeMonth));
  const activePoint = active.monthlyPath[clampedMonth] ?? active.monthlyPath[0];

  // Dynamic Y bounds covering all 3 curves cleanly
  let minIdx = 90;
  let maxIdx = 110;
  for (const pt of active.monthlyPath) {
    minIdx = Math.min(minIdx, pt.portfolioIndex, pt.benchmarkIndex, pt.maxSharpeIndex);
    maxIdx = Math.max(maxIdx, pt.portfolioIndex, pt.benchmarkIndex, pt.maxSharpeIndex);
  }
  const yMin = Math.max(30, Math.floor((minIdx - 6) / 10) * 10);
  const yMax = Math.ceil((maxIdx + 6) / 10) * 10;

  const xScale = (month: number) => PAD.left + (month / Math.max(1, maxMonth)) * PLOT_W;
  const yScale = (val: number) =>
    PAD.top + PLOT_H - ((Math.min(yMax, Math.max(yMin, val)) - yMin) / Math.max(1, yMax - yMin)) * PLOT_H;

  const buildPath = (getter: (idx: number) => number) =>
    active.monthlyPath
      .map(
        (pt, i) =>
          `${i === 0 ? 'M' : 'L'} ${xScale(pt.month).toFixed(1)} ${yScale(getter(i)).toFixed(1)}`,
      )
      .join(' ');

  const portfolioLine = buildPath((i) => active.monthlyPath[i].portfolioIndex);
  const benchmarkLine = buildPath((i) => active.monthlyPath[i].benchmarkIndex);
  const maxSharpeLine = buildPath((i) => active.monthlyPath[i].maxSharpeIndex);

  // Shaded underwater drawdown area between 100 baseline and portfolio index (clamped <= 100)
  const baselineY = yScale(100);
  const underwaterArea = [
    `M ${xScale(0).toFixed(1)} ${baselineY.toFixed(1)}`,
    ...active.monthlyPath.map(
      (pt) =>
        `L ${xScale(pt.month).toFixed(1)} ${yScale(Math.min(100, pt.portfolioIndex)).toFixed(1)}`,
    ),
    `L ${xScale(maxMonth).toFixed(1)} ${baselineY.toFixed(1)}`,
    'Z',
  ].join(' ');

  const yTickStep = yMax - yMin <= 60 ? 15 : 20;
  const yTicks: number[] = [];
  for (let v = yMin; v <= yMax; v += yTickStep) {
    yTicks.push(v);
  }
  const xTicks = [0, 6, 12, 18, 24, 30, 36];

  const handleSvgPointer = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * CHART_W;
    const clampedX = Math.min(PAD.left + PLOT_W, Math.max(PAD.left, svgX));
    const ratio = (clampedX - PAD.left) / PLOT_W;
    setActiveMonth(Math.round(ratio * maxMonth));
  };

  // Circular resilience gauge math
  const gaugeRadius = 38;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;
  const gaugeOffset =
    gaugeCircumference * (1 - Math.min(100, Math.max(0, active.cashBufferResilienceScore)) / 100);
  const gaugeColor = gradeColorHex(active.resilienceGrade);

  const handleSelectRegime = (regimeId: CrisisRegimeId) => {
    setSelectedRegimeId(regimeId);
    const next = suite.regimes.find((r) => r.regime.id === regimeId);
    if (next) {
      setActiveMonth(next.regime.troughMonth);
    }
  };

  return (
    <section
      id="stress-test"
      className="scroll-mt-20 border-b border-[var(--zw-border)] bg-[var(--zw-surface)]/35 py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header Band */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono-tabular text-[11px] font-semibold tracking-[0.16em] text-[var(--zw-gold)]">
              {t.stressTag}
            </p>
            <h2 className="font-editorial mt-1.5 text-3xl font-semibold tracking-tight text-[var(--zw-ink)] sm:text-4xl">
              {t.stressTitle}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--zw-ink-muted)]">
              {t.stressDesc}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3.5 py-2">
              <ShieldCheckIcon className="h-4 w-4 text-[#10b981]" />
              <div className="text-left">
                <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--zw-ink-muted)]">
                  {locale === 'vi' ? 'Điểm Sức Bền 4 Chế Độ' : '4-Regime Resilience'}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="stress-suite-score"
                    className="font-mono-tabular text-sm font-bold text-[var(--zw-ink)]"
                  >
                    {`${suite.averageResilienceScore}/100`}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold ${gradeBadgeClass(suite.overallGrade)}`}
                  >
                    {suite.overallGrade}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Historical Crisis Regime Selector Cards */}
        <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {suite.regimes.map((item) => {
            const isSelected = item.regime.id === active.regime.id;
            return (
              <button
                key={item.regime.id}
                type="button"
                data-testid={`regime-${item.regime.id}`}
                onClick={() => handleSelectRegime(item.regime.id)}
                className={`flex min-w-0 cursor-pointer flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                  isSelected
                    ? 'border-[#d4a853] bg-[var(--zw-surface)] shadow-[0_0_28px_-12px_rgba(212,168,83,0.4)]'
                    : 'border-[var(--zw-border)] bg-[var(--zw-surface)]/70 hover:border-[var(--zw-border-strong)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-[10px] font-bold tracking-wider text-[var(--zw-gold)]">
                      {item.regime.code}
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                      {item.regime.period}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs font-bold leading-snug text-[var(--zw-ink)]">
                    {item.regime.name[locale]}
                  </div>
                </div>

                <div className="mt-3 space-y-2 border-t border-[var(--zw-border)] pt-2.5">
                  <div className="flex items-baseline justify-between gap-2 font-mono-tabular">
                    <span
                      className={`text-base font-bold ${
                        item.maxDrawdownPct < -20
                          ? 'text-[#f43f5e]'
                          : item.maxDrawdownPct < -10
                            ? 'text-[#f59e0b]'
                            : 'text-[#10b981]'
                      }`}
                    >
                      {formatPercent(item.maxDrawdownPct, 1)}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--zw-ink-muted)]">
                      {item.recoveryMonths === 0
                        ? locale === 'vi'
                          ? '0 tháng lỗ'
                          : '0m drawdown'
                        : locale === 'vi'
                          ? `Hồi ${item.recoveryMonths} tháng`
                          : `${item.recoveryMonths}m recovery`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--zw-surface-elevated)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${item.cashBufferResilienceScore}%`,
                          backgroundColor: gradeColorHex(item.resilienceGrade),
                        }}
                      />
                    </div>
                    <span className="font-mono-tabular text-[10px] font-bold text-[var(--zw-ink)]">
                      {`${item.cashBufferResilienceScore}`}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Main Stress Replay Stage: Left SVG Chart (8 cols) + Right Cash Buffer Resilience & Attribution (4 cols) */}
        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          {/* Left: 36-Month Historical Crisis Replay SVG Chart */}
          <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-8">
            <div>
              <div className="flex flex-col gap-2 border-b border-[var(--zw-border)] pb-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ActivityIcon className="h-4 w-4 shrink-0 text-[#f43f5e]" />
                    <h3 className="text-sm font-bold text-[var(--zw-ink)] sm:text-[15px]">
                      {`${active.regime.name[locale]} — ${t.stressChartTitle}`}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--zw-ink-muted)]">
                    {active.regime.summary[locale]}
                  </p>
                </div>
                <span
                  data-testid="active-regime-badge"
                  className="shrink-0 rounded-md border border-[#d4a853]/35 bg-[#d4a853]/12 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[var(--zw-gold)]"
                >
                  {`TROUGH M${active.regime.troughMonth}`}
                </span>
              </div>

              {/* Hover Telemetry Bar */}
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/70 p-2.5 sm:grid-cols-4">
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Tháng Quan Sát' : 'Replay Month'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[var(--zw-gold)]">
                    {`M${activePoint.month} / 36`}
                  </div>
                </div>
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Danh Mục Của Bạn' : 'Your Portfolio'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[#06b6d4]">
                    {`${activePoint.portfolioIndex.toFixed(1)} (${formatPercent(activePoint.portfolioIndex - 100, 1, true)})`}
                  </div>
                </div>
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Max Sharpe' : 'Max Sharpe'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[#10b981]">
                    {`${activePoint.maxSharpeIndex.toFixed(1)} (${formatPercent(activePoint.maxSharpeIndex - 100, 1, true)})`}
                  </div>
                </div>
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? '100% Cổ Phiếu' : '100% Equity'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[#f43f5e]">
                    {`${activePoint.benchmarkIndex.toFixed(1)} (${formatPercent(activePoint.benchmarkIndex - 100, 1, true)})`}
                  </div>
                </div>
              </div>

              {/* SVG Chart */}
              <div className="mt-3 overflow-hidden rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)]/65 p-2">
                <svg
                  viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                  className="h-auto w-full cursor-crosshair select-none"
                  role="img"
                  aria-label={t.stressChartTitle}
                  data-testid="stress-replay-svg"
                  onMouseMove={handleSvgPointer}
                  onClick={handleSvgPointer}
                >
                  <defs>
                    <linearGradient id="zwUnderwater" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.06" />
                      <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.28" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal gridlines */}
                  {yTicks.map((val) => (
                    <g key={`sy-${val}`}>
                      <line
                        x1={PAD.left}
                        y1={yScale(val)}
                        x2={PAD.left + PLOT_W}
                        y2={yScale(val)}
                        stroke="currentColor"
                        strokeOpacity={val === 100 ? 0.35 : 0.1}
                        strokeDasharray={val === 100 ? '5 4' : '3 4'}
                      />
                      <text
                        x={PAD.left - 8}
                        y={yScale(val) + 3.5}
                        textAnchor="end"
                        className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[10px]"
                      >
                        {`${val}`}
                      </text>
                    </g>
                  ))}

                  {/* X axis ticks */}
                  {xTicks.map((m) => (
                    <g key={`sx-${m}`}>
                      <text
                        x={xScale(m)}
                        y={CHART_H - 10}
                        textAnchor={m === 0 ? 'start' : m === 36 ? 'end' : 'middle'}
                        className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[10px]"
                      >
                        {`M${m}`}
                      </text>
                    </g>
                  ))}

                  {/* Baseline 100 gold reference line */}
                  <line
                    x1={PAD.left}
                    y1={baselineY}
                    x2={PAD.left + PLOT_W}
                    y2={baselineY}
                    stroke="#d4a853"
                    strokeOpacity="0.55"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />

                  {/* Underwater drawdown shading */}
                  <path d={underwaterArea} fill="url(#zwUnderwater)" />

                  {/* 100% Equity Benchmark */}
                  <path
                    d={benchmarkLine}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="1.8"
                    strokeDasharray="5 4"
                    strokeOpacity="0.85"
                  />

                  {/* Max Sharpe Portfolio */}
                  <path
                    d={maxSharpeLine}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />

                  {/* User Portfolio Replay Curve */}
                  <path
                    d={portfolioLine}
                    fill="none"
                    stroke="#06b6d4"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />

                  {/* Active Crosshair */}
                  <line
                    x1={xScale(activePoint.month)}
                    y1={PAD.top}
                    x2={xScale(activePoint.month)}
                    y2={PAD.top + PLOT_H}
                    stroke="#d4a853"
                    strokeOpacity="0.65"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={xScale(activePoint.month)}
                    cy={yScale(activePoint.benchmarkIndex)}
                    r="4"
                    fill="var(--zw-crimson)"
                    stroke="var(--zw-svg-ring-stroke)"
                    strokeWidth="1.4"
                  />
                  <circle
                    cx={xScale(activePoint.month)}
                    cy={yScale(activePoint.maxSharpeIndex)}
                    r="4.2"
                    fill="var(--zw-emerald)"
                    stroke="var(--zw-svg-ring-stroke)"
                    strokeWidth="1.4"
                  />
                  <circle
                    cx={xScale(activePoint.month)}
                    cy={yScale(activePoint.portfolioIndex)}
                    r="5.2"
                    fill="var(--zw-cyan)"
                    stroke="var(--zw-svg-ring-stroke)"
                    strokeWidth="1.8"
                  />
                </svg>
              </div>

              {/* Compact Chart Legend */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--zw-ink-muted)]">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#06b6d4]" />
                    {locale === 'vi' ? 'Danh Mục Của Bạn' : 'Your Portfolio'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#10b981]" />
                    {locale === 'vi' ? 'Max Sharpe Tangency' : 'Max Sharpe Tangency'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3.5 border-t-2 border-dashed border-[#f43f5e]" />
                    {locale === 'vi' ? '100% Cổ Phiếu (VN30/S&P)' : '100% Equity Benchmark'}
                  </span>
                </div>
                <span className="font-mono-tabular text-[10px]">
                  {t.stressChartSubtitle}
                </span>
              </div>
            </div>

            {/* 4 Crisis Impact Summary Metrics */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[var(--zw-border)] pt-4 sm:grid-cols-4">
              <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                <div className="text-[10px] text-[var(--zw-ink-muted)]">{t.stressDrawdownLabel}</div>
                <div
                  data-testid="stress-active-drawdown"
                  className="mt-1 font-mono-tabular text-base font-bold text-[#f43f5e]"
                >
                  {formatPercent(active.maxDrawdownPct, 1)}
                </div>
                <div className="mt-0.5 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                  {formatCompactCurrency(active.estimatedLossVnd, currency, locale, { signed: true })}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                <div className="text-[10px] text-[var(--zw-ink-muted)]">{t.stressRecoveryLabel}</div>
                <div
                  data-testid="stress-active-recovery"
                  className="mt-1 font-mono-tabular text-base font-bold text-[#06b6d4]"
                >
                  {locale === 'vi' ? `${active.recoveryMonths} tháng` : `${active.recoveryMonths} mos`}
                </div>
                <div className="mt-0.5 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                  {locale === 'vi'
                    ? `Cổ phiếu: ${active.benchmarkRecoveryMonths} tháng`
                    : `Equities: ${active.benchmarkRecoveryMonths} mos`}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                <div className="text-[10px] text-[var(--zw-ink-muted)]">{t.stressProtectedLabel}</div>
                <div className="mt-1 font-mono-tabular text-base font-bold text-[#10b981]">
                  {formatPercent(active.drawdownProtectedPct, 1, true)}
                </div>
                <div className="mt-0.5 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                  {locale === 'vi'
                    ? `vs ${formatPercent(active.benchmarkDrawdownPct, 1)}`
                    : `vs ${formatPercent(active.benchmarkDrawdownPct, 1)}`}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                <div className="text-[10px] text-[var(--zw-ink-muted)]">
                  {locale === 'vi' ? 'Giá Trị Tại Đáy Khủng Hoảng' : 'Portfolio Trough Value'}
                </div>
                <div className="mt-1 font-mono-tabular text-base font-bold text-[var(--zw-ink)]">
                  {formatCompactCurrency(active.troughValueVnd, currency, locale)}
                </div>
                <div className="mt-0.5 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                  {`M${active.regime.troughMonth}`}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Side-by-Side Cash Buffer Resilience Scorecard & Per-Asset Attribution */}
          <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-4">
            <div className="space-y-4">
              {/* Cash Buffer Resilience Gauge Header */}
              <div className="flex items-center gap-4 border-b border-[var(--zw-border)] pb-4">
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 92 92" className="h-24 w-24 -rotate-90" aria-hidden="true">
                    <circle
                      cx="46"
                      cy="46"
                      r={gaugeRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity="0.12"
                      strokeWidth="7"
                    />
                    <circle
                      cx="46"
                      cy="46"
                      r={gaugeRadius}
                      fill="none"
                      stroke={gaugeColor}
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={gaugeCircumference}
                      strokeDashoffset={gaugeOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span
                      data-testid="cash-buffer-resilience-score"
                      className="font-mono-tabular text-xl font-bold text-[var(--zw-ink)]"
                    >
                      {active.cashBufferResilienceScore}
                    </span>
                    <span className="font-mono-tabular text-[9px] text-[var(--zw-ink-muted)]">
                      / 100
                    </span>
                  </div>
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-bold text-[var(--zw-ink)]">
                    {t.stressResilienceLabel}
                  </div>
                  <span
                    className={`inline-flex rounded border px-2 py-0.5 font-mono-tabular text-[10px] font-bold ${gradeBadgeClass(active.resilienceGrade)}`}
                  >
                    {active.resilienceGrade}
                  </span>
                  <p className="text-[11px] leading-snug text-[var(--zw-ink-muted)]">
                    {locale === 'vi'
                      ? `Đệm Vàng + Tiền mặt: ${formatCompactCurrency(active.defensiveBufferVnd, currency, locale)}`
                      : `Cash + Gold Buffer: ${formatCompactCurrency(active.defensiveBufferVnd, currency, locale)}`}
                  </p>
                </div>
              </div>

              {/* Forced-Sell Liquidity Runway */}
              <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--zw-ink-muted)]">
                    {t.stressRunwayLabel}
                  </span>
                  <span className="font-mono-tabular text-sm font-bold text-[#10b981]">
                    {locale === 'vi'
                      ? `${active.expenseRunwayMonths} tháng`
                      : `${active.expenseRunwayMonths} mos`}
                  </span>
                </div>
                <div className="mt-1.5 text-[10px] leading-relaxed text-[var(--zw-ink-muted)]">
                  {active.expenseRunwayMonths >= active.recoveryMonths
                    ? locale === 'vi'
                      ? `Đủ trang trải chi tiêu trong toàn bộ ${active.recoveryMonths} tháng hồi phục mà không phải cắt lỗ cổ phiếu.`
                      : `Covers 100% of living expenses across the ${active.recoveryMonths}-month recovery with zero forced equity liquidation.`
                    : locale === 'vi'
                      ? `Cần bổ sung thêm đệm tiền mặt/vàng để bao phủ trọn ${active.recoveryMonths} tháng phục hồi.`
                      : `Consider expanding cash/gold buffer to fully cover the ${active.recoveryMonths}-month recovery horizon.`}
                </div>
              </div>

              {/* Per-Asset Shock Contribution Breakdown */}
              <div className="space-y-2.5">
                <div className="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
                  {t.stressAttributionTitle}
                </div>
                <div className="space-y-2">
                  {active.assetAttribution.map((attr) => {
                    const barWidth = Math.min(100, Math.abs(attr.contributionPct) * 3.2);
                    const isPositive = attr.contributionPct >= 0;
                    return (
                      <div key={attr.assetId} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="h-2 w-2 shrink-0 rounded-xs"
                              style={{ backgroundColor: attr.color }}
                            />
                            <span className="truncate font-medium text-[var(--zw-ink)]">
                              {attr.name[locale]}
                            </span>
                            <span className="shrink-0 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                              {`(${attr.weightPct}%)`}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 font-mono-tabular font-bold ${
                              isPositive ? 'text-[#10b981]' : 'text-[#f43f5e]'
                            }`}
                          >
                            {formatPercent(attr.contributionPct, 1, true)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--zw-surface-elevated)]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.max(3, barWidth)}%`,
                              backgroundColor: isPositive ? '#10b981' : '#f43f5e',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 1-Click Crisis Defense Actions */}
            <div className="mt-5 grid gap-2 border-t border-[var(--zw-border)] pt-4">
              <button
                type="button"
                data-testid="apply-defensive-hedge-btn"
                onClick={onApplyDefensiveHedge}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#d4a853]/45 bg-[#d4a853]/12 px-3 py-2 text-xs font-semibold text-[var(--zw-gold)] transition-colors hover:bg-[#d4a853] hover:text-[#070a0f]"
              >
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                <span>{t.stressApplyHedgeBtn}</span>
              </button>
              <button
                type="button"
                onClick={onApplyMaxSharpe}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#10b981]/40 bg-[#10b981]/10 px-3 py-2 text-xs font-semibold text-[#10b981] transition-colors hover:bg-[#10b981] hover:text-[#070a0f]"
              >
                <SparklesIcon className="h-3.5 w-3.5" />
                <span>{t.stressApplyMaxSharpeBtn}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
