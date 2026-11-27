import type { CopyDictionary } from '../i18n/translations';
import type {
  AssetClassId,
  Currency,
  EfficientFrontierData,
  FrontierEfficiencyGap,
  HoldingsMap,
  Locale,
  PortfolioMetrics,
  RebalanceSummary,
  WeightMap,
} from '../types/wealth';
import { ASSET_CLASSES, PORTFOLIO_PRESETS } from '../engines/portfolio';
import {
  currencyToVnd,
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
  formatRatio,
  vndToCurrency,
} from '../engines/format';
import { EfficientFrontierChart } from './EfficientFrontierChart';
import { CheckIcon, DownloadIcon, RefreshIcon, SlidersIcon, SyncIcon } from './Icons';

interface PortfolioOptimizerSectionProps {
  t: CopyDictionary;
  locale: Locale;
  currency: Currency;
  targetWeights: WeightMap;
  currentHoldings: HoldingsMap;
  metrics: PortfolioMetrics;
  frontier: EfficientFrontierData;
  efficiencyGap: FrontierEfficiencyGap;
  rebalanceSummary: RebalanceSummary;
  onWeightSlide: (assetId: AssetClassId, nextWeight: number) => void;
  onSelectPreset: (weights: WeightMap, label?: string) => void;
  onHoldingChange: (assetId: AssetClassId, amountVnd: number) => void;
  onExecuteRebalance: () => void;
  onResetDrift: () => void;
  onExportRebalanceCsv: () => void;
  onSyncToFire: () => void;
}

