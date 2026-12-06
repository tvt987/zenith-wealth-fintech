import { memo, useDeferredValue, useMemo, useState, type MouseEvent } from 'react';
import type {
  Currency,
  DrawdownSurvivalGrade,
  FxHedgeConfig,
  GlidepathInput,
  GlidepathStrategyId,
  Locale,
} from '../types/wealth';
import {
  DEFAULT_FX_HEDGE_CONFIG,
  DEFAULT_GLIDEPATH_INPUT,
  GLIDEPATH_PRESETS,
  evaluateTaxLossHarvesting,
  runGlidepathDrawdownSimulation,
  simulateMultiCurrencyFxHedge,
} from '../engines/taxFxEngine';
import { formatCompactCurrency, formatPercent } from '../engines/format';
import {
  ActivityIcon,
  CheckIcon,
  GlobeIcon,
  LayersIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from './Icons';

export interface TaxFxHedgingPanelProps {
  locale: Locale;
  currency: Currency;
  portfolioAumVnd: number;
  projectedRetirementCorpusVnd: number;
  annualInflationPct: number;
}

const GP_W = 680;
const GP_H = 290;
const GP_PAD = { top: 18, right: 20, bottom: 72, left: 66 };
const GP_PLOT_W = GP_W - GP_PAD.left - GP_PAD.right;
const GP_PLOT_H = GP_H - GP_PAD.top - GP_PAD.bottom;
const RIBBON_TOP = GP_PAD.top + GP_PLOT_H + 22;
const RIBBON_H = 22;

function survivalGradeClass(grade: DrawdownSurvivalGrade): string {
  switch (grade) {
    case 'BULLETPROOF':
      return 'border-[#10b981]/45 bg-[#10b981]/15 text-[#10b981]';
    case 'STRONG':
      return 'border-[#06b6d4]/45 bg-[#06b6d4]/15 text-[#06b6d4]';
    case 'CAUTION':
      return 'border-[#d4a853]/45 bg-[#d4a853]/15 text-[#d4a853]';
    case 'AT_RISK':
      return 'border-[#f43f5e]/45 bg-[#f43f5e]/15 text-[#f43f5e]';
  }
}

function survivalGradeHex(grade: DrawdownSurvivalGrade): string {
  switch (grade) {
    case 'BULLETPROOF':
      return '#10b981';
    case 'STRONG':
      return '#06b6d4';
    case 'CAUTION':
      return '#d4a853';
    case 'AT_RISK':
      return '#f43f5e';
  }
}

function TaxFxHedgingPanelInner({
  locale,
  currency,
  portfolioAumVnd,
  projectedRetirementCorpusVnd,
  annualInflationPct,
}: TaxFxHedgingPanelProps) {
  const effectiveAumVnd = Math.max(3_000_000_000, Math.round(portfolioAumVnd));
  const effectiveRetirementCorpusVnd = Math.max(
    8_000_000_000,
    Math.round(projectedRetirementCorpusVnd),
  );

  // FX Hedging state
  const [usdVndShockPct, setUsdVndShockPct] = useState<number>(
    DEFAULT_FX_HEDGE_CONFIG.usdVndShockPct,
  );
  const [goldShockPct, setGoldShockPct] = useState<number>(DEFAULT_FX_HEDGE_CONFIG.goldShockPct);
  const [forwardHedgeRatioPct, setForwardHedgeRatioPct] = useState<number>(
    DEFAULT_FX_HEDGE_CONFIG.forwardHedgeRatioPct,
  );
  const [carryCostBps, setCarryCostBps] = useState<number>(
    DEFAULT_FX_HEDGE_CONFIG.annualCarryCostBps,
  );

  // Automated Tax-Loss Harvesting state
  const [tlhEnabled, setTlhEnabled] = useState<boolean>(true);
  const [taxBracketPct, setTaxBracketPct] = useState<number>(20);

  // 30-Year Glidepath Retirement Drawdown state
  const [glidepathStrategy, setGlidepathStrategy] = useState<GlidepathStrategyId>(
    DEFAULT_GLIDEPATH_INPUT.strategy,
  );
  const [swrPct, setSwrPct] = useState<number>(DEFAULT_GLIDEPATH_INPUT.safeWithdrawalRatePct);
  const [initialEquityPct, setInitialEquityPct] = useState<number>(
    DEFAULT_GLIDEPATH_INPUT.initialEquityPct,
  );
  const [terminalEquityPct, setTerminalEquityPct] = useState<number>(
    DEFAULT_GLIDEPATH_INPUT.terminalEquityPct,
  );
  const [activeGlideYear, setActiveGlideYear] = useState<number>(15);

  const fxConfig = useMemo<FxHedgeConfig>(
    () => ({
      portfolioAumVnd: effectiveAumVnd,
      usdVndShockPct,
      goldShockPct,
      eurVndShockPct: Number((usdVndShockPct * 0.65).toFixed(1)),
      forwardHedgeRatioPct,
      annualCarryCostBps: carryCostBps,
      sleeveWeightsPct: DEFAULT_FX_HEDGE_CONFIG.sleeveWeightsPct,
    }),
    [effectiveAumVnd, usdVndShockPct, goldShockPct, forwardHedgeRatioPct, carryCostBps],
  );

  const deferredFxConfig = useDeferredValue(fxConfig);
  const fxResult = useMemo(() => simulateMultiCurrencyFxHedge(deferredFxConfig), [deferredFxConfig]);

  const tlhResult = useMemo(
    () =>
      evaluateTaxLossHarvesting({
        portfolioAumVnd: effectiveAumVnd,
        taxRatePct: taxBracketPct,
        enabled: tlhEnabled,
      }),
    [effectiveAumVnd, taxBracketPct, tlhEnabled],
  );

  const glidepathInput = useMemo<GlidepathInput>(
    () => ({
      startingCorpusVnd: effectiveRetirementCorpusVnd,
      safeWithdrawalRatePct: swrPct,
      retirementYears: 30,
      annualInflationPct,
      strategy: glidepathStrategy,
      initialEquityPct,
      terminalEquityPct,
      pathsCount: 200,
      seed: DEFAULT_GLIDEPATH_INPUT.seed,
    }),
    [
      effectiveRetirementCorpusVnd,
      swrPct,
      annualInflationPct,
      glidepathStrategy,
      initialEquityPct,
      terminalEquityPct,
    ],
  );

  const deferredGlideInput = useDeferredValue(glidepathInput);
  const glideResult = useMemo(
    () => runGlidepathDrawdownSimulation(deferredGlideInput),
    [deferredGlideInput],
  );

  const handleSelectGlideStrategy = (strategy: GlidepathStrategyId) => {
    setGlidepathStrategy(strategy);
    setInitialEquityPct(GLIDEPATH_PRESETS[strategy].initialEquityPct);
    setTerminalEquityPct(GLIDEPATH_PRESETS[strategy].terminalEquityPct);
  };

  // Glidepath SVG scaling
  const gpSeries = glideResult.series;
  const maxYear = Math.max(1, gpSeries.length - 1);
  const maxCorpus = Math.max(
    effectiveRetirementCorpusVnd * 1.15,
    ...gpSeries.map((pt) => pt.p90CorpusRealVnd),
  );
  const gpX = (yr: number) => GP_PAD.left + (yr / maxYear) * GP_PLOT_W;
  const gpY = (val: number) =>
    GP_PAD.top + GP_PLOT_H - (Math.max(0, val) / Math.max(1, maxCorpus)) * GP_PLOT_H;

  const p90Line = gpSeries
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${gpX(pt.year).toFixed(1)} ${gpY(pt.p90CorpusRealVnd).toFixed(1)}`)
    .join(' ');
  const p50Line = gpSeries
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${gpX(pt.year).toFixed(1)} ${gpY(pt.p50CorpusRealVnd).toFixed(1)}`)
    .join(' ');
  const p10Line = gpSeries
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${gpX(pt.year).toFixed(1)} ${gpY(pt.p10CorpusRealVnd).toFixed(1)}`)
    .join(' ');

  const fanBand = [
    ...gpSeries.map(
      (pt, i) => `${i === 0 ? 'M' : 'L'} ${gpX(pt.year).toFixed(1)} ${gpY(pt.p90CorpusRealVnd).toFixed(1)}`,
    ),
    ...gpSeries
      .slice()
      .reverse()
      .map((pt) => `L ${gpX(pt.year).toFixed(1)} ${gpY(pt.p10CorpusRealVnd).toFixed(1)}`),
    'Z',
  ].join(' ');

  const equityRibbonPath = [
    `M ${gpX(0).toFixed(1)} ${(RIBBON_TOP + RIBBON_H).toFixed(1)}`,
    ...gpSeries.map(
      (pt) =>
        `L ${gpX(pt.year).toFixed(1)} ${(RIBBON_TOP + RIBBON_H * (1 - pt.equityWeightPct / 100)).toFixed(1)}`,
    ),
    `L ${gpX(maxYear).toFixed(1)} ${(RIBBON_TOP + RIBBON_H).toFixed(1)}`,
    'Z',
  ].join(' ');

  const gpYTicks = [0, 0.33, 0.66, 1].map((r) => ({
    val: maxCorpus * r,
    y: gpY(maxCorpus * r),
  }));
  const gpXTicks = [0, 5, 10, 15, 20, 25, 30];

  const clampedGlideYear = Math.min(maxYear, Math.max(0, activeGlideYear));
  const activeGpPoint = gpSeries[clampedGlideYear] ?? gpSeries[0];

  const handleGlideSvgPointer = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * GP_W;
    const clampedX = Math.min(GP_PAD.left + GP_PLOT_W, Math.max(GP_PAD.left, svgX));
    const ratio = (clampedX - GP_PAD.left) / GP_PLOT_W;
    setActiveGlideYear(Math.round(ratio * maxYear));
  };

  // Survival circular gauge geometry
  const gaugeR = 40;
  const gaugeCirc = 2 * Math.PI * gaugeR;
  const gaugeDashOffset =
    gaugeCirc * (1 - Math.min(100, Math.max(0, glideResult.survivalRatePct)) / 100);
  const gaugeStroke = survivalGradeHex(glideResult.survivalGrade);

  const volRatioPct =
    fxResult.unhedgedFxVolPct > 0
      ? Math.min(100, (fxResult.hedgedFxVolPct / fxResult.unhedgedFxVolPct) * 100)
      : 0;

  return (
    <section
      id="tax-fx-lab"
      data-testid="tax-fx-lab-section"
      className="scroll-mt-20 border-b border-[var(--zw-border)] bg-[var(--zw-surface)]/35 py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="font-mono-tabular text-[11px] font-semibold tracking-[0.16em] text-[var(--zw-gold)]">
              {locale === 'vi'
                ? 'ZENITH v3.0 · PHÒNG NGỪA TỶ GIÁ ĐA TIỀN TỆ · THU HOẠCH LỖ THUẾ & RÚT VỐN GLIDEPATH 30 NĂM'
                : 'ZENITH v3.0 · MULTI-CURRENCY FX HEDGING · AUTOMATED TAX-LOSS HARVESTING · 30Y GLIDEPATH'}
            </p>
            <h2 className="font-editorial mt-1.5 text-3xl font-semibold tracking-tight text-[var(--zw-ink)] sm:text-4xl">
              {locale === 'vi'
                ? 'Phòng Thí Nghiệm Tỷ Giá HNW, Tax-Loss Harvesting & Hưu Trí Glidepath 30 Năm'
                : 'HNW Multi-Currency FX Hedging, Tax-Loss Harvesting & 30-Year Glidepath Lab'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--zw-ink-muted)]">
              {locale === 'vi'
                ? 'Mô phỏng cú sốc tỷ giá USD/VND & Vàng SJC (-15% đến +20%), điều chỉnh tỷ lệ phòng ngừa hợp đồng kỳ hạn (0%–100%) kèm chi phí carry, tự động thu hoạch lỗ thuế an toàn wash-sale và kiểm định xác suất sống sót hưu trí 30 năm.'
                : 'Stress-test Vietnam + Global HNW portfolios across VND, USD, EUR, and SJC/XAU Gold (-15% to +20% shocks), calibrate Forward Currency Hedge Ratios (0%–100%) with carry cost, execute wash-sale-safe Tax-Loss Harvesting, and verify 30-year retirement drawdown survival.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-[#10b981]/35 bg-[#10b981]/10 px-3.5 py-2">
              <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--zw-ink-muted)]">
                {locale === 'vi' ? 'Tax Alpha Sau Thuế' : 'Net After-Tax Alpha'}
              </div>
              <div className="font-mono-tabular text-sm font-bold text-[#10b981]">
                {`+${tlhResult.netTaxAlphaBps.toFixed(1)} bps`}
              </div>
            </div>
            <div className="rounded-xl border border-[#06b6d4]/35 bg-[#06b6d4]/10 px-3.5 py-2">
              <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--zw-ink-muted)]">
                {locale === 'vi' ? 'Giảm Biến Động FX' : 'FX Vol Reduction'}
              </div>
              <div className="font-mono-tabular text-sm font-bold text-[#06b6d4]">
                {`-${fxResult.volReductionPct.toFixed(1)}%`}
              </div>
            </div>
          </div>
        </div>

        {/* Row 1: Multi-Currency FX Hedging (Left 6) + Automated Tax-Loss Harvesting (Right 6) */}
        <div className="mt-7 grid gap-6 lg:grid-cols-12">
          {/* LEFT 6 COLS: Multi-Currency FX Hedging Lab */}
          <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--zw-border)] pb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <GlobeIcon className="h-4 w-4 shrink-0 text-[#06b6d4]" />
                    <h3 className="text-sm font-bold text-[var(--zw-ink)] sm:text-[15px]">
                      {locale === 'vi'
                        ? 'Phòng Ngừa Tỷ Giá Đa Tiền Tệ (VND · USD · EUR · Vàng SJC)'
                        : 'Multi-Currency FX Hedging Lab (VND · USD · EUR · SJC Gold)'}
                    </h3>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi'
                      ? `Quy mô danh mục FX mô phỏng: ${formatCompactCurrency(effectiveAumVnd, currency, locale)} · Chi phí carry kỳ hạn ${carryCostBps} bps/năm.`
                      : `Active HNW multi-currency AUM: ${formatCompactCurrency(effectiveAumVnd, currency, locale)} · Forward carry cost ${carryCostBps} bps/yr.`}
                  </p>
                </div>

                {/* Quick Hedge Ratio Presets */}
                <div className="flex flex-wrap gap-1">
                  {[0, 50, 75, 100].map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      data-testid={`fx-hedge-preset-${ratio}`}
                      onClick={() => setForwardHedgeRatioPct(ratio)}
                      className={`cursor-pointer rounded-md border px-2 py-1 font-mono-tabular text-[10px] font-semibold transition-colors ${
                        forwardHedgeRatioPct === ratio
                          ? 'border-[#06b6d4] bg-[#06b6d4]/15 text-[#06b6d4]'
                          : 'border-[var(--zw-border)] text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                      }`}
                    >
                      {`${ratio}%`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Currency Sleeve Weight Bar */}
              <div className="space-y-1.5">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--zw-surface-elevated)]">
                  {fxResult.sleeves.map((s) => (
                    <div
                      key={s.id}
                      style={{ width: `${s.weightPct}%`, backgroundColor: s.color }}
                      title={`${s.id}: ${s.weightPct}%`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular text-[10px]">
                  {fxResult.sleeves.map((s) => (
                    <span key={s.id} className="inline-flex items-center gap-1 text-[var(--zw-ink)]">
                      <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: s.color }} />
                      <span className="text-[var(--zw-ink-muted)]">{s.id === 'XAU_SJC' ? 'SJC/XAU' : s.id}</span>
                      <span className="font-bold">{`${s.weightPct}%`}</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* 4 Precision FX Sliders */}
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="fx-usd-shock" className="text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? 'Cú Sốc Tỷ Giá USD/VND' : 'USD/VND FX Shock'}
                    </label>
                    <span
                      data-testid="fx-usd-shock-val"
                      className={`font-mono-tabular font-bold ${
                        usdVndShockPct >= 0 ? 'text-[#10b981]' : 'text-[#f43f5e]'
                      }`}
                    >
                      {formatPercent(usdVndShockPct, 1, true)}
                    </span>
                  </div>
                  <input
                    id="fx-usd-shock"
                    data-testid="fx-usd-shock-slider"
                    type="range"
                    min={-15}
                    max={20}
                    step={0.5}
                    value={usdVndShockPct}
                    onChange={(e) => setUsdVndShockPct(Number(e.target.value))}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, #06b6d4 ${((usdVndShockPct + 15) / 35) * 100}%, rgba(148,163,184,0.22) ${((usdVndShockPct + 15) / 35) * 100}%)`,
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="fx-gold-shock" className="text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? 'Cú Sốc Vàng SJC / XAU' : 'SJC / XAU Gold Shock'}
                    </label>
                    <span
                      data-testid="fx-gold-shock-val"
                      className={`font-mono-tabular font-bold ${
                        goldShockPct >= 0 ? 'text-[#d4a853]' : 'text-[#f43f5e]'
                      }`}
                    >
                      {formatPercent(goldShockPct, 1, true)}
                    </span>
                  </div>
                  <input
                    id="fx-gold-shock"
                    data-testid="fx-gold-shock-slider"
                    type="range"
                    min={-15}
                    max={20}
                    step={0.5}
                    value={goldShockPct}
                    onChange={(e) => setGoldShockPct(Number(e.target.value))}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, #f59e0b ${((goldShockPct + 15) / 35) * 100}%, rgba(148,163,184,0.22) ${((goldShockPct + 15) / 35) * 100}%)`,
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="fx-hedge-ratio" className="text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? 'Tỷ Lệ Hedge Kỳ Hạn (Forward)' : 'Forward Currency Hedge Ratio'}
                    </label>
                    <span
                      data-testid="fx-hedge-ratio-val"
                      className="font-mono-tabular font-bold text-[#06b6d4]"
                    >
                      {`${forwardHedgeRatioPct}%`}
                    </span>
                  </div>
                  <input
                    id="fx-hedge-ratio"
                    data-testid="fx-hedge-ratio-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={forwardHedgeRatioPct}
                    onChange={(e) => setForwardHedgeRatioPct(Number(e.target.value))}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, #10b981 ${forwardHedgeRatioPct}%, rgba(148,163,184,0.22) ${forwardHedgeRatioPct}%)`,
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor="fx-carry-bps" className="text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? 'Chi Phí Carry Kỳ Hạn (bps)' : 'Forward Carry Cost (bps/yr)'}
                    </label>
                    <span className="font-mono-tabular font-bold text-[var(--zw-ink)]">
                      {`${carryCostBps} bps`}
                    </span>
                  </div>
                  <input
                    id="fx-carry-bps"
                    data-testid="fx-carry-bps-slider"
                    type="range"
                    min={0}
                    max={300}
                    step={15}
                    value={carryCostBps}
                    onChange={(e) => setCarryCostBps(Number(e.target.value))}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, #d4a853 ${(carryCostBps / 300) * 100}%, rgba(148,163,184,0.22) ${(carryCostBps / 300) * 100}%)`,
                    }}
                  />
                </div>
              </div>

              {/* FX Volatility Compression Bar */}
              <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-3">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-[var(--zw-ink-muted)]">
                    {locale === 'vi'
                      ? 'Biến Động Tỷ Giá Danh Mục (Chưa Hedge → Đã Hedge)'
                      : 'Portfolio FX Volatility (Unhedged → Hedged)'}
                  </span>
                  <span
                    data-testid="fx-hedged-vol"
                    className="font-mono-tabular font-bold text-[#10b981]"
                  >
                    {`${fxResult.unhedgedFxVolPct.toFixed(2)}% → ${fxResult.hedgedFxVolPct.toFixed(2)}%`}
                  </span>
                </div>
                <div className="mt-2 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-16 shrink-0 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                      Unhedged
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--zw-bg)]">
                      <div className="h-full w-full rounded-full bg-[#f43f5e]/75" />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-16 shrink-0 font-mono-tabular text-[10px] text-[#10b981]">
                      Hedged
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--zw-bg)]">
                      <div
                        className="h-full rounded-full bg-[#10b981] transition-all duration-300"
                        style={{ width: `${Math.max(8, volRatioPct)}%` }}
                      />
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                  <span>
                    {`FX VaR 95%: ${formatCompactCurrency(fxResult.fxVar95UnhedgedVnd, currency, locale)} → `}
                    <strong className="text-[var(--zw-ink)]">
                      {formatCompactCurrency(fxResult.fxVar95HedgedVnd, currency, locale)}
                    </strong>
                  </span>
                  <span className="font-bold text-[#06b6d4]">
                    {`-${fxResult.volReductionPct.toFixed(1)}% σ`}
                  </span>
                </div>
              </div>

              {/* 4 Currency Sleeve Telemetry Cards */}
              <div className="grid grid-cols-2 gap-2">
                {fxResult.sleeves.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)]/55 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: s.color }} />
                        <span className="font-mono-tabular text-xs font-bold text-[var(--zw-ink)]">
                          {s.id === 'XAU_SJC' ? 'SJC/XAU' : s.id}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                        {s.hedgeable ? `Hedge ${s.effectiveHedgePct}%` : s.id === 'VND' ? 'Base' : 'Natural'}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[10px] text-[var(--zw-ink-muted)]">
                      {s.instrument}
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-1 font-mono-tabular text-[11px]">
                      <span className="text-[var(--zw-ink-muted)]">
                        {formatCompactCurrency(s.baseValueVnd, currency, locale)}
                      </span>
                      <span
                        className={`font-bold ${
                          s.netHedgedPnlVnd >= 0 ? 'text-[#10b981]' : 'text-[#f43f5e]'
                        }`}
                      >
                        {formatCompactCurrency(s.netHedgedPnlVnd, currency, locale, { signed: true })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom FX P&L Comparison Strip */}
            <div className="mt-4 grid grid-cols-3 gap-2.5 border-t border-[var(--zw-border)] pt-4">
              <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-2.5">
                <div className="text-[10px] text-[var(--zw-ink-muted)]">
                  {locale === 'vi' ? 'P&L Chưa Hedge' : 'Unhedged FX P&L'}
                </div>
                <div
                  data-testid="fx-unhedged-pnl"
                  className={`mt-0.5 font-mono-tabular text-xs font-bold sm:text-sm ${
                    fxResult.unhedgedPnlVnd >= 0 ? 'text-[#10b981]' : 'text-[#f43f5e]'
                  }`}
                >
                  {formatCompactCurrency(fxResult.unhedgedPnlVnd, currency, locale, { signed: true })}
                </div>
              </div>

              <div className="rounded-xl border border-[#06b6d4]/35 bg-[#06b6d4]/10 p-2.5">
                <div className="text-[10px] text-[var(--zw-ink-muted)]">
                  {locale === 'vi' ? 'P&L Ròng Sau Hedge' : 'Net Hedged P&L'}
                </div>
                <div
                  data-testid="fx-net-hedged-pnl"
                  className={`mt-0.5 font-mono-tabular text-xs font-bold sm:text-sm ${
                    fxResult.netHedgedPnlVnd >= 0 ? 'text-[#10b981]' : 'text-[#f43f5e]'
                  }`}
                >
                  {formatCompactCurrency(fxResult.netHedgedPnlVnd, currency, locale, { signed: true })}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-2.5">
                <div className="text-[10px] text-[var(--zw-ink-muted)]">
                  {locale === 'vi' ? 'Phí Carry Kỳ Hạn' : 'Forward Carry Cost'}
                </div>
                <div className="mt-0.5 font-mono-tabular text-xs font-bold text-[var(--zw-gold)] sm:text-sm">
                  {`-${formatCompactCurrency(fxResult.forwardCarryCostVnd, currency, locale)}`}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT 6 COLS: Automated Tax-Loss Harvesting Engine */}
          <div className="zw-card flex min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 lg:col-span-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--zw-border)] pb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <SparklesIcon className="h-4 w-4 shrink-0 text-[#10b981]" />
                    <h3 className="text-sm font-bold text-[var(--zw-ink)] sm:text-[15px]">
                      {locale === 'vi'
                        ? 'Thu Hoạch Lỗ Thuế Tự Động (Wash-Sale-Safe TLH)'
                        : 'Automated Tax-Loss Harvesting (Wash-Sale-Safe)'}
                    </h3>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi'
                      ? 'Tự động phát hiện các lô ETF lỗ tạm thời, chặn vi phạm 30-day wash-sale và hoán đổi sang cặp ETF thay thế tương quan >0.98.'
                      : 'Scans unrealized loss tax lots, blocks 30-day wash-sale violations, and executes high-correlation (>0.98) ETF proxy swaps.'}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="tlh-toggle-btn"
                  onClick={() => setTlhEnabled((prev) => !prev)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono-tabular text-[11px] font-bold transition-colors ${
                    tlhEnabled
                      ? 'border-[var(--zw-forest)] bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
                      : 'border-[var(--zw-border-strong)] bg-[var(--zw-surface-elevated)] text-[var(--zw-ink)] hover:border-[var(--zw-forest)]'
                  }`}
                >
                  <CheckIcon className="h-3.5 w-3.5" />
                  <span>
                    {tlhEnabled
                      ? locale === 'vi'
                        ? 'Auto-TLH: ĐANG CHẠY'
                        : 'Auto-TLH: ACTIVE'
                      : locale === 'vi'
                        ? 'Kích Hoạt Auto-TLH'
                        : 'Run Auto-Harvest'}
                  </span>
                </button>
              </div>

              {/* Marginal Tax Rate Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 px-3 py-2">
                <span className="text-[11px] font-medium text-[var(--zw-ink-muted)]">
                  {locale === 'vi'
                    ? 'Thuế Suất Vốn / Lãi Vốn Quốc Tế (Blended Tax Rate)'
                    : 'Effective Capital Gains Tax Rate'}
                </span>
                <div className="flex items-center gap-1.5">
                  {[15, 20, 28].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      data-testid={`tlh-rate-${rate}`}
                      onClick={() => setTaxBracketPct(rate)}
                      className={`cursor-pointer rounded-md border px-2 py-0.5 font-mono-tabular text-[10px] font-bold transition-colors ${
                        taxBracketPct === rate
                          ? 'border-[#d4a853] bg-[#d4a853]/18 text-[var(--zw-gold)]'
                          : 'border-[var(--zw-border)] text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                      }`}
                    >
                      {`${rate}%`}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3 TLH Net After-Tax Alpha KPIs */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[#10b981]/35 bg-[#10b981]/10 p-2.5">
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Alpha Sau Thuế' : 'Net After-Tax Alpha'}
                  </div>
                  <div
                    data-testid="tlh-alpha-bps"
                    className="mt-0.5 font-mono-tabular text-sm font-bold text-[#10b981] sm:text-base"
                  >
                    {`+${tlhResult.netTaxAlphaBps.toFixed(1)} bps`}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-2.5">
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Thuế Tiết Kiệm Ròng' : 'Net Tax Saved'}
                  </div>
                  <div
                    data-testid="tlh-alpha-saved"
                    className="mt-0.5 font-mono-tabular text-sm font-bold text-[#06b6d4] sm:text-base"
                  >
                    {formatCompactCurrency(tlhResult.netTaxAlphaVnd, currency, locale)}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-2.5">
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Tái Đầu Tư 10 Năm' : '10Y Reinvested Alpha'}
                  </div>
                  <div
                    data-testid="tlh-10y-alpha"
                    className="mt-0.5 font-mono-tabular text-sm font-bold text-[var(--zw-gold)] sm:text-base"
                  >
                    {formatCompactCurrency(tlhResult.compounded10YrTaxAlphaVnd, currency, locale)}
                  </div>
                </div>
              </div>

              {/* Tax Lot Blotter */}
              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--zw-ink-muted)]">
                  <span>
                    {locale === 'vi'
                      ? `Sổ Lô Thuế (${tlhResult.harvestedLotsCount} lô thu hoạch · ${tlhResult.washSaleBlockedCount} lô khóa 30d)`
                      : `Tax-Lot Blotter (${tlhResult.harvestedLotsCount} harvested · ${tlhResult.washSaleBlockedCount} wash-locked)`}
                  </span>
                  <span>{locale === 'vi' ? 'Swap / Tiết Kiệm' : 'Proxy Swap / Net Saved'}</span>
                </div>

                <div className="space-y-1.5">
                  {tlhResult.lots.map((item) => {
                    const isHarvested = tlhEnabled && item.eligibleForHarvest;
                    const badgeClass =
                      item.reasonCode === 'HARVEST_READY'
                        ? isHarvested
                          ? 'border-[#10b981]/45 bg-[#10b981]/15 text-[#10b981]'
                          : 'border-[#06b6d4]/40 bg-[#06b6d4]/10 text-[#06b6d4]'
                        : item.reasonCode === 'WASH_SALE_LOCK'
                          ? 'border-[#f43f5e]/45 bg-[#f43f5e]/12 text-[#f43f5e]'
                          : 'border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] text-[var(--zw-ink-muted)]';

                    const badgeText =
                      item.reasonCode === 'HARVEST_READY'
                        ? isHarvested
                          ? 'HARVESTED'
                          : 'WASH-SAFE'
                        : item.reasonCode === 'WASH_SALE_LOCK'
                          ? '30D WASH LOCK'
                          : 'GAIN HELD';

                    return (
                      <div
                        key={item.lot.id}
                        data-testid={`tlh-lot-${item.lot.id}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)]/55 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono-tabular text-xs font-bold text-[var(--zw-ink)]">
                              {item.lot.ticker}
                            </span>
                            {item.reasonCode === 'HARVEST_READY' && (
                              <span className="font-mono-tabular text-[10px] font-semibold text-[#06b6d4]">
                                {`→ ${item.lot.replacementTicker} (r=${item.lot.pairCorrelation.toFixed(3)})`}
                              </span>
                            )}
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold ${badgeClass}`}
                            >
                              {badgeText}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[10px] text-[var(--zw-ink-muted)]">
                            {`${item.lot.name[locale]} · ${formatPercent(item.unrealizedPnlPct, 1, true)}`}
                          </div>
                        </div>

                        <div className="shrink-0 text-right font-mono-tabular">
                          <div
                            className={`text-xs font-bold ${
                              item.unrealizedPnlVnd < 0 ? 'text-[#f43f5e]' : 'text-[#10b981]'
                            }`}
                          >
                            {formatCompactCurrency(item.unrealizedPnlVnd, currency, locale, {
                              signed: true,
                            })}
                          </div>
                          <div className="text-[10px] font-semibold text-[#10b981]">
                            {item.netTaxSavingsVnd > 0 && tlhEnabled
                              ? `+${formatCompactCurrency(item.netTaxSavingsVnd, currency, locale)}`
                              : '—'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--zw-border)] pt-3 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
              <span>
                {locale === 'vi'
                  ? `Phí giao dịch + thuế 0.1%: ${formatCompactCurrency(tlhResult.totalExecutionCostVnd, currency, locale)}`
                  : `Swap friction + 0.1% transfer tax: ${formatCompactCurrency(tlhResult.totalExecutionCostVnd, currency, locale)}`}
              </span>
              <span className="font-semibold text-[var(--zw-ink)]">
                {`USD Equiv: +$${tlhResult.netTaxAlphaUsd.toLocaleString('en-US')}`}
              </span>
            </div>
          </div>
        </div>

        {/* Row 2: Interactive 30-Year Glidepath Retirement Drawdown Simulator */}
        <div className="zw-card mt-6 rounded-2xl p-4 sm:p-6">
          <div className="flex flex-col gap-4 border-b border-[var(--zw-border)] pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <LayersIcon className="h-4 w-4 shrink-0 text-[var(--zw-gold)]" />
                <h3 className="text-base font-bold text-[var(--zw-ink)] sm:text-lg">
                  {locale === 'vi'
                    ? 'Mô Phỏng Rút Vốn Hưu Trí Glidepath 30 Năm & Rủi Ro Chuỗi Lợi Nhuận'
                    : '30-Year Glidepath Retirement Drawdown & Sequence-of-Returns Simulator'}
                </h3>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--zw-ink-muted)]">
                {locale === 'vi'
                  ? `Kiểm định 200 kịch bản rút vốn thực (đã điều chỉnh lạm phát ${annualInflationPct.toFixed(1)}%/năm) từ quỹ hưu trí ${formatCompactCurrency(effectiveRetirementCorpusVnd, currency, locale)} với đường chuyển dịch Cổ phiếu → Trái phiếu động.`
                  : `200 seeded real-return drawdown paths from a ${formatCompactCurrency(effectiveRetirementCorpusVnd, currency, locale)} retirement corpus testing Safe Withdrawal Rate (3.0%–5.5%) & dynamic equity-to-bond glidepath.`}
              </p>
            </div>

            {/* Strategy Selector Buttons */}
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  {
                    id: 'rising-tent',
                    vi: 'Rising Tent (40→70%)',
                    en: 'Rising Tent (40→70%)',
                  },
                  {
                    id: 'descending',
                    vi: 'Giảm Dần (65→30%)',
                    en: 'Descending (65→30%)',
                  },
                  {
                    id: 'static-60-40',
                    vi: 'Tĩnh 60/40',
                    en: 'Static 60/40',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`glidepath-${opt.id}`}
                  onClick={() => handleSelectGlideStrategy(opt.id)}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 font-mono-tabular text-[11px] font-semibold transition-colors ${
                    glidepathStrategy === opt.id
                      ? 'border-[#d4a853] bg-[#d4a853]/15 text-[var(--zw-gold)]'
                      : 'border-[var(--zw-border)] bg-[var(--zw-surface-elevated)] text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]'
                  }`}
                >
                  {opt[locale]}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid gap-6 lg:grid-cols-12">
            {/* Left 4 cols: Survival Gauge + Sliders */}
            <div className="flex min-w-0 flex-col justify-between space-y-4 lg:col-span-4">
              {/* Circular 30-Year Sequence-of-Returns Survival Gauge */}
              <div className="flex items-center gap-4 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-3.5">
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 96 96" className="h-24 w-24 -rotate-90" aria-hidden="true">
                    <circle
                      cx="48"
                      cy="48"
                      r={gaugeR}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity="0.12"
                      strokeWidth="7.5"
                    />
                    <circle
                      cx="48"
                      cy="48"
                      r={gaugeR}
                      fill="none"
                      stroke={gaugeStroke}
                      strokeWidth="7.5"
                      strokeLinecap="round"
                      strokeDasharray={gaugeCirc}
                      strokeDashoffset={gaugeDashOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span
                      data-testid="glidepath-survival-gauge"
                      className="font-mono-tabular text-lg font-bold text-[var(--zw-ink)]"
                    >
                      {`${glideResult.survivalRatePct.toFixed(0)}%`}
                    </span>
                    <span className="font-mono-tabular text-[9px] text-[var(--zw-ink-muted)]">
                      30Y ALIVE
                    </span>
                  </div>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <div className="text-xs font-bold text-[var(--zw-ink)]">
                    {locale === 'vi' ? 'Xác Suất Sống Sót 30 Năm' : '30-Year Survival Gauge'}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono-tabular text-[10px] font-bold ${survivalGradeClass(glideResult.survivalGrade)}`}
                  >
                    <ShieldCheckIcon className="h-3 w-3" />
                    {glideResult.survivalGrade}
                  </span>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi'
                      ? `Chuỗi Gấu 5N Đầu: ${glideResult.sequenceShockSurvivalPct.toFixed(0)}% sống sót`
                      : `Early-Bear Sequence: ${glideResult.sequenceShockSurvivalPct.toFixed(0)}% survival`}
                  </div>
                </div>
              </div>

              {/* Glidepath Control Sliders */}
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="glidepath-swr" className="font-medium text-[var(--zw-ink-muted)]">
                      {locale === 'vi' ? 'Tỷ Lệ Rút An Toàn (SWR)' : 'Safe Withdrawal Rate (SWR)'}
                    </label>
                    <span
                      data-testid="glidepath-swr-val"
                      className="font-mono-tabular font-bold text-[var(--zw-gold)]"
                    >
                      {formatPercent(swrPct, 1)}
                    </span>
                  </div>
                  <input
                    id="glidepath-swr"
                    data-testid="glidepath-swr-slider"
                    type="range"
                    min={3.0}
                    max={5.5}
                    step={0.1}
                    value={swrPct}
                    onChange={(e) => setSwrPct(Number(e.target.value))}
                    className="zw-slider"
                    style={{
                      background: `linear-gradient(to right, #d4a853 ${((swrPct - 3.0) / 2.5) * 100}%, rgba(148,163,184,0.22) ${((swrPct - 3.0) / 2.5) * 100}%)`,
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <label htmlFor="glidepath-init-eq" className="text-[var(--zw-ink-muted)]">
                        {locale === 'vi' ? 'Cổ Phiếu Năm 0' : 'Start Equity'}
                      </label>
                      <span className="font-mono-tabular font-bold text-[#06b6d4]">
                        {`${initialEquityPct}%`}
                      </span>
                    </div>
                    <input
                      id="glidepath-init-eq"
                      data-testid="glidepath-init-eq-slider"
                      type="range"
                      min={30}
                      max={80}
                      step={5}
                      value={initialEquityPct}
                      onChange={(e) => setInitialEquityPct(Number(e.target.value))}
                      className="zw-slider"
                      style={{
                        background: `linear-gradient(to right, #06b6d4 ${((initialEquityPct - 30) / 50) * 100}%, rgba(148,163,184,0.22) ${((initialEquityPct - 30) / 50) * 100}%)`,
                      }}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <label htmlFor="glidepath-term-eq" className="text-[var(--zw-ink-muted)]">
                        {locale === 'vi' ? 'Cổ Phiếu Năm 30' : 'End Equity'}
                      </label>
                      <span className="font-mono-tabular font-bold text-[#10b981]">
                        {`${terminalEquityPct}%`}
                      </span>
                    </div>
                    <input
                      id="glidepath-term-eq"
                      data-testid="glidepath-term-eq-slider"
                      type="range"
                      min={20}
                      max={80}
                      step={5}
                      value={terminalEquityPct}
                      onChange={(e) => setTerminalEquityPct(Number(e.target.value))}
                      className="zw-slider"
                      style={{
                        background: `linear-gradient(to right, #10b981 ${((terminalEquityPct - 20) / 60) * 100}%, rgba(148,163,184,0.22) ${((terminalEquityPct - 20) / 60) * 100}%)`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Drawdown Monthly Income & Terminal Legacy */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Rút Thực / Tháng' : 'Real Monthly Draw'}
                  </div>
                  <div
                    data-testid="glidepath-monthly-draw"
                    className="mt-1 font-mono-tabular text-sm font-bold text-[#10b981]"
                  >
                    {formatCompactCurrency(
                      glideResult.initialMonthlyWithdrawalRealVnd,
                      currency,
                      locale,
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/60 p-3">
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Di Sản Trung Vị Y30' : 'Y30 Median Legacy'}
                  </div>
                  <div
                    data-testid="glidepath-median-legacy"
                    className="mt-1 font-mono-tabular text-sm font-bold text-[#06b6d4]"
                  >
                    {formatCompactCurrency(
                      glideResult.medianTerminalWealthRealVnd,
                      currency,
                      locale,
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right 8 cols: Interactive Dual-Layer Drawdown + Glidepath SVG */}
            <div className="min-w-0 space-y-3 lg:col-span-8">
              {/* Scrub Telemetry Strip */}
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/70 p-2.5 sm:grid-cols-4">
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Năm Hưu Trí' : 'Retirement Yr'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[var(--zw-gold)]">
                    {`R+${activeGpPoint.year} / 30`}
                  </div>
                </div>
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Cổ Phiếu / Trái Phiếu' : 'Equity / Bond'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[#06b6d4]">
                    {`${activeGpPoint.equityWeightPct}% / ${activeGpPoint.bondWeightPct}%`}
                  </div>
                </div>
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'Quỹ P50 Thực' : 'P50 Real Corpus'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[#10b981]">
                    {formatCompactCurrency(activeGpPoint.p50CorpusRealVnd, currency, locale)}
                  </div>
                </div>
                <div>
                  <div className="font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'P10 Cực Đoan / Sống Sót' : 'P10 Floor / Alive'}
                  </div>
                  <div className="font-mono-tabular text-xs font-bold text-[var(--zw-ink)]">
                    {`${formatCompactCurrency(activeGpPoint.p10CorpusRealVnd, currency, locale)} · ${activeGpPoint.survivalRatePct.toFixed(0)}%`}
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)]/65 p-2">
                <svg
                  viewBox={`0 0 ${GP_W} ${GP_H}`}
                  className="h-auto w-full cursor-crosshair select-none"
                  role="img"
                  aria-label="30-Year Glidepath Retirement Drawdown Chart"
                  data-testid="glidepath-drawdown-svg"
                  onMouseMove={handleGlideSvgPointer}
                  onClick={handleGlideSvgPointer}
                >
                  <defs>
                    <linearGradient id="zwGlideFan" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.26" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0.05" />
                    </linearGradient>
                  </defs>

                  {/* Y Gridlines */}
                  {gpYTicks.map((tk, idx) => (
                    <g key={idx}>
                      <line
                        x1={GP_PAD.left}
                        y1={tk.y}
                        x2={GP_PAD.left + GP_PLOT_W}
                        y2={tk.y}
                        stroke="currentColor"
                        strokeOpacity="0.1"
                        strokeDasharray="3 4"
                      />
                      <text
                        x={GP_PAD.left - 8}
                        y={tk.y + 3.5}
                        textAnchor="end"
                        className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[9.5px]"
                      >
                        {formatCompactCurrency(tk.val, currency, locale)}
                      </text>
                    </g>
                  ))}

                  {/* Fan Band P10 - P90 */}
                  <path d={fanBand} fill="url(#zwGlideFan)" />
                  <path
                    d={p90Line}
                    fill="none"
                    stroke="#06b6d4"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                    strokeOpacity="0.8"
                  />
                  <path
                    d={p50Line}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <path
                    d={p10Line}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />

                  {/* Dynamic Equity-to-Bond Glidepath Allocation Ribbon */}
                  <rect
                    x={GP_PAD.left}
                    y={RIBBON_TOP}
                    width={GP_PLOT_W}
                    height={RIBBON_H}
                    rx="4"
                    fill="#10b981"
                    fillOpacity="0.18"
                  />
                  <path d={equityRibbonPath} fill="#06b6d4" fillOpacity="0.58" />
                  <text
                    x={GP_PAD.left - 8}
                    y={RIBBON_TOP + 14}
                    textAnchor="end"
                    className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[9px] font-semibold"
                  >
                    EQ / BND
                  </text>

                  {/* X ticks */}
                  {gpXTicks.map((yr) => (
                    <text
                      key={yr}
                      x={gpX(yr)}
                      y={GP_H - 8}
                      textAnchor={yr === 0 ? 'start' : yr === 30 ? 'end' : 'middle'}
                      className="fill-[var(--zw-ink-muted)] font-mono-tabular text-[9.5px]"
                    >
                      {`R+${yr}`}
                    </text>
                  ))}

                  {/* Active Crosshair */}
                  <line
                    x1={gpX(activeGpPoint.year)}
                    y1={GP_PAD.top}
                    x2={gpX(activeGpPoint.year)}
                    y2={RIBBON_TOP + RIBBON_H}
                    stroke="#d4a853"
                    strokeOpacity="0.7"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={gpX(activeGpPoint.year)}
                    cy={gpY(activeGpPoint.p50CorpusRealVnd)}
                    r="4.8"
                    fill="var(--zw-emerald)"
                    stroke="var(--zw-svg-ring-stroke)"
                    strokeWidth="1.6"
                  />
                  <circle
                    cx={gpX(activeGpPoint.year)}
                    cy={gpY(activeGpPoint.p10CorpusRealVnd)}
                    r="3.8"
                    fill="var(--zw-crimson)"
                    stroke="var(--zw-svg-ring-stroke)"
                    strokeWidth="1.3"
                  />
                </svg>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--zw-ink-muted)]">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#10b981]" />
                    {locale === 'vi' ? 'P50 Quỹ Hưu Trí Thực' : 'P50 Real Corpus'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#f43f5e]" />
                    {locale === 'vi' ? 'P10 Rủi Ro Chuỗi Gấu' : 'P10 Sequence-of-Returns Stress'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-3 rounded-xs bg-[#06b6d4]/70" />
                    {locale === 'vi' ? 'Tỷ Trọng Cổ Phiếu Glidepath' : 'Dynamic Equity Glidepath Band'}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 font-mono-tabular">
                  <ActivityIcon className="h-3 w-3 text-[var(--zw-gold)]" />
                  {glideResult.p10DepletionYear !== null
                    ? locale === 'vi'
                      ? `P10 cạn vốn tại R+${glideResult.p10DepletionYear}`
                      : `P10 depletes at R+${glideResult.p10DepletionYear}`
                    : locale === 'vi'
                      ? 'P10 sống sót trọn 30 năm'
                      : 'P10 survives full 30 years'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const TaxFxHedgingPanel = memo(TaxFxHedgingPanelInner);
export default TaxFxHedgingPanel;
