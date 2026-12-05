import { useMemo, useState } from 'react';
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
import { PortfolioOptimizerSection } from './PortfolioOptimizerSection';
import { FireSimulatorSection } from './FireSimulatorSection';
import CrisisReplayPanel from './CrisisReplayPanel';
import { TaxAndGoalsSection } from './TaxAndGoalsSection';
import TaxFxHedgingPanel from './TaxFxHedgingPanel';
import EstateTransferStudio from './EstateTransferStudio';
import { AdvisorySection } from './AdvisorySection';
import BlueprintPrintModal from './BlueprintPrintModal';
import { BookingModal } from './BookingModal';
import { SavedPlansDrawer } from './SavedPlansDrawer';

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

export default function WorkbenchDeepSuite({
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
  const [chartMode, setChartMode] = useState<'real' | 'nominal'>('real');
  const [taxConfig, setTaxConfig] = useState<VietnamTaxConfig>(DEFAULT_VIETNAM_TAX_CONFIG);
  const [lifeGoals, setLifeGoals] = useState<LifeGoal[]>(() =>
    createDefaultLifeGoals(19_500_000_000),
  );
  const [estateInput, setEstateInput] = useState<EstateTransferInput>(
    DEFAULT_ESTATE_TRANSFER_INPUT,
  );

  const stressSuite = useMemo(() => {
    const activeAum = Math.max(
      rebalanceSummary.totalPortfolioVnd,
      simulationInput.initialCapitalVnd,
    );
    return runHistoricalStressTestSuite(
      targetWeights,
      activeAum,
      simulationInput.monthlyRetirementExpenseVnd,
      efficientFrontier.maxSharpe.weights,
    );
  }, [
    targetWeights,
    rebalanceSummary.totalPortfolioVnd,
    simulationInput.initialCapitalVnd,
    simulationInput.monthlyRetirementExpenseVnd,
    efficientFrontier.maxSharpe.weights,
  ]);

  const taxResult = useMemo(
    () =>
      calculateVietnamTaxFeeDrag({
        initialCapitalVnd: simulationInput.initialCapitalVnd,
        monthlyContributionVnd: simulationInput.monthlyContributionVnd,
        metrics: portfolioMetrics,
        weights: targetWeights,
        config: taxConfig,
      }),
    [
      simulationInput.initialCapitalVnd,
      simulationInput.monthlyContributionVnd,
      portfolioMetrics,
      targetWeights,
      taxConfig,
    ],
  );

  const goalsResult = useMemo(
    () => evaluateMultiGoalPlan(lifeGoals, simulation, simulation.appliedReturnPct),
    [lifeGoals, simulation],
  );

  const estateResult = useMemo(() => simulateEstateTransfer(estateInput), [estateInput]);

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
    const md = buildEstateMandateMarkdown(estateResult, currency, locale);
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
    <div id="deep-workbench-root" data-testid="deep-workbench-suite">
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
        onSyncToFire={onSyncToFire}
      />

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

      <AdvisorySection
        t={t}
        locale={locale}
        currency={currency}
        onSelectTier={(tier) => onSelectTier(tier)}
      />

      {blueprintModalOpen && (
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
    </div>
  );
}
