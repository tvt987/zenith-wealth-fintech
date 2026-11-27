import { useState } from 'react';
import type { CopyDictionary } from '../i18n/translations';
import type {
  EfficientFrontierData,
  FrontierPoint,
  Locale,
  PortfolioMetrics,
  WeightMap,
} from '../types/wealth';
import { RISK_FREE_RATE_PCT } from '../engines/portfolio';

interface EfficientFrontierChartProps {
  frontier: EfficientFrontierData;
  currentMetrics: PortfolioMetrics;
  locale: Locale;
  t: CopyDictionary;
  onAdoptWeights: (weights: WeightMap) => void;
}

const W = 640;
const H = 300;
const PAD = { top: 20, right: 24, bottom: 42, left: 54 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

export function EfficientFrontierChart({
  frontier,
  currentMetrics,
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

  const curvePath = frontier.frontierCurve
    .map(
      (pt, i) =>
        `${i === 0 ? 'M' : 'L'} ${xScale(pt.volatilityPct).toFixed(1)} ${yScale(pt.expectedReturnPct).toFixed(1)}`,
    )
    .join(' ');

  // Capital Market Line from (0, rf) extending through Max Sharpe point
  const rfY = yScale(RISK_FREE_RATE_PCT);
  const cmlSlope =
    (frontier.maxSharpe.expectedReturnPct - RISK_FREE_RATE_PCT) /
    Math.max(0.1, frontier.maxSharpe.volatilityPct);
  const cmlEndVol = Math.min(maxVol, (maxRet - RISK_FREE_RATE_PCT) / Math.max(0.05, cmlSlope));
  const cmlEndRet = RISK_FREE_RATE_PCT + cmlSlope * cmlEndVol;

  const xTicks = [0, 5, 10, 15, 20, 25];
  const yTicks = [5, 8, 11, 14, 17];

  const userX = xScale(currentMetrics.volatilityPct);
  const userY = yScale(currentMetrics.expectedReturnPct);
  const tangencyX = xScale(frontier.maxSharpe.volatilityPct);
  const tangencyY = yScale(frontier.maxSharpe.expectedReturnPct);
  const minVolX = xScale(frontier.minVolatility.volatilityPct);
  const minVolY = yScale(frontier.minVolatility.expectedReturnPct);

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
      {/* Top Status / Hover Inspector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/70 px-3 py-2">
        <div className="min-w-0 text-xs">
          <span className="font-semibold text-[var(--zw-gold)]">
            {hovered ? hovered.label : t.frontierCurrentPortfolio}
          </span>
          <span className="mx-2 text-[var(--zw-border-strong)]">|</span>
          <span className="font-mono-tabular text-[var(--zw-ink)]">
            {`μ ${(hovered ? hovered.ret : currentMetrics.expectedReturnPct).toFixed(2)}%`}
          </span>
          <span className="mx-1.5 text-[var(--zw-ink-muted)]">·</span>
          <span className="font-mono-tabular text-[var(--zw-ink)]">
            {`σ ${(hovered ? hovered.vol : currentMetrics.volatilityPct).toFixed(2)}%`}
          </span>
          <span className="mx-1.5 text-[var(--zw-ink-muted)]">·</span>
          <span className="font-mono-tabular font-semibold text-[#10b981]">
            {`Sharpe ${(hovered ? hovered.sharpe : currentMetrics.sharpeRatio).toFixed(2)}`}
          </span>
        </div>

        <button
          type="button"
          data-testid="adopt-max-sharpe-btn"
          onClick={() => onAdoptWeights(frontier.maxSharpe.weights)}
          className="cursor-pointer rounded-md border border-[#10b981]/45 bg-[#10b981]/12 px-2.5 py-1 font-mono-tabular text-[10px] font-semibold text-[#10b981] transition-colors hover:bg-[#10b981] hover:text-[#070a0f]"
        >
          {locale === 'vi'
            ? `Tối Ưu Sharpe (${frontier.maxSharpe.sharpeRatio.toFixed(2)})`
            : `Adopt Max Sharpe (${frontier.maxSharpe.sharpeRatio.toFixed(2)})`}
        </button>
      </div>

      {/* SVG Scatter & Frontier Curve */}
      <div className="overflow-hidden rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)]/60 p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={t.frontierTitle}
          onMouseLeave={() => setHovered(null)}
        >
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
            strokeOpacity="0.35"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />

          {/* Feasible Portfolio Cloud */}
          {frontier.cloud.map((pt) => {
            const intensity = Math.min(1, Math.max(0, (pt.sharpeRatio - 0.25) / 0.45));
            const fill = intensity > 0.65 ? '#10b981' : intensity > 0.35 ? '#06b6d4' : '#64748b';
            return (
              <circle
                key={pt.id}
                cx={xScale(pt.volatilityPct)}
                cy={yScale(pt.expectedReturnPct)}
                r={pt.isFrontier ? 3.2 : 2.3}
                fill={fill}
                fillOpacity={pt.isFrontier ? 0.8 : 0.35}
                className="cursor-pointer"
                onMouseEnter={() =>
                  handlePointHover(
                    pt,
                    locale === 'vi' ? 'Tổ Hợp Khả Thi' : 'Feasible Portfolio',
                  )
                }
                onClick={() => onAdoptWeights(pt.weights)}
              />
            );
          })}

          {/* Pareto Efficient Frontier Glowing Curve */}
          <path
            d={curvePath}
            fill="none"
            stroke="#d4a853"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Individual Asset Class Benchmark Diamonds */}
          {frontier.assetPoints.map((asset) => {
            const ax = xScale(asset.volatilityPct);
            const ay = yScale(asset.expectedReturnPct);
            const labelOffsetX = asset.volatilityPct > 20 ? -8 : 8;
            const anchor = asset.volatilityPct > 20 ? 'end' : 'start';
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
                      (asset.expectedReturnPct - RISK_FREE_RATE_PCT) /
                      Math.max(0.1, asset.volatilityPct),
                  })
                }
              >
                <polygon
                  points={`${ax},${ay - 5} ${ax + 5},${ay} ${ax},${ay + 5} ${ax - 5},${ay}`}
                  fill={asset.color}
                  stroke="#070a0f"
                  strokeWidth="1.2"
                />
                <text
                  x={ax + labelOffsetX}
                  y={ay + 3}
                  textAnchor={anchor}
                  className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[9px] font-semibold"
                >
                  {asset.shortName[locale]}
                </text>
              </g>
            );
          })}

          {/* Min Volatility Marker */}
          <g
            className="cursor-pointer"
            onMouseEnter={() => handlePointHover(frontier.minVolatility, t.frontierMinVol)}
            onClick={() => onAdoptWeights(frontier.minVolatility.weights)}
          >
            <circle cx={minVolX} cy={minVolY} r="5.5" fill="#8b5cf6" stroke="#070a0f" strokeWidth="1.5" />
          </g>

          {/* Tangency Max Sharpe Marker */}
          <g
            className="cursor-pointer"
            onMouseEnter={() => handlePointHover(frontier.maxSharpe, t.frontierMaxSharpe)}
            onClick={() => onAdoptWeights(frontier.maxSharpe.weights)}
          >
            <circle cx={tangencyX} cy={tangencyY} r="9" fill="#10b981" fillOpacity="0.22" />
            <circle cx={tangencyX} cy={tangencyY} r="5" fill="#10b981" stroke="#070a0f" strokeWidth="1.6" />
          </g>

          {/* Live User Portfolio Crosshair */}
          <g>
            <line
              x1={PAD.left}
              y1={userY}
              x2={userX}
              y2={userY}
              stroke="#d4a853"
              strokeOpacity="0.4"
              strokeDasharray="2 3"
            />
            <line
              x1={userX}
              y1={userY}
              x2={userX}
              y2={PAD.top + PLOT_H}
              stroke="#d4a853"
              strokeOpacity="0.4"
              strokeDasharray="2 3"
            />
            <circle cx={userX} cy={userY} r="11" fill="#d4a853" fillOpacity="0.22" />
            <circle cx={userX} cy={userY} r="5.8" fill="#d4a853" stroke="#070a0f" strokeWidth="2" />
          </g>
        </svg>
      </div>

      {/* Compact Legend */}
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
          <span className="h-0.5 w-3.5 bg-[#d4a853]" />
          {t.frontierCurveLabel}
        </span>
      </div>
    </div>
  );
}
