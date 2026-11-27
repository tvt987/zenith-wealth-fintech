import type { CopyDictionary } from '../i18n/translations';
import type {
  Currency,
  Locale,
  PortfolioMetrics,
  RiskProfileId,
  WealthSimulationInput,
  WealthSimulationResult,
} from '../types/wealth';
import { RISK_PROFILES } from '../engines/wealthEngine';
import { formatCompactCurrency, formatPercent, formatRatio } from '../engines/format';
import { MonteCarloFanChart } from './MonteCarloFanChart';
import {
  ArrowRightIcon,
  BookmarkIcon,
  DownloadIcon,
  ShieldCheckIcon,
  SyncIcon,
  TrendUpIcon,
} from './Icons';

interface FireSimulatorSectionProps {
  t: CopyDictionary;
  locale: Locale;
  currency: Currency;
  input: WealthSimulationInput;
  simulation: WealthSimulationResult;
  portfolioMetrics: PortfolioMetrics;
  chartMode: 'real' | 'nominal';
  onChartModeChange: (mode: 'real' | 'nominal') => void;
  onUpdateInput: (patch: Partial<WealthSimulationInput>) => void;
  onExportCsv: () => void;
  onOpenSavePlan: () => void;
}

interface PrecisionSliderProps {
  id: string;
  label: string;
  displayValue: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}

function PrecisionSlider({
  id,
  label,
  displayValue,
  min,
  max,
  step,
  value,
  onChange,
}: PrecisionSliderProps) {
  const pct = Math.min(100, Math.max(0, ((value - min) / Math.max(1e-9, max - min)) * 100));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-[var(--zw-ink-muted)]">
          {label}
        </label>
        <span className="font-mono-tabular text-xs font-bold text-[var(--zw-ink)]">
          {displayValue}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="zw-slider"
        style={{
          background: `linear-gradient(to right, #d4a853 ${pct}%, rgba(148,163,184,0.22) ${pct}%)`,
        }}
      />
    </div>
  );
}

