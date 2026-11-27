import { useState, type MouseEvent } from 'react';
import type { CopyDictionary } from '../i18n/translations';
import type { Currency, Locale, WealthSimulationResult } from '../types/wealth';
import { formatCompactCurrency } from '../engines/format';

interface MonteCarloFanChartProps {
  simulation: WealthSimulationResult;
  mode: 'real' | 'nominal';
  currency: Currency;
  locale: Locale;
  t: CopyDictionary;
}

const CHART_WIDTH = 760;
const CHART_HEIGHT = 278;
const PAD = { top: 18, right: 22, bottom: 34, left: 72 };
const PLOT_W = CHART_WIDTH - PAD.left - PAD.right;
const PLOT_H = CHART_HEIGHT - PAD.top - PAD.bottom;

export function MonteCarloFanChart({
  simulation,
  mode,
  currency,
  locale,
  t,
}: MonteCarloFanChartProps) {
  const { series } = simulation;
  const maxYear = series.length - 1;
  const [activeYear, setActiveYear] = useState<number>(maxYear);

  const clampedActiveYear = Math.min(maxYear, Math.max(0, activeYear));
  const activePoint = series[clampedActiveYear] ?? series[series.length - 1];

  const getP10 = (idx: number) => (mode === 'real' ? series[idx].p10Real : series[idx].p10Nominal);
  const getP50 = (idx: number) => (mode === 'real' ? series[idx].p50Real : series[idx].p50Nominal);
  const getP90 = (idx: number) => (mode === 'real' ? series[idx].p90Real : series[idx].p90Nominal);
  const getFire = (idx: number) =>
    mode === 'real' ? series[idx].fireTargetReal : series[idx].fireTargetNominal;

  const samplePaths = mode === 'real' ? simulation.samplePathsReal : simulation.samplePathsNominal;

  let maxVal = 1;
  for (let i = 0; i < series.length; i += 1) {
    maxVal = Math.max(maxVal, getP90(i), getFire(i), series[i].totalContributedVnd);
  }
  const yCeiling = maxVal * 1.1;

  const xScale = (year: number) => PAD.left + (year / Math.max(1, maxYear)) * PLOT_W;
  const yScale = (value: number) => PAD.top + PLOT_H - (Math.max(0, value) / yCeiling) * PLOT_H;

  const buildLinePath = (getter: (idx: number) => number) =>
    series
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(getter(i)).toFixed(1)}`)
      .join(' ');

  const p90Path = buildLinePath(getP90);
  const p50Path = buildLinePath(getP50);
  const p10Path = buildLinePath(getP10);
  const firePath = buildLinePath(getFire);
  const principalPath = buildLinePath((i) => series[i].totalContributedVnd);

  // Closed polygon between P90 (left->right) and P10 (right->left)
  const fanAreaPath = [
    ...series.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(getP90(i)).toFixed(1)}`),
    ...series
      .slice()
      .reverse()
      .map((pt, revIdx) => {
        const origIdx = series.length - 1 - revIdx;
        return `L ${xScale(pt.year).toFixed(1)} ${yScale(getP10(origIdx)).toFixed(1)}`;
      }),
    'Z',
  ].join(' ');

  // Soft median fill under P50 down to P10
  const medianBandPath = [
    ...series.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xScale(pt.year).toFixed(1)} ${yScale(getP50(i)).toFixed(1)}`),
    ...series
      .slice()
      .reverse()
      .map((pt, revIdx) => {
        const origIdx = series.length - 1 - revIdx;
        return `L ${xScale(pt.year).toFixed(1)} ${yScale(getP10(origIdx)).toFixed(1)}`;
      }),
    'Z',
  ].join(' ');

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    value: yCeiling * ratio,
    y: yScale(yCeiling * ratio),
  }));

  const xStep = maxYear <= 10 ? 2 : maxYear <= 22 ? 4 : 5;
  const xTicks: number[] = [];
  for (let y = 0; y <= maxYear; y += xStep) {
    xTicks.push(y);
  }
  if (xTicks[xTicks.length - 1] !== maxYear) {
    xTicks.push(maxYear);
  }

  const handleSvgPointer = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * CHART_WIDTH;
    const clampedPlotX = Math.min(PAD.left + PLOT_W, Math.max(PAD.left, svgX));
    const ratio = (clampedPlotX - PAD.left) / PLOT_W;
    const nearestYear = Math.round(ratio * maxYear);
    setActiveYear(nearestYear);
  };

  const activeX = xScale(activePoint.year);
  const activeP90Val = mode === 'real' ? activePoint.p90Real : activePoint.p90Nominal;
  const activeP50Val = mode === 'real' ? activePoint.p50Real : activePoint.p50Nominal;
  const activeP10Val = mode === 'real' ? activePoint.p10Real : activePoint.p10Nominal;
  const activeFireVal = mode === 'real' ? activePoint.fireTargetReal : activePoint.fireTargetNominal;
  const isActiveFireMet = activePoint.p50Real >= activePoint.fireTargetReal;

  const fireCrossX =
    simulation.fireYearP50 !== null && simulation.fireYearP50 <= maxYear
      ? xScale(simulation.fireYearP50)
      : null;
  const fireCrossY =
    simulation.fireYearP50 !== null
      ? yScale(
          mode === 'real'
            ? simulation.fireTargetRealVnd
            : simulation.fireTargetRealVnd *
                Math.pow(1 + simulation.input.annualInflationPct / 100, simulation.fireYearP50),
        )
      : null;

  return (
    <div className="space-y-3">
      {/* Live Crosshair Telemetry Strip */}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/75 p-3 sm:grid-cols-5">
        <div className="col-span-2 flex items-center justify-between border-b border-[var(--zw-border)] pb-2 sm:col-span-1 sm:flex-col sm:items-start sm:justify-center sm:border-b-0 sm:border-r sm:pb-0 sm:pr-3">
          <div className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wider text-[var(--zw-gold)]">
            {t.yearPrefix} {activePoint.year} · {activePoint.calendarYear}
          </div>
          <span
            className={`mt-0.5 inline-flex items-center rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold ${
              isActiveFireMet
                ? 'bg-[var(--zw-emerald)]/12 text-[var(--zw-emerald)]'
                : 'bg-[var(--zw-gold-soft)] text-[var(--zw-gold)]'
            }`}
          >
            {isActiveFireMet ? t.fireAchievedBadge : t.fireAccumulatingBadge}
          </span>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--zw-ink-muted)]">
            <span className="h-2 w-2 rounded-full bg-[var(--zw-emerald)]" />
            <span className="truncate">P90 (Bull)</span>
          </div>
          <div className="mt-0.5 truncate font-mono-tabular text-sm font-bold text-[var(--zw-emerald)]">
            {formatCompactCurrency(activeP90Val, currency, locale)}
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--zw-ink-muted)]">
            <span className="h-2 w-2 rounded-full bg-[var(--zw-cyan)]" />
            <span className="truncate">P50 (Median)</span>
          </div>
          <div className="mt-0.5 truncate font-mono-tabular text-sm font-bold text-[var(--zw-cyan)]">
            {formatCompactCurrency(activeP50Val, currency, locale)}
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--zw-ink-muted)]">
            <span className="h-2 w-2 rounded-full bg-[var(--zw-amber)]" />
            <span className="truncate">P10 (Bear)</span>
          </div>
          <div className="mt-0.5 truncate font-mono-tabular text-sm font-bold text-[var(--zw-amber)]">
            {formatCompactCurrency(activeP10Val, currency, locale)}
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--zw-ink-muted)]">
            <span className="h-2 w-2 rounded-full bg-[var(--zw-gold)]" />
            <span className="truncate">{t.legendFireTarget}</span>
          </div>
          <div className="mt-0.5 truncate font-mono-tabular text-sm font-bold text-[var(--zw-gold)]">
            {formatCompactCurrency(activeFireVal, currency, locale)}
          </div>
        </div>
      </div>

      {/* Responsive SVG Fan Chart */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)]/60 p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="h-auto w-full cursor-crosshair select-none"
          role="img"
          aria-label={mode === 'real' ? t.chartTitleReal : t.chartTitleNominal}
          onMouseMove={handleSvgPointer}
          onClick={handleSvgPointer}
        >
          <defs>
            <linearGradient id="zwFanOuter" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
              <stop offset="55%" stopColor="#06b6d4" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="zwFanInner" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.03" />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines + Y labels */}
          {yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={PAD.left}
                y1={tick.y}
                x2={PAD.left + PLOT_W}
                y2={tick.y}
                stroke="currentColor"
                strokeOpacity="0.10"
                strokeDasharray={idx === 0 ? undefined : '3 4'}
              />
              <text
                x={PAD.left - 10}
                y={tick.y + 4}
                textAnchor="end"
                className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[10px]"
              >
                {formatCompactCurrency(tick.value, currency, locale)}
              </text>
            </g>
          ))}

          {/* X axis labels */}
          {xTicks.map((yr) => (
            <g key={yr}>
              <line
                x1={xScale(yr)}
                y1={PAD.top + PLOT_H}
                x2={xScale(yr)}
                y2={PAD.top + PLOT_H + 5}
                stroke="currentColor"
                strokeOpacity="0.25"
              />
              <text
                x={xScale(yr)}
                y={CHART_HEIGHT - 10}
                textAnchor={yr === maxYear ? 'end' : yr === 0 ? 'start' : 'middle'}
                className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[10px]"
              >
                {`Y${yr} · ${simulation.series[yr].calendarYear}`}
              </text>
            </g>
          ))}

          {/* Stochastic sample paths for authentic Monte Carlo texture */}
          {samplePaths.slice(0, 8).map((pathVals, pIdx) => {
            const d = pathVals
              .map(
                (v, yr) => `${yr === 0 ? 'M' : 'L'} ${xScale(yr).toFixed(1)} ${yScale(v).toFixed(1)}`,
              )
              .join(' ');
            return (
              <path
                key={pIdx}
                d={d}
                fill="none"
                stroke="#94a3b8"
                strokeOpacity="0.14"
                strokeWidth="1"
              />
            );
          })}

          {/* Fan Envelopes */}
          <path d={fanAreaPath} fill="url(#zwFanOuter)" />
          <path d={medianBandPath} fill="url(#zwFanInner)" />

          {/* Cumulative Principal Line */}
          <path
            d={principalPath}
            fill="none"
            stroke="#64748b"
            strokeWidth="1.4"
            strokeDasharray="3 4"
            strokeOpacity="0.75"
          />

          {/* FIRE Threshold Curve */}
          <path
            d={firePath}
            fill="none"
            stroke="var(--zw-gold)"
            strokeWidth="2"
            strokeDasharray="6 4"
          />

          {/* Percentile Trajectories */}
          <path d={p10Path} fill="none" stroke="var(--zw-amber)" strokeWidth="1.9" strokeLinecap="round" />
          <path d={p90Path} fill="none" stroke="var(--zw-emerald)" strokeWidth="2.1" strokeLinecap="round" />
          <path d={p50Path} fill="none" stroke="var(--zw-cyan)" strokeWidth="2.9" strokeLinecap="round" />

          {/* Exact FIRE Crossing Milestone Pin */}
          {fireCrossX !== null && fireCrossY !== null && (
            <g>
              <circle cx={fireCrossX} cy={fireCrossY} r="7.5" fill="var(--zw-gold)" fillOpacity="0.22" />
              <circle cx={fireCrossX} cy={fireCrossY} r="4" fill="var(--zw-gold)" stroke="var(--zw-svg-ring-stroke)" strokeWidth="1.5" />
              <rect
                x={Math.min(PAD.left + PLOT_W - 96, Math.max(PAD.left + 4, fireCrossX - 44))}
                y={Math.max(PAD.top + 4, fireCrossY - 28)}
                width="92"
                height="18"
                rx="4"
                fill="var(--zw-svg-badge-bg)"
                stroke="var(--zw-gold)"
                strokeWidth="1"
              />
              <text
                x={Math.min(PAD.left + PLOT_W - 50, Math.max(PAD.left + 50, fireCrossX + 2))}
                y={Math.max(PAD.top + 16, fireCrossY - 16)}
                textAnchor="middle"
                className="fill-[var(--zw-gold)] font-mono-tabular text-[9.5px] font-semibold"
              >
                {`FIRE · Y${simulation.fireYearP50}`}
              </text>
            </g>
          )}

          {/* Interactive Crosshair Vertical Line + Active Markers */}
          <line
            x1={activeX}
            y1={PAD.top}
            x2={activeX}
            y2={PAD.top + PLOT_H}
            stroke="var(--zw-gold)"
            strokeOpacity="0.65"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />

          <circle cx={activeX} cy={yScale(activeP90Val)} r="4.5" fill="var(--zw-emerald)" stroke="var(--zw-svg-ring-stroke)" strokeWidth="1.5" />
          <circle cx={activeX} cy={yScale(activeP50Val)} r="5.5" fill="var(--zw-cyan)" stroke="var(--zw-svg-ring-stroke)" strokeWidth="1.8" />
          <circle cx={activeX} cy={yScale(activeP10Val)} r="4.5" fill="var(--zw-amber)" stroke="var(--zw-svg-ring-stroke)" strokeWidth="1.5" />
        </svg>
      </div>

      {/* Legend & Touch Year Scrubber */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[var(--zw-ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--zw-emerald)]" />
            {t.legendP90}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--zw-cyan)]" />
            {t.legendP50}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--zw-amber)]" />
            {t.legendP10}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 border-t-2 border-dashed border-[var(--zw-gold)]" />
            {t.legendFireTarget}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 border-t-2 border-dotted border-slate-500" />
            {t.legendPrincipal}
          </span>
        </div>

        <div className="flex items-center gap-2.5 sm:w-56">
          <label
            htmlFor="year-scrubber"
            className="shrink-0 font-mono-tabular text-[11px] font-medium text-[var(--zw-ink-muted)]"
          >
            {t.yearPrefix} {activePoint.year}/{maxYear}
          </label>
          <input
            id="year-scrubber"
            type="range"
            min={0}
            max={maxYear}
            step={1}
            value={clampedActiveYear}
            onChange={(e) => setActiveYear(Number(e.target.value))}
            aria-label="Inspect simulation year"
            className="zw-slider"
            style={{
              background: `linear-gradient(to right, var(--zw-forest) ${(clampedActiveYear / Math.max(1, maxYear)) * 100}%, var(--zw-border) ${(clampedActiveYear / Math.max(1, maxYear)) * 100}%)`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
