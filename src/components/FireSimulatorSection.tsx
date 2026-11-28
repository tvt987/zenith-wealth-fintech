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
import { VND_PER_USD, formatCompactCurrency, formatPercent, formatRatio } from '../engines/format';
import { MonteCarloFanChart } from './MonteCarloFanChart';
import {
  ArrowRightIcon,
  BookmarkIcon,
  DownloadIcon,
  LandmarkIcon,
  ShieldCheckIcon,
  SyncIcon,
  TrendUpIcon,
} from './Icons';

interface FireSimulatorSectionProps {
  t: CopyDictionary;
  locale: Locale;
  currency: Currency;
  consolidatedAumVnd: number;
  estateTrustPreservedVnd: number;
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

function formatEditorialAum(amountVnd: number, currency: Currency, locale: Locale): string {
  if (currency === 'USD') {
    const usd = amountVnd / VND_PER_USD;
    if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(2)}M USD`;
    return `$${(usd / 1_000).toFixed(1)}K USD`;
  }
  const billions = amountVnd / 1_000_000_000;
  return locale === 'vi'
    ? `${billions.toFixed(1)} Tỷ VNĐ`
    : `${billions.toFixed(1)}B VND`;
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
          background: `linear-gradient(to right, var(--zw-forest) ${pct}%, var(--zw-border) ${pct}%)`,
        }}
      />
    </div>
  );
}

export function FireSimulatorSection({
  t,
  locale,
  currency,
  consolidatedAumVnd,
  estateTrustPreservedVnd,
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
    <section id="fire-overview" className="vault-grid-bg relative border-b border-[var(--zw-border)]">
      {/* Subtle Architectural Swiss Paper Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-[var(--zw-forest)]/[0.045] via-[var(--zw-gold)]/[0.025] to-transparent"
      />

      <div className="relative mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        {/* Swiss Private Banking Editorial Overview + Authoritative Private Client AUM */}
        <div className="grid gap-7 lg:grid-cols-12 lg:items-end">
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <div className="inline-flex max-w-full items-center gap-2.5 rounded-full border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3.5 py-1 shadow-2xs">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--zw-emerald)]" />
              <span className="truncate font-mono-tabular text-[10px] font-semibold tracking-[0.14em] text-[var(--zw-forest)] dark:text-[var(--zw-gold)] sm:text-[10.5px]">
                {t.heroEyebrow}
              </span>
            </div>

            <h2 className="font-editorial text-3xl font-semibold tracking-tight text-[var(--zw-ink)] sm:text-4xl lg:text-[42px] lg:leading-[1.08]">
              {t.heroTitle}
              <span className="italic text-[var(--zw-forest)] dark:text-[var(--zw-gold)]">
                {t.heroTitleAccent}
              </span>
            </h2>

            <p className="max-w-2xl text-sm leading-relaxed text-[var(--zw-ink-muted)] sm:text-[15px]">
              {t.heroLead}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <a
                href="#fire-simulator"
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--zw-forest)] px-4 py-2.5 text-xs font-semibold tracking-wide text-[var(--zw-forest-ink)] shadow-xs transition-colors hover:bg-[var(--zw-forest-hover)]"
              >
                <TrendUpIcon className="h-4 w-4" />
                <span>{t.ctaLaunchFire}</span>
              </a>
              <a
                href="#estate-transfer"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--zw-gold)]/55 bg-[var(--zw-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--zw-gold)] shadow-2xs transition-colors hover:bg-[var(--zw-gold)] hover:text-white"
              >
                <LandmarkIcon className="h-3.5 w-3.5" />
                <span>{locale === 'vi' ? 'Di Sản & Family Trust' : 'Estate & Family Trust'}</span>
              </a>
              <a
                href="#portfolio-optimizer"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-forest)] hover:text-[var(--zw-forest)] dark:hover:text-[var(--zw-gold)]"
              >
                <span>{t.ctaOptimize}</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Right 5 Cols: Authoritative Private Client Portfolio AUM Display + 4 Crisp Ledger KPIs */}
          <div className="min-w-0 space-y-3 lg:col-span-5">
            {/* Flagship Private Client AUM Ledger Card */}
            <div
              data-testid="hero-aum-display"
              className="zw-card relative overflow-hidden rounded-2xl p-4 sm:p-5"
            >
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[var(--zw-forest)] via-[var(--zw-gold)] to-[var(--zw-forest)]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--zw-ink-muted)]">
                  {locale === 'vi'
                    ? 'GIA SẢN QUẢN TRỊ PRIVATE CLIENT (AUM)'
                    : 'PRIVATE CLIENT CONSOLIDATED AUM'}
                </span>
                <span className="rounded-full border border-[var(--zw-emerald)]/30 bg-[var(--zw-emerald)]/10 px-2 py-0.5 font-mono-tabular text-[9.5px] font-bold tracking-wider text-[var(--zw-emerald)]">
                  {locale === 'vi' ? 'ỦY THÁC ĐỊNH CHẾ' : 'DISCRETIONARY'}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                <div
                  data-testid="hero-aum-value"
                  className="font-editorial font-mono-tabular text-3xl font-bold tracking-tight text-[var(--zw-ink)] sm:text-[38px] sm:leading-none"
                >
                  {formatEditorialAum(consolidatedAumVnd, currency, locale)}
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-[var(--zw-gold)]">
                  {locale === 'vi'
                    ? `Trust +${formatCompactCurrency(estateTrustPreservedVnd, currency, locale)}`
                    : `Trust +${formatCompactCurrency(estateTrustPreservedVnd, currency, locale)}`}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-[var(--zw-border)] pt-3">
                <div className="min-w-0">
                  <div className="truncate text-[10.5px] font-medium text-[var(--zw-ink-muted)]">
                    {t.kpiP50Real}
                  </div>
                  <div
                    data-testid="kpi-p50-real"
                    className="mt-0.5 truncate font-mono-tabular text-base font-bold text-[var(--zw-cyan)] sm:text-lg"
                  >
                    {formatCompactCurrency(simulation.finalPoint.p50Real, currency, locale)}
                  </div>
                  <div className="truncate font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {`${t.yearPrefix} ${input.horizonYears} · μ ${simulation.appliedReturnPct.toFixed(1)}%`}
                  </div>
                </div>

                <div className="min-w-0 border-l border-[var(--zw-border)] pl-3">
                  <div className="truncate text-[10.5px] font-medium text-[var(--zw-ink-muted)]">
                    {t.kpiFireTarget}
                  </div>
                  <div
                    data-testid="kpi-fire-target"
                    className="mt-0.5 truncate font-mono-tabular text-base font-bold text-[var(--zw-gold)] sm:text-lg"
                  >
                    {formatCompactCurrency(simulation.fireTargetRealVnd, currency, locale)}
                  </div>
                  <div className="truncate font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {simulation.fireYearP50 !== null
                      ? `${t.kpiFireYearPrefix} ${simulation.fireYearP50} ${t.yearsUnit}`
                      : t.kpiFireUnreached}
                  </div>
                </div>
              </div>
            </div>

            {/* 2 Companion Telemetry Tiles: FIRE Success & Portfolio Sharpe */}
            <div className="grid grid-cols-2 gap-3">
              <div className="zw-card min-w-0 rounded-xl p-3.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-[var(--zw-ink-muted)]">
                  <span className="truncate">{t.kpiSuccessProb}</span>
                  <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zw-emerald)]" />
                </div>
                <div
                  data-testid="kpi-success-prob"
                  className="mt-1 font-mono-tabular text-lg font-bold text-[var(--zw-emerald)] sm:text-xl"
                >
                  {formatPercent(simulation.successProbabilityPct, 1)}
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--zw-surface-elevated)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[var(--zw-gold)] to-[var(--zw-forest)] transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(2, simulation.successProbabilityPct))}%`,
                    }}
                  />
                </div>
              </div>

              <div className="zw-card min-w-0 rounded-xl p-3.5">
                <div className="truncate text-[11px] font-medium text-[var(--zw-ink-muted)]">
                  {t.kpiSharpe}
                </div>
                <div
                  data-testid="kpi-sharpe"
                  className="mt-1 font-mono-tabular text-lg font-bold text-[var(--zw-ink)] sm:text-xl"
                >
                  {formatRatio(portfolioMetrics.sharpeRatio, 2)}
                </div>
                <div className="mt-1 truncate font-mono-tabular text-[10px] font-medium text-[var(--zw-emerald)]">
                  {`μ ${portfolioMetrics.expectedReturnPct}% · σ ${portfolioMetrics.volatilityPct}%`}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Main Interactive Monte Carlo Workbench */}
        <div id="fire-simulator" className="mt-8 scroll-mt-28">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left Parameter Controls Panel */}
            <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-5 lg:col-span-4">
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--zw-border)] pb-3.5">
                  <div className="min-w-0">
                    <p className="font-mono-tabular text-[10px] font-semibold tracking-[0.14em] text-[var(--zw-gold)]">
                      {t.simSectionTag.split('·')[0].trim()}
                    </p>
                    <h2 className="font-editorial mt-0.5 text-xl font-semibold text-[var(--zw-ink)]">
                      {t.simSectionTitle}
                    </h2>
                  </div>
                  <span className="shrink-0 rounded-md border border-[var(--zw-emerald)]/30 bg-[var(--zw-emerald)]/10 px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-[var(--zw-emerald)]">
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
                              ? 'border-[var(--zw-forest)] bg-[var(--zw-forest-soft)]'
                              : 'border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/55 hover:border-[var(--zw-border-strong)]'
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
                      ? 'border-[var(--zw-emerald)]/45 bg-[var(--zw-emerald)]/12 text-[var(--zw-emerald)]'
                      : 'border-[var(--zw-border-strong)] bg-[var(--zw-surface-elevated)] text-[var(--zw-ink)] hover:border-[var(--zw-forest)] hover:text-[var(--zw-forest)] dark:hover:text-[var(--zw-gold)]'
                  }`}
                >
                  <SyncIcon className="h-3.5 w-3.5" />
                  <span>{isPortfolioSynced ? t.syncedPortfolioActive : t.syncPortfolioBtn}</span>
                </button>
              </div>
            </div>

            {/* Right Interactive Fan-Chart Stage */}
            <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-5 lg:col-span-8">
              <div>
                {/* Chart Stage Header + Real/Nominal Toggle + Exports */}
                <div className="mb-3 flex flex-col gap-2.5 border-b border-[var(--zw-border)] pb-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="font-editorial text-xl font-semibold text-[var(--zw-ink)]">
                      {chartMode === 'real' ? t.chartTitleReal : t.chartTitleNominal}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[var(--zw-ink-muted)]">
                      {t.chartSubtitle}
                    </p>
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
                            ? 'bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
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
                            ? 'bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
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
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--zw-border)] bg-[var(--zw-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)]"
                    >
                      <DownloadIcon className="h-3.5 w-3.5 text-[var(--zw-gold)]" />
                      <span>CSV</span>
                    </button>

                    <button
                      type="button"
                      data-testid="save-plan-trigger"
                      onClick={onOpenSavePlan}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--zw-gold)]/45 bg-[var(--zw-gold-soft)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--zw-gold)] transition-colors hover:bg-[var(--zw-gold)] hover:text-white"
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
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-3">
                  <div className="text-[11px] text-[var(--zw-ink-muted)]">{t.safePassiveIncome}</div>
                  <div className="mt-1 font-mono-tabular text-base font-bold text-[var(--zw-emerald)]">
                    {formatCompactCurrency(simulation.safeMonthlyIncomeRealVnd, currency, locale)}
                    <span className="text-[11px] font-normal text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? '/tháng' : '/mo'}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-3">
                  <div className="text-[11px] text-[var(--zw-ink-muted)]">{t.compoundingAlpha}</div>
                  <div className="mt-1 font-mono-tabular text-base font-bold text-[var(--zw-cyan)]">
                    {formatCompactCurrency(simulation.totalCompoundingAlphaVnd, currency, locale, {
                      signed: true,
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-3">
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