export function PortfolioOptimizerSection({
  t,
  locale,
  currency,
  targetWeights,
  currentHoldings,
  metrics,
  frontier,
  efficiencyGap,
  rebalanceSummary,
  onWeightSlide,
  onSelectPreset,
  onHoldingChange,
  onExecuteRebalance,
  onResetDrift,
  onExportRebalanceCsv,
  onSyncToFire,
}: PortfolioOptimizerSectionProps) {
  const totalWeight = ASSET_CLASSES.reduce((acc, a) => acc + targetWeights[a.id], 0);

  const handleHoldingInput = (assetId: AssetClassId, raw: string) => {
    const cleaned = Number(raw.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(cleaned)) return;
    const vnd = currencyToVnd(cleaned, currency);
    onHoldingChange(assetId, Math.max(0, vnd));
  };

  return (
    <section
      id="portfolio-optimizer"
      className="scroll-mt-20 border-b border-[var(--zw-border)] bg-[var(--zw-bg)] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading + Institutional Presets */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono-tabular text-[11px] font-semibold tracking-[0.16em] text-[var(--zw-gold)]">
              {t.portfolioTag}
            </p>
            <h2 className="font-editorial mt-1.5 text-3xl font-semibold tracking-tight text-[var(--zw-ink)] sm:text-4xl">
              {t.portfolioTitle}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--zw-ink-muted)]">
              {t.portfolioDesc}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--zw-ink-muted)]">
              {t.presetsLabel}
            </div>
            <div className="flex flex-wrap gap-2">
              {PORTFOLIO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`preset-${preset.id}`}
                  onClick={() => onSelectPreset(preset.weights)}
                  className="cursor-pointer rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--zw-ink)] transition-colors hover:border-[#d4a853] hover:text-[var(--zw-gold)]"
                >
                  {preset.name[locale]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 1: Allocation Sliders (Left) + Efficient Frontier & Metrics (Right) */}
        <div className="mt-7 grid gap-5 lg:grid-cols-12">
          {/* Allocation Controls Card */}
          <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--zw-border)] pb-3">
                <div className="flex items-center gap-2">
                  <SlidersIcon className="h-4 w-4 text-[var(--zw-gold)]" />
                  <h3 className="text-sm font-bold text-[var(--zw-ink)]">
                    {t.allocationSlidersTitle}
                  </h3>
                </div>
                <span
                  data-testid="total-weight-badge"
                  className="inline-flex items-center gap-1 rounded-md border border-[#10b981]/35 bg-[#10b981]/12 px-2 py-0.5 font-mono-tabular text-xs font-bold text-[#10b981]"
                >
                  <CheckIcon className="h-3 w-3" />
                  {`${totalWeight}%`}
                </span>
              </div>

              {/* Stacked Horizontal Weight Ribbon */}
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--zw-surface-elevated)]">
                {ASSET_CLASSES.map((asset) => {
                  const weight = targetWeights[asset.id];
                  if (weight <= 0) return null;
                  return (
                    <div
                      key={asset.id}
                      style={{ width: `${weight}%`, backgroundColor: asset.color }}
                      title={`${asset.shortName[locale]}: ${weight}%`}
                      className="h-full transition-all duration-200 first:rounded-l-full last:rounded-r-full"
                    />
                  );
                })}
              </div>

              {/* 5 Asset Class Sliders */}
              <div className="space-y-4 pt-1">
                {ASSET_CLASSES.map((asset) => {
                  const weight = targetWeights[asset.id];
                  return (
                    <div key={asset.id} className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-sm"
                              style={{ backgroundColor: asset.color }}
                            />
                            <label
                              htmlFor={`weight-${asset.id}`}
                              className="truncate text-xs font-semibold text-[var(--zw-ink)]"
                            >
                              {asset.name[locale]}
                            </label>
                          </div>
                          <div className="mt-0.5 pl-4 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                            {`${asset.ticker} · μ ${asset.expectedReturnPct}% · σ ${asset.volatilityPct}%`}
                          </div>
                        </div>

                        <span
                          data-testid={`weight-val-${asset.id}`}
                          className="shrink-0 font-mono-tabular text-sm font-bold text-[var(--zw-ink)]"
                        >
                          {`${weight}%`}
                        </span>
                      </div>

                      <input
                        id={`weight-${asset.id}`}
                        data-testid={`slider-${asset.id}`}
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={weight}
                        onChange={(e) => onWeightSlide(asset.id, Number(e.target.value))}
                        className="zw-slider"
                        style={{
                          background: `linear-gradient(to right, ${asset.color} ${weight}%, rgba(148,163,184,0.22) ${weight}%)`,
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 border-t border-[var(--zw-border)] pt-4">
              <button
                type="button"
                onClick={onSyncToFire}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#d4a853]/45 bg-[#d4a853]/12 px-4 py-2.5 text-xs font-semibold text-[var(--zw-gold)] transition-colors hover:bg-[#d4a853] hover:text-[#070a0f]"
              >
                <SyncIcon className="h-4 w-4" />
                <span>{t.applyToFireBtn}</span>
              </button>
            </div>
          </div>

          {/* Right Quantitative Telemetry + Efficient Frontier Plot */}
          <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-7">
            <div>
              {/* 6 MPT Metrics Grid */}
              <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                  <div className="text-[10px] font-medium text-[var(--zw-ink-muted)]">
                    {t.metricExpectedReturn}
                  </div>
                  <div
                    data-testid="portfolio-expected-return"
                    className="mt-1 font-mono-tabular text-base font-bold text-[#10b981]"
                  >
                    {formatPercent(metrics.expectedReturnPct, 2)}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                  <div className="text-[10px] font-medium text-[var(--zw-ink-muted)]">
                    {t.metricVolatility}
                  </div>
                  <div
                    data-testid="portfolio-volatility"
                    className="mt-1 font-mono-tabular text-base font-bold text-[#06b6d4]"
                  >
                    {formatPercent(metrics.volatilityPct, 2)}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                  <div className="text-[10px] font-medium text-[var(--zw-ink-muted)]">
                    {t.metricSharpe}
                  </div>
                  <div
                    data-testid="portfolio-sharpe"
                    className="mt-1 font-mono-tabular text-base font-bold text-[var(--zw-gold)]"
                  >
                    {formatRatio(metrics.sharpeRatio, 2)}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                  <div className="text-[10px] font-medium text-[var(--zw-ink-muted)]">
                    {t.metricYield}
                  </div>
                  <div className="mt-1 font-mono-tabular text-sm font-bold text-[var(--zw-ink)]">
                    {formatPercent(metrics.dividendYieldPct, 2)}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                  <div className="text-[10px] font-medium text-[var(--zw-ink-muted)]">
                    {t.metricMaxDrawdown}
                  </div>
                  <div className="mt-1 font-mono-tabular text-sm font-bold text-[#f43f5e]">
                    {`-${metrics.estimatedMaxDrawdownPct.toFixed(1)}%`}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                  <div className="text-[10px] font-medium text-[var(--zw-ink-muted)]">
                    {t.metricDiversification}
                  </div>
                  <div className="mt-1 font-mono-tabular text-sm font-bold text-[var(--zw-ink)]">
                    {`${metrics.diversificationRatio.toFixed(2)}x`}
                  </div>
                </div>
              </div>

              {/* Efficient Frontier Title + SVG */}
              <div className="mb-2.5">
                <h3 className="text-sm font-bold text-[var(--zw-ink)]">{t.frontierTitle}</h3>
                <p className="mt-0.5 text-xs text-[var(--zw-ink-muted)]">{t.frontierSubtitle}</p>
              </div>

              <EfficientFrontierChart
                frontier={frontier}
                currentMetrics={metrics}
                currentWeights={targetWeights}
                efficiencyGap={efficiencyGap}
                locale={locale}
                t={t}
                onAdoptWeights={onSelectPreset}
              />
            </div>
          </div>
        </div>

        {/* Row 2: Auto-Rebalance Trade Ticket Generator */}
        <div className="zw-card mt-6 rounded-2xl p-4 sm:p-6">
          <div className="flex flex-col gap-4 border-b border-[var(--zw-border)] pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h3 className="text-base font-bold text-[var(--zw-ink)] sm:text-lg">
                {t.rebalanceTitle}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--zw-ink-muted)]">
                {t.rebalanceSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="execute-rebalance-btn"
                onClick={onExecuteRebalance}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--zw-forest)] px-3.5 py-2 text-xs font-bold text-[var(--zw-forest-ink)] transition-colors hover:bg-[var(--zw-forest-hover)]"
              >
                <CheckIcon className="h-3.5 w-3.5" />
                <span>{t.rebalanceExecuteBtn}</span>
              </button>
              <button
                type="button"
                data-testid="reset-drift-btn"
                onClick={onResetDrift}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-surface-elevated)] px-3 py-2 text-xs font-semibold text-[var(--zw-ink)] transition-colors hover:border-[#d4a853]"
              >
                <RefreshIcon className="h-3.5 w-3.5" />
                <span>{t.rebalanceResetDriftBtn}</span>
              </button>
              <button
                type="button"
                data-testid="export-rebalance-csv"
                onClick={onExportRebalanceCsv}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] px-3 py-2 text-xs font-semibold text-[var(--zw-ink)] transition-colors hover:border-[#d4a853]"
              >
                <DownloadIcon className="h-3.5 w-3.5 text-[var(--zw-gold)]" />
                <span>{t.rebalanceExportCsvBtn}</span>
              </button>
            </div>
          </div>

          {/* 4 Rebalance Summary Badges */}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
              <div className="text-[11px] text-[var(--zw-ink-muted)]">{t.rebalanceTotalAum}</div>
              <div className="mt-1 font-mono-tabular text-sm font-bold text-[var(--zw-ink)] sm:text-base">
                {formatCompactCurrency(rebalanceSummary.totalPortfolioVnd, currency, locale)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
              <div className="text-[11px] text-[var(--zw-ink-muted)]">{t.rebalanceTurnover}</div>
              <div className="mt-1 font-mono-tabular text-sm font-bold text-[#06b6d4] sm:text-base">
                {formatPercent(rebalanceSummary.turnoverPct, 1)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
              <div className="text-[11px] text-[var(--zw-ink-muted)]">{t.rebalanceMaxDrift}</div>
              <div className="mt-1 font-mono-tabular text-sm font-bold text-[#f59e0b] sm:text-base">
                {`±${rebalanceSummary.maxAbsDriftPct.toFixed(1)}%`}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
              <div className="text-[11px] text-[var(--zw-ink-muted)]">{t.rebalanceNetBalance}</div>
              <div
                data-testid="rebalance-net-delta"
                className="mt-1 font-mono-tabular text-sm font-bold text-[#10b981] sm:text-base"
              >
                {formatCurrency(rebalanceSummary.netDeltaVnd, currency, locale)}
              </div>
            </div>
          </div>

          {/* Desktop Trade Ticket Blotter */}
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--zw-border)] font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--zw-ink-muted)]">
                  <th className="py-2.5 pr-3">{t.colAsset}</th>
                  <th className="px-3 py-2.5">{t.colCurrentHolding}</th>
                  <th className="px-3 py-2.5">{t.colWeightCompare}</th>
                  <th className="px-3 py-2.5">{t.colDrift}</th>
                  <th className="px-3 py-2.5">{t.colAction}</th>
                  <th className="py-2.5 pl-3 text-right">{t.colOrderAmount}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--zw-border)]">
                {rebalanceSummary.tickets.map((ticket) => {
                  const displayHolding = Math.round(
                    vndToCurrency(currentHoldings[ticket.assetId], currency),
                  );
                  return (
                    <tr
                      key={ticket.assetId}
                      className="transition-colors hover:bg-[var(--zw-surface-elevated)]/45"
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm"
                            style={{ backgroundColor: ticket.color }}
                          />
                          <div>
                            <div className="font-semibold text-[var(--zw-ink)]">
                              {ticket.name[locale]}
                            </div>
                            <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                              {ticket.ticker}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            step={currency === 'USD' ? 1000 : 10_000_000}
                            value={displayHolding}
                            onChange={(e) => handleHoldingInput(ticket.assetId, e.target.value)}
                            aria-label={`${ticket.name[locale]} current holding`}
                            className="w-36 rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2.5 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--zw-ink)] focus:border-[#d4a853] focus:outline-none"
                          />
                          <span className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                            {currency}
                          </span>
                        </div>
                      </td>

                      <td className="px-3 py-3 font-mono-tabular">
                        <span className="text-[var(--zw-ink-muted)]">
                          {`${ticket.currentWeightPct.toFixed(1)}%`}
                        </span>
                        <span className="mx-1.5 text-[var(--zw-gold)]">→</span>
                        <span className="font-bold text-[var(--zw-ink)]">
                          {`${ticket.targetWeightPct}%`}
                        </span>
                      </td>

                      <td className="px-3 py-3 font-mono-tabular">
                        <span
                          className={
                            Math.abs(ticket.driftPct) < 0.2
                              ? 'text-[var(--zw-ink-muted)]'
                              : ticket.driftPct > 0
                                ? 'text-[#f43f5e]'
                                : 'text-[#10b981]'
                          }
                        >
                          {formatPercent(ticket.driftPct, 1, true)}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        <span
                          data-testid={`ticket-action-${ticket.assetId}`}
                          className={`inline-flex min-w-[54px] items-center justify-center rounded-md px-2 py-0.5 font-mono-tabular text-[11px] font-bold ${
                            ticket.action === 'BUY'
                              ? 'border border-[#10b981]/35 bg-[#10b981]/15 text-[#10b981]'
                              : ticket.action === 'SELL'
                                ? 'border border-[#f43f5e]/35 bg-[#f43f5e]/15 text-[#f43f5e]'
                                : 'border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] text-[var(--zw-ink-muted)]'
                          }`}
                        >
                          {ticket.action}
                        </span>
                      </td>

                      <td className="py-3 pl-3 text-right font-mono-tabular text-xs font-bold">
                        <span
                          className={
                            ticket.action === 'BUY'
                              ? 'text-[#10b981]'
                              : ticket.action === 'SELL'
                                ? 'text-[#f43f5e]'
                                : 'text-[var(--zw-ink-muted)]'
                          }
                        >
                          {formatCurrency(ticket.deltaVnd, currency, locale, { signed: true })}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Trade Ticket View (0px overflow at 390px) */}
          <div className="mt-4 space-y-3 md:hidden">
            {rebalanceSummary.tickets.map((ticket) => {
              const displayHolding = Math.round(
                vndToCurrency(currentHoldings[ticket.assetId], currency),
              );
              return (
                <div
                  key={ticket.assetId}
                  className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/55 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: ticket.color }}
                        />
                        <span className="truncate text-xs font-bold text-[var(--zw-ink)]">
                          {ticket.name[locale]}
                        </span>
                      </div>
                      <div className="mt-0.5 pl-4 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                        {`${ticket.ticker} · ${ticket.currentWeightPct.toFixed(1)}% → ${ticket.targetWeightPct}%`}
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 font-mono-tabular text-[10px] font-bold ${
                        ticket.action === 'BUY'
                          ? 'bg-[#10b981]/15 text-[#10b981]'
                          : ticket.action === 'SELL'
                            ? 'bg-[#f43f5e]/15 text-[#f43f5e]'
                            : 'bg-[var(--zw-bg)] text-[var(--zw-ink-muted)]'
                      }`}
                    >
                      {ticket.action}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--zw-border)] pt-2.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        step={currency === 'USD' ? 1000 : 10_000_000}
                        value={displayHolding}
                        onChange={(e) => handleHoldingInput(ticket.assetId, e.target.value)}
                        aria-label={`${ticket.name[locale]} holding mobile`}
                        className="w-32 rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-2 py-1 font-mono-tabular text-xs font-semibold text-[var(--zw-ink)]"
                      />
                      <span className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                        {currency}
                      </span>
                    </div>
                    <div
                      className={`font-mono-tabular text-xs font-bold ${
                        ticket.action === 'BUY'
                          ? 'text-[#10b981]'
                          : ticket.action === 'SELL'
                            ? 'text-[#f43f5e]'
                            : 'text-[var(--zw-ink-muted)]'
                      }`}
                    >
                      {formatCompactCurrency(ticket.deltaVnd, currency, locale, { signed: true })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