export function FireSimulatorSection({
  t,
  locale,
  currency,
  input,
  simulation,
  portfolioMetrics,
  chartMode,
  onChartModeChange,
  onUpdateInput,
  onExportCsv,
  onOpenSavePlan,
}: FireSimulatorSectionProps) {
  const riskOptions: Array<{
    id: RiskProfileId;
    title: string;
    meta: string;
  }> = [
    {
      id: 'conservative',
      title: RISK_PROFILES.conservative.name[locale],
      meta: `μ ${RISK_PROFILES.conservative.expectedReturnPct}% · σ ${RISK_PROFILES.conservative.volatilityPct}%`,
    },
    {
      id: 'balanced',
      title: RISK_PROFILES.balanced.name[locale],
      meta: `μ ${RISK_PROFILES.balanced.expectedReturnPct}% · σ ${RISK_PROFILES.balanced.volatilityPct}%`,
    },
    {
      id: 'high-alpha',
      title: RISK_PROFILES['high-alpha'].name[locale],
      meta: `μ ${RISK_PROFILES['high-alpha'].expectedReturnPct}% · σ ${RISK_PROFILES['high-alpha'].volatilityPct}%`,
    },
    {
      id: 'portfolio',
      title: locale === 'vi' ? 'Đồng Bộ Danh Mục' : 'Portfolio Sync',
      meta: `μ ${portfolioMetrics.expectedReturnPct}% · σ ${portfolioMetrics.volatilityPct}%`,
    },
  ];

  const isPortfolioSynced = input.riskProfile === 'portfolio';

  return (
    <section id="top" className="vault-grid-bg relative border-b border-[var(--zw-border)]">
      {/* Subtle Sovereign Gold Ambient Radial */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-[#d4a853]/[0.07] via-[#06b6d4]/[0.025] to-transparent"
      />

      <div className="relative mx-auto max-w-7xl px-4 pb-10 pt-5 sm:px-6 lg:px-8 lg:pt-6">
        {/* Executive Editorial Hero Band + 4 Live Terminal KPIs */}
        <div className="grid gap-5 lg:grid-cols-12 lg:items-end">
          <div className="min-w-0 space-y-2.5 lg:col-span-7">
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-[#d4a853]/35 bg-[#d4a853]/10 px-3 py-1">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10b981]" />
              <span className="truncate font-mono-tabular text-[10px] font-semibold tracking-[0.12em] text-[var(--zw-gold)] sm:text-[11px]">
                {t.heroEyebrow}
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-[var(--zw-ink)] sm:text-3xl lg:text-[36px] lg:leading-[1.12]">
              {t.heroTitle}
              <span className="bg-gradient-to-r from-[#9a6f1b] via-[#b88622] to-[#0891b2] bg-clip-text text-transparent dark:from-[#d4a853] dark:via-[#f1d38a] dark:to-[#06b6d4]">
                {t.heroTitleAccent}
              </span>
            </h1>

            <p className="max-w-2xl text-xs leading-relaxed text-[var(--zw-ink-muted)] sm:text-sm">
              {t.heroLead}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              <a
                href="#fire-simulator"
                className="inline-flex items-center gap-2 rounded-lg bg-[#d4a853] px-4 py-2 text-xs font-bold tracking-wide text-[#070a0f] transition-colors hover:bg-[#e1ba6c]"
              >
                <TrendUpIcon className="h-4 w-4" />
                <span>{t.ctaLaunchFire}</span>
              </a>
              <a
                href="#portfolio-optimizer"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-4 py-2 text-xs font-semibold text-[var(--zw-ink)] transition-colors hover:border-[#06b6d4]/60 hover:text-[#06b6d4]"
              >
                <span>{t.ctaOptimize}</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* 4 Live Institutional KPI Tiles */}
          <div className="grid min-w-0 grid-cols-2 gap-2.5 lg:col-span-5">
            <div className="zw-card min-w-0 rounded-xl p-3">
              <div className="truncate text-[11px] font-medium text-[var(--zw-ink-muted)]">{t.kpiP50Real}</div>
              <div
                data-testid="kpi-p50-real"
                className="mt-0.5 truncate font-mono-tabular text-lg font-bold text-[#06b6d4] sm:text-xl"
              >
                {formatCompactCurrency(simulation.finalPoint.p50Real, currency, locale)}
              </div>
              <div className="mt-0.5 truncate font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                {`${t.yearPrefix} ${input.horizonYears} · μ ${simulation.appliedReturnPct.toFixed(1)}%`}
              </div>
            </div>

            <div className="zw-card min-w-0 rounded-xl p-3">
              <div className="truncate text-[11px] font-medium text-[var(--zw-ink-muted)]">{t.kpiFireTarget}</div>
              <div
                data-testid="kpi-fire-target"
                className="mt-0.5 truncate font-mono-tabular text-lg font-bold text-[var(--zw-gold)] sm:text-xl"
              >
                {formatCompactCurrency(simulation.fireTargetRealVnd, currency, locale)}
              </div>
              <div className="mt-0.5 truncate font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                {simulation.fireYearP50 !== null
                  ? `${t.kpiFireYearPrefix} ${simulation.fireYearP50} ${t.yearsUnit}`
                  : t.kpiFireUnreached}
              </div>
            </div>

            <div className="zw-card min-w-0 rounded-xl p-3">
              <div className="flex items-center justify-between text-[11px] font-medium text-[var(--zw-ink-muted)]">
                <span className="truncate">{t.kpiSuccessProb}</span>
                <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 text-[#10b981]" />
              </div>
              <div
                data-testid="kpi-success-prob"
                className="mt-0.5 font-mono-tabular text-lg font-bold text-[#10b981] sm:text-xl"
              >
                {formatPercent(simulation.successProbabilityPct, 1)}
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--zw-surface-elevated)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#d4a853] to-[#10b981] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(2, simulation.successProbabilityPct))}%` }}
                />
              </div>
            </div>

            <div className="zw-card min-w-0 rounded-xl p-3">
              <div className="truncate text-[11px] font-medium text-[var(--zw-ink-muted)]">{t.kpiSharpe}</div>
              <div
                data-testid="kpi-sharpe"
                className="mt-0.5 font-mono-tabular text-lg font-bold text-[var(--zw-ink)] sm:text-xl"
              >
                {formatRatio(portfolioMetrics.sharpeRatio, 2)}
              </div>
              <div className="mt-0.5 truncate font-mono-tabular text-[10px] text-[#10b981]">
                {`μ ${portfolioMetrics.expectedReturnPct}% · σ ${portfolioMetrics.volatilityPct}%`}
              </div>
            </div>
          </div>
        </div>

        {/* Main Interactive Monte Carlo Workbench */}
        <div id="fire-simulator" className="mt-5 scroll-mt-20">
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left Parameter Controls Panel */}
            <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-4">
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--zw-border)] pb-3">
                  <div className="min-w-0">
                    <p className="font-mono-tabular text-[10px] font-semibold tracking-[0.14em] text-[var(--zw-gold)]">
                      {t.simSectionTag.split('·')[0].trim()}
                    </p>
                    <h2 className="mt-0.5 text-sm font-bold text-[var(--zw-ink)] sm:text-base">
                      {t.simSectionTitle}
                    </h2>
                  </div>
                  <span className="shrink-0 rounded-md border border-[#10b981]/30 bg-[#10b981]/10 px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#10b981]">
                    {`${t.simEngineLatency} ${simulation.computeMs.toFixed(1)}ms`}
                  </span>
                </div>

                {/* Risk Profile Selector */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--zw-ink-muted)]">
                    {t.riskProfileLabel}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {riskOptions.map((opt) => {
                      const active = input.riskProfile === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`risk-${opt.id}`}
                          onClick={() =>
                            onUpdateInput({
                              riskProfile: opt.id,
                              ...(opt.id === 'portfolio'
                                ? {
                                    customExpectedReturnPct: portfolioMetrics.expectedReturnPct,
                                    customVolatilityPct: portfolioMetrics.volatilityPct,
                                  }
                                : {}),
                            })
                          }
                          className={`min-w-0 cursor-pointer rounded-xl border p-2.5 text-left transition-all ${
                            active
                              ? 'border-[#d4a853] bg-[#d4a853]/12'
                              : 'border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/50 hover:border-[var(--zw-border-strong)]'
                          }`}
                        >
                          <div className="truncate text-xs font-semibold text-[var(--zw-ink)]">
                            {opt.title}
                          </div>
                          <div className="mt-0.5 truncate font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                            {opt.meta}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 6 Core Quantitative Sliders */}
                <div className="space-y-3.5 pt-1">
                  <PrecisionSlider
                    id="slider-initial-capital"
                    label={t.sliderInitialCapital}
                    displayValue={formatCompactCurrency(input.initialCapitalVnd, currency, locale)}
                    min={100_000_000}
                    max={15_000_000_000}
                    step={100_000_000}
                    value={input.initialCapitalVnd}
                    onChange={(v) => onUpdateInput({ initialCapitalVnd: v })}
                  />

                  <PrecisionSlider
                    id="slider-monthly-dca"
                    label={t.sliderMonthlyDca}
                    displayValue={formatCompactCurrency(input.monthlyContributionVnd, currency, locale)}
                    min={5_000_000}
                    max={250_000_000}
                    step={5_000_000}
                    value={input.monthlyContributionVnd}
                    onChange={(v) => onUpdateInput({ monthlyContributionVnd: v })}
                  />

                  <PrecisionSlider
                    id="slider-horizon"
                    label={t.sliderHorizon}
                    displayValue={`${input.horizonYears} ${t.yearsUnit}`}
                    min={5}
                    max={35}
                    step={1}
                    value={input.horizonYears}
                    onChange={(v) => onUpdateInput({ horizonYears: v })}
                  />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <PrecisionSlider
                      id="slider-inflation"
                      label={t.sliderInflation}
                      displayValue={formatPercent(input.annualInflationPct, 1)}
                      min={2.0}
                      max={7.0}
                      step={0.1}
                      value={input.annualInflationPct}
                      onChange={(v) => onUpdateInput({ annualInflationPct: v })}
                    />

                    <PrecisionSlider
                      id="slider-swr"
                      label={t.sliderSwr}
                      displayValue={formatPercent(input.safeWithdrawalRatePct, 1)}
                      min={3.5}
                      max={5.0}
                      step={0.1}
                      value={input.safeWithdrawalRatePct}
                      onChange={(v) => onUpdateInput({ safeWithdrawalRatePct: v })}
                    />
                  </div>

                  <PrecisionSlider
                    id="slider-retirement-spend"
                    label={t.sliderRetirementExpense}
                    displayValue={formatCompactCurrency(
                      input.monthlyRetirementExpenseVnd,
                      currency,
                      locale,
                    )}
                    min={20_000_000}
                    max={200_000_000}
                    step={5_000_000}
                    value={input.monthlyRetirementExpenseVnd}
                    onChange={(v) => onUpdateInput({ monthlyRetirementExpenseVnd: v })}
                  />
                </div>
              </div>

              {/* Sync Portfolio CTA Footer inside Control Rail */}
              <div className="mt-5 border-t border-[var(--zw-border)] pt-3.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateInput({
                      riskProfile: 'portfolio',
                      customExpectedReturnPct: portfolioMetrics.expectedReturnPct,
                      customVolatilityPct: portfolioMetrics.volatilityPct,
                    })
                  }
                  className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    isPortfolioSynced
                      ? 'border-[#10b981]/50 bg-[#10b981]/12 text-[#10b981]'
                      : 'border-[var(--zw-border-strong)] bg-[var(--zw-surface-elevated)] text-[var(--zw-ink)] hover:border-[#d4a853]'
                  }`}
                >
                  <SyncIcon className="h-3.5 w-3.5" />
                  <span>{isPortfolioSynced ? t.syncedPortfolioActive : t.syncPortfolioBtn}</span>
                </button>
              </div>
            </div>

            {/* Right Interactive Fan-Chart Stage */}
            <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-8">
              <div>
                {/* Chart Stage Header + Real/Nominal Toggle + Exports */}
                <div className="mb-3 flex flex-col gap-2.5 border-b border-[var(--zw-border)] pb-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[var(--zw-ink)] sm:text-[15px]">
                      {chartMode === 'real' ? t.chartTitleReal : t.chartTitleNominal}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[var(--zw-ink-muted)]">{t.chartSubtitle}</p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <div
                      className="inline-flex rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] p-0.5"
                      role="group"
                      aria-label="Real vs Nominal Toggle"
                    >
                      <button
                        type="button"
                        data-testid="mode-real"
                        onClick={() => onChartModeChange('real')}
                        className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          chartMode === 'real'
                            ? 'bg-[#06b6d4] text-[#070a0f]'
                            : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                        }`}
                      >
                        {locale === 'vi' ? 'Thực Tế' : 'Real'}
                      </button>
                      <button
                        type="button"
                        data-testid="mode-nominal"
                        onClick={() => onChartModeChange('nominal')}
                        className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          chartMode === 'nominal'
                            ? 'bg-[#06b6d4] text-[#070a0f]'
                            : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                        }`}
                      >
                        {locale === 'vi' ? 'Danh Nghĩa' : 'Nominal'}
                      </button>
                    </div>

                    <button
                      type="button"
                      data-testid="export-wealth-csv"
                      onClick={onExportCsv}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--zw-ink)] transition-colors hover:border-[#d4a853]"
                    >
                      <DownloadIcon className="h-3.5 w-3.5 text-[var(--zw-gold)]" />
                      <span>CSV</span>
                    </button>

                    <button
                      type="button"
                      data-testid="save-plan-trigger"
                      onClick={onOpenSavePlan}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#d4a853]/40 bg-[#d4a853]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--zw-gold)] transition-colors hover:bg-[#d4a853] hover:text-[#070a0f]"
                    >
                      <BookmarkIcon className="h-3.5 w-3.5" />
                      <span>{locale === 'vi' ? 'Lưu' : 'Save'}</span>
                    </button>
                  </div>
                </div>

                {/* Fan Chart SVG */}
                <MonteCarloFanChart
                  simulation={simulation}
                  mode={chartMode}
                  currency={currency}
                  locale={locale}
                  t={t}
                />
              </div>

              {/* Bottom Trajectory Quantitative Breakdown */}
              <div className="mt-4 grid gap-3 border-t border-[var(--zw-border)] pt-4 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                  <div className="text-[11px] text-[var(--zw-ink-muted)]">{t.safePassiveIncome}</div>
                  <div className="mt-1 font-mono-tabular text-base font-bold text-[#10b981]">
                    {formatCompactCurrency(simulation.safeMonthlyIncomeRealVnd, currency, locale)}
                    <span className="text-[11px] font-normal text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? '/tháng' : '/mo'}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                  <div className="text-[11px] text-[var(--zw-ink-muted)]">{t.compoundingAlpha}</div>
                  <div className="mt-1 font-mono-tabular text-base font-bold text-[#06b6d4]">
                    {formatCompactCurrency(simulation.totalCompoundingAlphaVnd, currency, locale, {
                      signed: true,
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                  <div className="text-[11px] text-[var(--zw-ink-muted)]">{t.totalContributed}</div>
                  <div className="mt-1 font-mono-tabular text-base font-bold text-[var(--zw-ink)]">
                    {formatCompactCurrency(
                      simulation.finalPoint.totalContributedVnd,
                      currency,
                      locale,
                    )}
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
