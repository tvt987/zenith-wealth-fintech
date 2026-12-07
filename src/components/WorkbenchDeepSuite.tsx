import {
  Suspense,
  lazy,
  memo,
  startTransition,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { TRANSLATIONS } from '../i18n/translations';
import type {
  AdvisoryTier,
  AssetClassId,
  Currency,
  EfficientFrontierData,
  EstateHeirCount,
  EstateTransferInput,
  FrontierEfficiencyGap,
  HoldingsMap,
  LifeGoal,
  Locale,
  PortfolioMetrics,
  RebalanceSummary,
  SavedWealthPlan,
  VietnamTaxConfig,
  WealthSimulationInput,
  WealthSimulationResult,
  WeightMap,
} from '../types/wealth';
import {
  buildDefensiveHedgeWeights,
  runHistoricalStressTestSuite,
} from '../engines/stressTestEngine';
import {
  DEFAULT_VIETNAM_TAX_CONFIG,
  calculateVietnamTaxFeeDrag,
  createDefaultLifeGoals,
  evaluateMultiGoalPlan,
} from '../engines/taxGoalsEngine';
import {
  DEFAULT_ESTATE_TRANSFER_INPUT,
  buildEstateMandateMarkdown,
  createEqualHeirShares,
  createLegacyTieredShares,
  normalizeEstateAllocation,
  simulateEstateTransfer,
} from '../engines/estateTransferEngine';
import {
  buildRebalanceCsvBom,
  buildWealthProjectionCsvBom,
  triggerTextDownload,
} from '../engines/exportEngine';
import { formatCompactCurrency } from '../engines/format';

const PortfolioOptimizerSection = lazy(() =>
  import('./PortfolioOptimizerSection').then((m) => ({ default: m.PortfolioOptimizerSection })),
);
const FireSimulatorSection = lazy(() =>
  import('./FireSimulatorSection').then((m) => ({ default: m.FireSimulatorSection })),
);
const CrisisReplayPanel = lazy(() => import('./CrisisReplayPanel'));
const TaxAndGoalsSection = lazy(() =>
  import('./TaxAndGoalsSection').then((m) => ({ default: m.TaxAndGoalsSection })),
);
const TaxFxHedgingPanel = lazy(() => import('./TaxFxHedgingPanel'));
const EstateTransferStudio = lazy(() => import('./EstateTransferStudio'));
const AdvisorySection = lazy(() =>
  import('./AdvisorySection').then((m) => ({ default: m.AdvisorySection })),
);
const BlueprintPrintModal = lazy(() => import('./BlueprintPrintModal'));
const BookingModal = lazy(() =>
  import('./BookingModal').then((m) => ({ default: m.BookingModal })),
);
const SavedPlansDrawer = lazy(() =>
  import('./SavedPlansDrawer').then((m) => ({ default: m.SavedPlansDrawer })),
);

export type ZenithDeepTabId =
  | 'mandate-brief'
  | 'portfolio-optimizer'
  | 'fire-simulator'
  | 'stress-test'
  | 'fx-glidepath'
  | 'estate-transfer'
  | 'private-advisory';

const DEEP_WORKBENCH_TABS: ReadonlyArray<{
  id: ZenithDeepTabId;
  code: string;
  en: string;
  vi: string;
}> = [
  { id: 'mandate-brief', code: '00', en: 'Executive Mandate Brief', vi: 'Tổng Quan Ủy Thác' },
  { id: 'portfolio-optimizer', code: '01', en: 'Markowitz & 0 VND Rebalance', vi: 'Markowitz & Tái Cân Bằng' },
  { id: 'fire-simulator', code: '02', en: '200-Path FIRE Horizon', vi: 'Mô Phỏng FIRE 200 Đường' },
  { id: 'stress-test', code: '03', en: 'Crisis Replay & Tax Goals', vi: 'Khủng Hoảng & Thuế VN' },
  { id: 'fx-glidepath', code: '04', en: 'FX Forward & 30Y Glidepath', vi: 'Phòng Vệ Tỷ Giá & Rút Vốn' },
  { id: 'estate-transfer', code: '05', en: '25Y Estate & Family Trust', vi: 'Di Sản & Tín Thác Gia Tộc' },
  { id: 'private-advisory', code: '06', en: 'Zurich Private Advisory', vi: 'Cố Vấn Gia Sản Zürich' },
];

export interface WorkbenchDeepSuiteProps {
  locale: Locale;
  currency: Currency;
  simulationInput: WealthSimulationInput;
  effectiveSimInput: WealthSimulationInput;
  simulation: WealthSimulationResult;
  portfolioMetrics: PortfolioMetrics;
  targetWeights: WeightMap;
  currentHoldings: HoldingsMap;
  efficientFrontier: EfficientFrontierData;
  efficiencyGap: FrontierEfficiencyGap;
  rebalanceSummary: RebalanceSummary;
  savedPlans: SavedWealthPlan[];
  plansDrawerOpen: boolean;
  blueprintModalOpen: boolean;
  selectedTier: AdvisoryTier | null;
  requestedTab?: ZenithDeepTabId;
  requestSeq?: number;
  onUpdateSimInput: (patch: Partial<WealthSimulationInput>) => void;
  onOpenSavePlan: () => void;
  onClosePlansDrawer: () => void;
  onSaveCurrentPlan: (
    name: string,
    taxConfig: VietnamTaxConfig,
    lifeGoals: LifeGoal[],
  ) => void;
  onLoadPlan: (plan: SavedWealthPlan) => void;
  onDeletePlan: (planId: string) => void;
  onWeightSlide: (assetId: AssetClassId, nextWeight: number) => void;
  onSelectPreset: (weights: WeightMap, label?: string) => void;
  onHoldingChange: (assetId: AssetClassId, amountVnd: number) => void;
  onExecuteRebalance: () => void;
  onResetDrift: () => void;
  onSyncToFire: () => void;
  onPrintBlueprint: () => void;
  onCloseBlueprintModal: () => void;
  onSelectTier: (tier: AdvisoryTier | null) => void;
  onShowToast: (msg: string) => void;
}

function WorkbenchDeepSuiteInner({
  locale,
  currency,
  simulationInput,
  effectiveSimInput,
  simulation,
  portfolioMetrics,
  targetWeights,
  currentHoldings,
  efficientFrontier,
  efficiencyGap,
  rebalanceSummary,
  savedPlans,
  plansDrawerOpen,
  blueprintModalOpen,
  selectedTier,
  requestedTab,
  requestSeq,
  onUpdateSimInput,
  onOpenSavePlan,
  onClosePlansDrawer,
  onSaveCurrentPlan,
  onLoadPlan,
  onDeletePlan,
  onWeightSlide,
  onSelectPreset,
  onHoldingChange,
  onExecuteRebalance,
  onResetDrift,
  onSyncToFire,
  onPrintBlueprint,
  onCloseBlueprintModal,
  onSelectTier,
  onShowToast,
}: WorkbenchDeepSuiteProps) {
  const t = TRANSLATIONS[locale];
  const [activeTab, setActiveTab] = useState<ZenithDeepTabId>(
    requestedTab ?? 'mandate-brief',
  );
  const [chartMode, setChartMode] = useState<'real' | 'nominal'>('real');
  const [taxConfig, setTaxConfig] = useState<VietnamTaxConfig>(DEFAULT_VIETNAM_TAX_CONFIG);
  const [lifeGoals, setLifeGoals] = useState<LifeGoal[]>(() =>
    createDefaultLifeGoals(19_500_000_000),
  );
  const [estateInput, setEstateInput] = useState<EstateTransferInput>(
    DEFAULT_ESTATE_TRANSFER_INPUT,
  );

  useEffect(() => {
    if (requestedTab) {
      startTransition(() => {
        setActiveTab(requestedTab);
      });
    }
  }, [requestedTab, requestSeq]);

  const needStressAndGoals = activeTab === 'stress-test' || blueprintModalOpen;
  const needEstate =
    activeTab === 'estate-transfer' || activeTab === 'fire-simulator' || blueprintModalOpen;

  const deferredTargetWeights = useDeferredValue(targetWeights);
  const deferredTaxConfig = useDeferredValue(taxConfig);
  const deferredLifeGoals = useDeferredValue(lifeGoals);
  const deferredEstateInput = useDeferredValue(estateInput);
  const deferredSimInput = useDeferredValue(simulationInput);

  const stressSuite = useMemo(() => {
    if (!needStressAndGoals) return null;
    const activeAum = Math.max(
      rebalanceSummary.totalPortfolioVnd,
      deferredSimInput.initialCapitalVnd,
    );
    return runHistoricalStressTestSuite(
      deferredTargetWeights,
      activeAum,
      deferredSimInput.monthlyRetirementExpenseVnd,
      efficientFrontier.maxSharpe.weights,
    );
  }, [
    needStressAndGoals,
    deferredTargetWeights,
    rebalanceSummary.totalPortfolioVnd,
    deferredSimInput.initialCapitalVnd,
    deferredSimInput.monthlyRetirementExpenseVnd,
    efficientFrontier.maxSharpe.weights,
  ]);

  const taxResult = useMemo(
    () =>
      needStressAndGoals
        ? calculateVietnamTaxFeeDrag({
            initialCapitalVnd: deferredSimInput.initialCapitalVnd,
            monthlyContributionVnd: deferredSimInput.monthlyContributionVnd,
            metrics: portfolioMetrics,
            weights: deferredTargetWeights,
            config: deferredTaxConfig,
          })
        : null,
    [
      needStressAndGoals,
      deferredSimInput.initialCapitalVnd,
      deferredSimInput.monthlyContributionVnd,
      portfolioMetrics,
      deferredTargetWeights,
      deferredTaxConfig,
    ],
  );

  const goalsResult = useMemo(
    () =>
      needStressAndGoals
        ? evaluateMultiGoalPlan(deferredLifeGoals, simulation, simulation.appliedReturnPct)
        : null,
    [needStressAndGoals, deferredLifeGoals, simulation],
  );

  const estateResult = useMemo(
    () => (needEstate ? simulateEstateTransfer(deferredEstateInput) : null),
    [needEstate, deferredEstateInput],
  );

  const handleApplyDefensiveHedge = () => {
    const hedged = buildDefensiveHedgeWeights(targetWeights);
    onSelectPreset(
      hedged,
      locale === 'vi' ? 'Khiên Vàng & Tiền Mặt +10%' : 'Defensive Gold & Cash Buffer',
    );
  };

  const handleApplyMaxSharpe = () => {
    onSelectPreset(efficientFrontier.maxSharpe.weights, t.frontierMaxSharpe);
  };

  const handleSyncRetirementGoal = () => {
    setLifeGoals((prev) =>
      prev.map((g) =>
        g.category === 'retirement'
          ? {
              ...g,
              targetAmountRealVnd: Math.max(5_000_000_000, Math.round(simulation.fireTargetRealVnd)),
              targetYearOffset: simulationInput.horizonYears,
              goalInflationPct: simulationInput.annualInflationPct,
              enabled: true,
            }
          : g,
      ),
    );
    onShowToast(
      locale === 'vi'
        ? 'Đã đồng bộ mục tiêu Hưu trí từ Ngưỡng FIRE thực tế'
        : 'Retirement milestone synced to live Real FIRE target',
    );
  };

  const handleUpdateEstateInput = (patch: Partial<EstateTransferInput>) => {
    setEstateInput((prev) => {
      const merged = { ...prev, ...patch };
      if (patch.philanthropyPct !== undefined) {
        const norm = normalizeEstateAllocation(
          merged.heirsCount,
          merged.heirSharesPct,
          patch.philanthropyPct,
        );
        return {
          ...merged,
          philanthropyPct: norm.philanthropyPct,
          heirSharesPct: norm.heirSharesPct,
        };
      }
      return merged;
    });
  };

  const handleSelectEstateHeirCount = (count: EstateHeirCount) => {
    setEstateInput((prev) => ({
      ...prev,
      heirsCount: count,
      heirSharesPct: createLegacyTieredShares(count, prev.philanthropyPct),
    }));
  };

  const handleSlideHeirShare = (index: number, nextShare: number) => {
    setEstateInput((prev) => {
      const norm = normalizeEstateAllocation(
        prev.heirsCount,
        prev.heirSharesPct,
        prev.philanthropyPct,
        index,
        nextShare,
      );
      return {
        ...prev,
        heirSharesPct: norm.heirSharesPct,
        philanthropyPct: norm.philanthropyPct,
      };
    });
  };

  const handleApplyEstatePreset = (mode: 'equal' | 'legacy') => {
    setEstateInput((prev) => ({
      ...prev,
      heirSharesPct:
        mode === 'equal'
          ? createEqualHeirShares(prev.heirsCount, prev.philanthropyPct)
          : createLegacyTieredShares(prev.heirsCount, prev.philanthropyPct),
    }));
  };

  const handleExportEstateMarkdown = () => {
    const computed = estateResult ?? simulateEstateTransfer(estateInput);
    const md = buildEstateMandateMarkdown(computed, currency, locale);
    triggerTextDownload(
      `zenith-estate-mandate-${currency.toLowerCase()}.md`,
      md,
      'text/markdown;charset=utf-8',
    );
    onShowToast(
      locale === 'vi'
        ? 'Đã xuất Hồ Sơ Ủy Thác Di Sản (.md UTF-8 BOM)'
        : 'Exported Private Estate & Family Trust Mandate (.md UTF-8 BOM)',
    );
  };

  const handleExportWealthCsv = () => {
    const csv = buildWealthProjectionCsvBom(simulation, currency, locale);
    triggerTextDownload(
      `zenith-fire-projection-${currency.toLowerCase()}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
    onShowToast(
      locale === 'vi'
        ? 'Đã xuất bảng mô phỏng FIRE CSV (UTF-8 BOM)'
        : 'Exported Monte Carlo FIRE projection CSV (UTF-8 BOM)',
    );
  };

  const handleExportRebalanceCsv = () => {
    const csv = buildRebalanceCsvBom(rebalanceSummary, currency, locale);
    triggerTextDownload(
      `zenith-rebalance-tickets-${currency.toLowerCase()}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
    onShowToast(
      locale === 'vi'
        ? 'Đã xuất phiếu lệnh tái cân bằng CSV (UTF-8 BOM)'
        : 'Exported Auto-Rebalance Trade Tickets CSV (UTF-8 BOM)',
    );
  };

  return (
    <div id="deep-workbench-root" data-testid="deep-workbench-suite" className="min-h-[620px]">
      {/* Tabbed Zurich Quantitative Workbench Bar (renders strictly 1 active studio -> 0ms scroll stall!) */}
      <div className="no-print border-b border-[var(--zw-border-strong)] bg-[var(--zw-surface)] py-3">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            role="tablist"
            aria-label={locale === 'vi' ? 'Tổ hợp định lượng Zürich' : 'Zurich quantitative studios'}
            className="flex flex-wrap items-center gap-1.5"
          >
            {DEEP_WORKBENCH_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`deep-tab-${tab.id}`}
                  onClick={() => {
                    startTransition(() => {
                      setActiveTab(tab.id);
                    });
                  }}
                  className={`font-mono-tabular cursor-pointer rounded-lg border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                    active
                      ? 'border-[var(--zw-forest)] bg-[var(--zw-forest)] text-[var(--zw-forest-ink)]'
                      : 'border-[var(--zw-border)] bg-[var(--zw-bg)] text-[var(--zw-ink-muted)] hover:border-[var(--zw-gold)] hover:text-[var(--zw-ink)]'
                  }`}
                >
                  <span className="mr-1.5 opacity-75">{tab.code}</span>
                  <span>{locale === 'vi' ? tab.vi : tab.en}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {activeTab === 'mandate-brief' && (
        <section className="border-b border-[var(--zw-border)] bg-[var(--zw-bg)] py-10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="zw-card space-y-6 rounded-2xl p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="max-w-3xl space-y-1.5">
                  <span className="font-mono-tabular inline-block rounded-full border border-[var(--zw-gold)]/50 bg-[var(--zw-gold-soft)] px-3 py-1 text-[10px] font-bold tracking-[0.14em] text-[var(--zw-gold)]">
                    {locale === 'vi'
                      ? 'BẢN TỔNG KẾT ỦY THÁC ZÜRICH BAHNHOFSTRASSE'
                      : 'ZÜRICH BAHNHOFSTRASSE EXECUTIVE MANDATE BRIEF'}
                  </span>
                  <h2 className="font-editorial text-2xl font-bold text-[var(--zw-ink)] sm:text-3xl">
                    {locale === 'vi'
                      ? '6 Phân Khu Định Lượng Chuyên Sâu · Khớp Lệnh Chênh Lệch 0 VNĐ'
                      : '6 Institutional Quantitative Studios · Exact Zero-Sum VND Reconciliation'}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportRebalanceCsv}
                    className="font-mono-tabular cursor-pointer rounded-xl bg-[var(--zw-forest)] px-3.5 py-2 text-xs font-bold text-[var(--zw-forest-ink)] transition-colors hover:bg-[var(--zw-forest-hover)]"
                  >
                    {locale === 'vi' ? 'Xuất Phiếu Lệnh (.CSV)' : 'Export Trade Tickets (.CSV)'}
                  </button>
                  <button
                    type="button"
                    onClick={onPrintBlueprint}
                    className="font-mono-tabular cursor-pointer rounded-xl border border-[var(--zw-border-strong)] bg-[var(--zw-bg)] px-3.5 py-2 text-xs font-bold text-[var(--zw-ink)] transition-colors hover:border-[var(--zw-gold)]"
                  >
                    {locale === 'vi' ? 'Bản In Ủy Thác A4' : 'Printable A4 Mandate'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] p-3.5">
                  <div className="font-mono-tabular text-[10px] font-semibold text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'SHARPE / HIỆU SUẤT BIÊN' : 'SHARPE / FRONTIER SCORE'}
                  </div>
                  <div className="font-mono-tabular mt-1 text-base font-bold text-[var(--zw-emerald)]">
                    {`${portfolioMetrics.sharpeRatio.toFixed(2)} · ${efficiencyGap.efficiencyScorePct}%`}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] p-3.5">
                  <div className="font-mono-tabular text-[10px] font-semibold text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'TRUNG VỊ P50 THỰC' : 'MEDIAN P50 REAL CORPUS'}
                  </div>
                  <div className="font-mono-tabular mt-1 text-base font-bold text-[var(--zw-ink)]">
                    {formatCompactCurrency(simulation.finalPoint.p50Real, currency, locale)}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] p-3.5">
                  <div className="font-mono-tabular text-[10px] font-semibold text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'XÁC SUẤT ĐẠT FIRE' : 'FIRE SUCCESS PROBABILITY'}
                  </div>
                  <div className="font-mono-tabular mt-1 text-base font-bold text-[var(--zw-gold)]">
                    {`${simulation.successProbabilityPct.toFixed(1)}%`}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] p-3.5">
                  <div className="font-mono-tabular text-[10px] font-semibold text-[var(--zw-ink-muted)]">
                    {locale === 'vi' ? 'ĐỐI SOÁT TÁI CÂN BẰNG' : 'ZERO-SUM NET DELTA'}
                  </div>
                  <div className="font-mono-tabular mt-1 text-base font-bold text-[var(--zw-emerald)]">
                    {`ΣΔ = ${rebalanceSummary.netDeltaVnd} VND`}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {DEEP_WORKBENCH_TABS.slice(1).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => startTransition(() => setActiveTab(st.id))}
                    className="cursor-pointer rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] p-4 text-left transition-colors hover:border-[var(--zw-gold)]"
                  >
                    <div className="font-mono-tabular text-[10px] font-bold tracking-wider text-[var(--zw-gold)]">
                      {`STUDIO ${st.code}`}
                    </div>
                    <div className="font-editorial mt-1 text-lg font-bold text-[var(--zw-ink)]">
                      {locale === 'vi' ? st.vi : st.en}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      <Suspense
        fallback={
          <div className="mx-auto flex min-h-[540px] max-w-7xl items-center justify-center px-4 py-12 font-mono-tabular text-xs font-bold tracking-[0.14em] text-[var(--zw-ink-muted)]">
            {locale === 'vi' ? 'ĐANG NẠP PHÂN KHU ĐỊNH LƯỢNG...' : 'LOADING QUANTITATIVE MODULE...'}
          </div>
        }
      >
        {activeTab === 'portfolio-optimizer' && (
          <PortfolioOptimizerSection
            t={t}
            locale={locale}
            currency={currency}
            targetWeights={targetWeights}
            currentHoldings={currentHoldings}
            metrics={portfolioMetrics}
            frontier={efficientFrontier}
            efficiencyGap={efficiencyGap}
            rebalanceSummary={rebalanceSummary}
            onWeightSlide={onWeightSlide}
            onSelectPreset={onSelectPreset}
            onHoldingChange={onHoldingChange}
            onExecuteRebalance={onExecuteRebalance}
            onResetDrift={onResetDrift}
            onExportRebalanceCsv={handleExportRebalanceCsv}
            onSyncToFire={() => {
              startTransition(() => setActiveTab('fire-simulator'));
              onSyncToFire();
            }}
          />
        )}
        {activeTab === 'fire-simulator' && estateResult && (
          <FireSimulatorSection
            t={t}
            locale={locale}
            currency={currency}
            consolidatedAumVnd={estateInput.estateAumVnd}
            estateTrustPreservedVnd={estateResult.netRealWealthPreservedVnd}
            input={effectiveSimInput}
            simulation={simulation}
            portfolioMetrics={portfolioMetrics}
            chartMode={chartMode}
            onChartModeChange={setChartMode}
            onUpdateInput={onUpdateSimInput}
            onExportCsv={handleExportWealthCsv}
            onOpenSavePlan={onOpenSavePlan}
          />
        )}

        {activeTab === 'stress-test' && stressSuite && taxResult && goalsResult && (
          <>
            <CrisisReplayPanel
              t={t}
              locale={locale}
              currency={currency}
              suite={stressSuite}
              onApplyDefensiveHedge={handleApplyDefensiveHedge}
              onApplyMaxSharpe={handleApplyMaxSharpe}
            />

            <TaxAndGoalsSection
              t={t}
              locale={locale}
              currency={currency}
              taxConfig={taxConfig}
              taxResult={taxResult}
              goalsResult={goalsResult}
              onUpdateTaxConfig={(patch) => setTaxConfig((prev) => ({ ...prev, ...patch }))}
              onUpdateGoal={(id, patch) =>
                setLifeGoals((prev) => prev.map((g) => (g.id === id ? { ...g, ...patch } : g)))
              }
              onSyncRetirementGoal={handleSyncRetirementGoal}
            />
          </>
        )}

        {activeTab === 'fx-glidepath' && (
          <TaxFxHedgingPanel
            locale={locale}
            currency={currency}
            portfolioAumVnd={Math.max(
              rebalanceSummary.totalPortfolioVnd,
              simulationInput.initialCapitalVnd,
              12_000_000_000,
            )}
            projectedRetirementCorpusVnd={Math.max(
              simulation.finalPoint.p50Real,
              simulation.fireTargetRealVnd,
            )}
            annualInflationPct={simulationInput.annualInflationPct}
          />
        )}

        {activeTab === 'estate-transfer' && estateResult && (
          <EstateTransferStudio
            locale={locale}
            currency={currency}
            input={estateInput}
            result={estateResult}
            onUpdateInput={handleUpdateEstateInput}
            onSelectHeirCount={handleSelectEstateHeirCount}
            onSlideHeirShare={handleSlideHeirShare}
            onApplyPreset={handleApplyEstatePreset}
            onExportMarkdown={handleExportEstateMarkdown}
            onPrintDossier={onPrintBlueprint}
          />
        )}

        {activeTab === 'private-advisory' && (
          <AdvisorySection
            t={t}
            locale={locale}
            currency={currency}
            onSelectTier={(tier) => onSelectTier(tier)}
          />
        )}

        {blueprintModalOpen && stressSuite && taxResult && goalsResult && estateResult && (
          <BlueprintPrintModal
            open={blueprintModalOpen}
            locale={locale}
            currency={currency}
            simulation={simulation}
            portfolioMetrics={portfolioMetrics}
            frontier={efficientFrontier}
            targetWeights={targetWeights}
            rebalanceSummary={rebalanceSummary}
            stressSuite={stressSuite}
            taxResult={taxResult}
            goalsResult={goalsResult}
            estateResult={estateResult}
            onClose={onCloseBlueprintModal}
          />
        )}

        {selectedTier && (
          <BookingModal
            tier={selectedTier}
            t={t}
            locale={locale}
            currency={currency}
            onClose={() => onSelectTier(null)}
          />
        )}

        {plansDrawerOpen && (
          <SavedPlansDrawer
            open={plansDrawerOpen}
            t={t}
            locale={locale}
            currency={currency}
            plans={savedPlans}
            onClose={onClosePlansDrawer}
            onSaveCurrent={(name) => onSaveCurrentPlan(name, taxConfig, lifeGoals)}
            onLoadPlan={(plan) => {
              if (plan.taxConfig) setTaxConfig(plan.taxConfig);
              if (plan.lifeGoals && plan.lifeGoals.length > 0) setLifeGoals(plan.lifeGoals);
              onLoadPlan(plan);
            }}
            onDeletePlan={onDeletePlan}
          />
        )}
      </Suspense>
    </div>
  );
}

const WorkbenchDeepSuite = memo(WorkbenchDeepSuiteInner);
export default WorkbenchDeepSuite;
