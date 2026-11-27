import { useState } from 'react';
import type { CopyDictionary } from '../i18n/translations';
import type {
  EfficientFrontierData,
  FrontierEfficiencyGap,
  FrontierPoint,
  Locale,
  PortfolioMetrics,
  WeightMap,
} from '../types/wealth';
import { ASSET_CLASSES } from '../engines/portfolio';
import { CheckIcon, SparklesIcon } from './Icons';

interface EfficientFrontierChartProps {
  frontier: EfficientFrontierData;
  currentMetrics: PortfolioMetrics;
  currentWeights: WeightMap;
  efficiencyGap: FrontierEfficiencyGap;
  locale: Locale;
  t: CopyDictionary;
  onAdoptWeights: (weights: WeightMap, label?: string) => void;
}

const W = 660;
const H = 316;
const PAD = { top: 22, right: 26, bottom: 44, left: 54 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

export function EfficientFrontierChart({
  frontier,
  currentMetrics,
  currentWeights,
  efficiencyGap,
  locale,
  t,
  onAdoptWeights,
}: EfficientFrontierChartProps) {
  const [hovered, setHovered] = useState<{
    label: string;
    vol: number;
    ret: number;
    sharpe: number;
    weights?: WeightMap;
  } | null>(null);

  const maxVol = 26;
  const minRet = 4;
  const maxRet = 17.5;

  const xScale = (vol: number) => PAD.left + (Math.min(maxVol, Math.max(0, vol)) / maxVol) * PLOT_W;
  const yScale = (ret: number) =>
    PAD.top + PLOT_H - ((Math.min(maxRet, Math.max(minRet, ret)) - minRet) / (maxRet - minRet)) * PLOT_H;

  const curvePath = frontier.frontierPortfolios
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${xScale(pt.volatilityPct).toFixed(1)} ${yScale(pt.expectedReturnPct).toFixed(1)}`,
    )
    .join(' ');

  // Capital Market Line from (0, rf) extending through Max Sharpe Tangency
  const rf = frontier.riskFreeRatePct;
  const rfY = yScale(rf);
  const cmlSlope =
    (frontier.maxSharpe.expectedReturnPct - rf) / Math.max(0.1, frontier.maxSharpe.volatilityPct);
  const cmlEndVol = Math.min(maxVol, (maxRet - rf) / Math.max(0.05, cmlSlope));
  const cmlEndRet = rf + cmlSlope * cmlEndVol;

  const xTicks = [0, 5, 10, 15, 20, 25];
  const yTicks = [5, 8, 11, 14, 17];

  const userX = xScale(currentMetrics.volatilityPct);
  const userY = yScale(currentMetrics.expectedReturnPct);
  const tangencyX = xScale(frontier.maxSharpe.volatilityPct);
  const tangencyY = yScale(frontier.maxSharpe.expectedReturnPct);
  const minVarX = xScale(frontier.minVariance.volatilityPct);
  const minVarY = yScale(frontier.minVariance.expectedReturnPct);

  const inspectedWeights = hovered?.weights ?? currentWeights;

  const handlePointHover = (pt: FrontierPoint, fallbackLabel: string) => {
    setHovered({
      label: pt.label ?? fallbackLabel,
      vol: pt.volatilityPct,
      ret: pt.expectedReturnPct,
      sharpe: pt.sharpeRatio,
      weights: pt.weights,
    });
  };

  return (
    <div className="space-y-3">
      {/* Top Studio Control Bar: 1-Click Optimize to Max Sharpe + Min Variance + Efficiency Telemetry */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/75 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span className="font-bold text-[var(--zw-gold)]">
              {hovered ? hovered.label : t.frontierCurrentPortfolio}
            </span>
            <span className="text-[var(--zw-border-strong)]">|</span>
            <span className="font-mono-tabular text-[var(--zw-ink)]">
              {`μ ${(hovered ? hovered.ret : currentMetrics.expectedReturnPct).toFixed(2)}%`}
            </span>
            <span className="text-[var(--zw-ink-muted)]">·</span>
            <span className="font-mono-tabular text-[var(--zw-ink)]">
              {`σ ${(hovered ? hovered.vol : currentMetrics.volatilityPct).toFixed(2)}%`}
            </span>
            <span className="text-[var(--zw-ink-muted)]">·</span>
            <span className="font-mono-tabular font-bold text-[var(--zw-emerald)]">
              {`Sharpe ${(hovered ? hovered.sharpe : currentMetrics.sharpeRatio).toFixed(2)}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
            <span>
              {locale === 'vi'
                ? `Hiệu suất biên: ${efficiencyGap.efficiencyScorePct}%`
                : `Frontier Efficiency: ${efficiencyGap.efficiencyScorePct}%`}
            </span>
            {efficiencyGap.isOptimalSharpe ? (
              <span className="inline-flex items-center gap-1 rounded bg-[var(--zw-emerald)]/12 px-1.5 py-0.5 font-semibold text-[var(--zw-emerald)]">
                <CheckIcon className="h-2.5 w-2.5" />
                {t.frontierOptimalBadge}
              </span>
            ) : (
              <span className="text-[var(--zw-cyan)]">
                {locale === 'vi'
                  ? `+${efficiencyGap.sharpeGain.toFixed(2)} Sharpe tiềm năng`
                  : `+${efficiencyGap.sharpeGain.toFixed(2)} Sharpe uplift available`}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="adopt-min-variance-btn"
            onClick={() => onAdoptWeights(frontier.minVariance.weights, t.frontierMinVol)}
            className="cursor-pointer rounded-lg border border-[var(--zw-violet)]/45 bg-[var(--zw-violet)]/10 px-2.5 py-1.5 font-mono-tabular text-[11px] font-semibold text-[var(--zw-violet)] transition-colors hover:bg-[var(--zw-violet)] hover:text-white"
          >
            {t.frontierMinVarBtn}
          </button>

          <button
            type="button"
            data-testid="optimize-max-sharpe-btn"
            onClick={() => onAdoptWeights(frontier.maxSharpe.weights, t.frontierMaxSharpe)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--zw-forest)] px-3 py-1.5 font-mono-tabular text-[11px] font-bold text-[var(--zw-forest-ink)] transition-colors hover:bg-[var(--zw-forest-hover)]"
          >
            <SparklesIcon className="h-3.5 w-3.5" />
            <span>
              {`${t.frontierOptimizeBtn} (${frontier.maxSharpe.sharpeRatio.toFixed(2)})`}
            </span>
          </button>
        </div>
      </div>

      {/* Live Inspected Allocation Mini-Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)]/50 px-3 py-1.5">
        <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
          {hovered ? (locale === 'vi' ? 'Tỷ trọng điểm:' : 'Node Mix:') : locale === 'vi' ? 'Hiện tại:' : 'Live Mix:'}
        </span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular text-[10px]">
          {ASSET_CLASSES.map((asset) => (
            <span key={asset.id} className="inline-flex items-center gap-1 text-[var(--zw-ink)]">
              <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: asset.color }} />
              <span className="text-[var(--zw-ink-muted)]">{asset.shortName[locale]}</span>
              <span className="font-bold">{`${inspectedWeights[asset.id]}%`}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Interactive SVG Markowitz Efficient Frontier Canvas (40 Frontier Portfolios) */}
      <div className="overflow-hidden rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)]/65 p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={t.frontierTitle}
          data-testid="markowitz-frontier-svg"
          onMouseLeave={() => setHovered(null)}
        >
          <defs>
            <linearGradient id="zwFrontierGlow" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#8b5cf6" />
              <stop offset="48%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#d4a853" />
            </linearGradient>
          </defs>

          {/* Gridlines */}
          {yTicks.map((val) => (
            <g key={`y-${val}`}>
              <line
                x1={PAD.left}
                y1={yScale(val)}
                x2={PAD.left + PLOT_W}
                y2={yScale(val)}
                stroke="currentColor"
                strokeOpacity="0.10"
                strokeDasharray="3 4"
              />
              <text
                x={PAD.left - 8}
                y={yScale(val) + 3.5}
                textAnchor="end"
                className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[10px]"
              >
                {`${val}%`}
              </text>
            </g>
          ))}

          {xTicks.map((val) => (
            <g key={`x-${val}`}>
              <line
                x1={xScale(val)}
                y1={PAD.top}
                x2={xScale(val)}
                y2={PAD.top + PLOT_H}
                stroke="currentColor"
                strokeOpacity="0.08"
                strokeDasharray="3 4"
              />
              <text
                x={xScale(val)}
                y={PAD.top + PLOT_H + 15}
                textAnchor="middle"
                className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[10px]"
              >
                {`${val}%`}
              </text>
            </g>
          ))}

          {/* Axis Labels */}
          <text
            x={PAD.left + PLOT_W / 2}
            y={H - 6}
            textAnchor="middle"
            className="fill-[var(--zw-ink-muted)] text-[10px] font-medium"
          >
            {t.frontierXAxis}
          </text>
          <text
            x={14}
            y={PAD.top + PLOT_H / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${PAD.top + PLOT_H / 2})`}
            className="fill-[var(--zw-ink-muted)] text-[10px] font-medium"
          >
            {t.frontierYAxis}
          </text>

          {/* Capital Market Line (CML) */}
          <line
            x1={xScale(0)}
            y1={rfY}
            x2={xScale(cmlEndVol)}
            y2={yScale(cmlEndRet)}
            stroke="#06b6d4"
            strokeOpacity="0.42"
            strokeWidth="1.3"
            strokeDasharray="5 4"
          />
          <text
            x={xScale(cmlEndVol) - 4}
            y={yScale(cmlEndRet) + 12}
            textAnchor="end"
            className="fill-[#06b6d4] font-mono-tabular text-[8.5px] font-semibold"
          >
            CML (rf 4.5%)
          </text>

          {/* Background Feasible Portfolio Interior Cloud */}
          {frontier.cloud.map((pt) => (
            <circle
              key={pt.id}
              cx={xScale(pt.volatilityPct)}
              cy={yScale(pt.expectedReturnPct)}
              r={2.0}
              fill="#64748b"
              fillOpacity={0.22}
              className="cursor-pointer"
              onMouseEnter={() =>
                handlePointHover(pt, locale === 'vi' ? 'Tổ Hợp Khả Thi' : 'Feasible Mix')
              }
              onClick={() => onAdoptWeights(pt.weights)}
            />
          ))}

          {/* Markowitz Efficient Frontier Smooth Curve */}
          <path
            d={curvePath}
            fill="none"
            stroke="url(#zwFrontierGlow)"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Strictly 40 Interactive Markowitz Efficient Frontier Nodes */}
          {frontier.frontierPortfolios.map((pt) => (
            <circle
              key={pt.id}
              data-frontier-node="true"
              cx={xScale(pt.volatilityPct)}
              cy={yScale(pt.expectedReturnPct)}
              r={3.2}
              fill="#d4a853"
              fillOpacity={0.85}
              stroke="#070a0f"
              strokeWidth="0.9"
              className="cursor-pointer transition-all hover:fill-[#10b981]"
              onMouseEnter={() => handlePointHover(pt, pt.label ?? 'Markowitz Frontier')}
              onClick={() => onAdoptWeights(pt.weights, pt.label)}
            />
          ))}

          {/* Individual Asset Class Benchmark Diamonds */}
          {frontier.assetPoints.map((asset) => {
            const ax = xScale(asset.volatilityPct);
            const ay = yScale(asset.expectedReturnPct);
            const isCash = asset.id === 'cash-reserve';
            const labelOffsetX = asset.volatilityPct > 19 ? -8 : 8;
            const labelOffsetY = isCash ? 13 : 3;
            const anchor = asset.volatilityPct > 19 ? 'end' : 'start';
            return (
              <g
                key={asset.id}
                className="cursor-pointer"
                onMouseEnter={() =>
                  setHovered({
                    label: `${asset.shortName[locale]} (${asset.ticker})`,
                    vol: asset.volatilityPct,
                    ret: asset.expectedReturnPct,
                    sharpe:
                      (asset.expectedReturnPct - rf) / Math.max(0.1, asset.volatilityPct),
                  })
                }
              >
                <polygon
                  points={`${ax},${ay - 4.8} ${ax + 4.8},${ay} ${ax},${ay + 4.8} ${ax - 4.8},${ay}`}
                  fill={asset.color}
                  stroke="#070a0f"
                  strokeWidth="1.1"
                />
                <text
                  x={ax + labelOffsetX}
                  y={ay + labelOffsetY}
                  textAnchor={anchor}
                  className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[8.5px] font-semibold"
                >
                  {asset.shortName[locale]}
                </text>
              </g>
            );
          })}

          {/* Minimum Variance (GMV) Beacon + Tag */}
          <g
            data-testid="frontier-min-variance-marker"
            className="cursor-pointer"
            onMouseEnter={() => handlePointHover(frontier.minVariance, t.frontierMinVol)}
            onClick={() => onAdoptWeights(frontier.minVariance.weights, t.frontierMinVol)}
          >
            <circle cx={minVarX} cy={minVarY} r="9" fill="var(--zw-violet)" fillOpacity="0.20" />
            <circle cx={minVarX} cy={minVarY} r="5" fill="var(--zw-violet)" stroke="var(--zw-svg-ring-stroke)" strokeWidth="1.5" />
            <rect
              x={minVarX - 2}
              y={minVarY - 27}
              width="56"
              height="15"
              rx="3"
              fill="var(--zw-svg-badge-bg)"
              stroke="var(--zw-violet)"
              strokeWidth="0.9"
            />
            <text
              x={minVarX + 26}
              y={minVarY - 17}
              textAnchor="middle"
              className="fill-[var(--zw-violet)] font-mono-tabular text-[8px] font-bold"
            >
              MIN VAR
            </text>
          </g>

          {/* Maximum Sharpe Tangency Beacon + Tag */}
          <g
            data-testid="frontier-max-sharpe-marker"
            className="cursor-pointer"
            onMouseEnter={() => handlePointHover(frontier.maxSharpe, t.frontierMaxSharpe)}
            onClick={() => onAdoptWeights(frontier.maxSharpe.weights, t.frontierMaxSharpe)}
          >
            <circle cx={tangencyX} cy={tangencyY} r="10.5" fill="var(--zw-emerald)" fillOpacity="0.22" />
            <circle cx={tangencyX} cy={tangencyY} r="5.4" fill="var(--zw-emerald)" stroke="var(--zw-svg-ring-stroke)" strokeWidth="1.6" />
            <rect
              x={Math.max(PAD.left + 4, tangencyX - 38)}
              y={Math.max(PAD.top + 2, tangencyY - 26)}
              width="76"
              height="16"
              rx="3.5"
              fill="var(--zw-svg-badge-bg)"
              stroke="var(--zw-emerald)"
              strokeWidth="1"
            />
            <text
              x={Math.max(PAD.left + 42, tangencyX)}
              y={Math.max(PAD.top + 12.5, tangencyY - 15.5)}
              textAnchor="middle"
              className="fill-[var(--zw-emerald)] font-mono-tabular text-[8.5px] font-bold"
            >
              MAX SHARPE
            </text>
          </g>

          {/* Live User Portfolio Crosshair & Dot */}
          <g data-testid="frontier-user-dot">
            <line
              x1={PAD.left}
              y1={userY}
              x2={userX}
              y2={userY}
              stroke="var(--zw-gold)"
              strokeOpacity="0.45"
              strokeDasharray="2 3"
            />
            <line
              x1={userX}
              y1={userY}
              x2={userX}
              y2={PAD.top + PLOT_H}
              stroke="var(--zw-gold)"
              strokeOpacity="0.45"
              strokeDasharray="2 3"
            />
            <circle cx={userX} cy={userY} r="11.5" fill="var(--zw-gold)" fillOpacity="0.22" />
            <circle cx={userX} cy={userY} r="5.8" fill="var(--zw-gold)" stroke="var(--zw-svg-ring-stroke)" strokeWidth="2" />
          </g>
        </svg>
      </div>

      {/* Compact Studio Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[var(--zw-ink-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d4a853]" />
          {t.frontierCurrentPortfolio}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#10b981]" />
          {t.frontierMaxSharpe}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#8b5cf6]" />
          {t.frontierMinVol}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-gradient-to-r from-[#8b5cf6] via-[#10b981] to-[#d4a853]" />
          {t.frontierCurveLabel}
        </span>
      </div>
    </div>
  );
}
