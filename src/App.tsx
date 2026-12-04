import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import type {
  AdvisoryTier,
  AssetClassId,
  Currency,
  EstateHeirCount,
  EstateTransferInput,
  HoldingsMap,
  LifeGoal,
  Locale,
  SavedWealthPlan,
  Theme,
  VietnamTaxConfig,
  WealthSimulationInput,
  WeightMap,
} from './types/wealth';
import { TRANSLATIONS } from './i18n/translations';
import { DEFAULT_SIMULATION_INPUT, runMonteCarloSimulation } from './engines/wealthEngine';
import {
  analyzePortfolio,
  applyRebalanceToHoldings,
  createDefaultHoldings,
  createDefaultWeights,
  generateRebalanceTickets,
  normalizeWeights,
} from './engines/portfolio';
import {
  buildMarkowitzFrontier,
  evaluateFrontierEfficiencyGap,
} from './engines/frontierEngine';
import {
  buildDefensiveHedgeWeights,
  runHistoricalStressTestSuite,
} from './engines/stressTestEngine';
import {
  DEFAULT_VIETNAM_TAX_CONFIG,
  calculateVietnamTaxFeeDrag,
  createDefaultLifeGoals,
  evaluateMultiGoalPlan,
} from './engines/taxGoalsEngine';
import {
  DEFAULT_ESTATE_TRANSFER_INPUT,
  buildEstateMandateMarkdown,
  createEqualHeirShares,
  createLegacyTieredShares,
  normalizeEstateAllocation,
  simulateEstateTransfer,
} from './engines/estateTransferEngine';
import {
  buildRebalanceCsvBom,
  buildWealthProjectionCsvBom,
  triggerTextDownload,
} from './engines/exportEngine';
import { loadSavedPlans, persistSavedPlans } from './engines/storage';
import {
  dispatchWave9StageControl,
  extractShortcutEventLike,
  resolveStudioShortcut,
} from './engines/wave9Studio';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import {
  StudioShortcutLegend,
  type StudioShortcutItem,
} from './components/StudioShortcutLegend';

const WealthFrontier3DStage = lazy(() => import('./components/WealthFrontier3DStage'));
const FireSimulatorSection = lazy(() =>
  import('./components/FireSimulatorSection').then((m) => ({ default: m.FireSimulatorSection })),
);
const PortfolioOptimizerSection = lazy(() =>
  import('./components/PortfolioOptimizerSection').then((m) => ({
    default: m.PortfolioOptimizerSection,
  })),
);
const TaxAndGoalsSection = lazy(() =>
  import('./components/TaxAndGoalsSection').then((m) => ({ default: m.TaxAndGoalsSection })),
);
const AdvisorySection = lazy(() =>
  import('./components/AdvisorySection').then((m) => ({ default: m.AdvisorySection })),
);
const SavedPlansDrawer = lazy(() =>
  import('./components/SavedPlansDrawer').then((m) => ({ default: m.SavedPlansDrawer })),
);
const CrisisReplayPanel = lazy(() => import('./components/CrisisReplayPanel'));
const TaxFxHedgingPanel = lazy(() => import('./components/TaxFxHedgingPanel'));
const EstateTransferStudio = lazy(() => import('./components/EstateTransferStudio'));
const BlueprintPrintModal = lazy(() => import('./components/BlueprintPrintModal'));
const VietQrCheckoutModal = lazy(() => import('./components/VietQrCheckoutModal'));

function Hero3DSkeleton() {
  return (
    <section className="vault-grid-bg border-b border-[var(--zw-border)]">
      <div className="mx-auto max-w-7xl px-4 pb-6 pt-4 sm:px-6 lg:px-8 lg:pt-5">
        <div className="zw-card flex h-[560px] items-center justify-center rounded-2xl">
          <span className="font-mono-tabular text-xs font-semibold tracking-[0.16em] text-[var(--zw-forest)] dark:text-[var(--zw-gold)]">
            INITIALIZING 3D SWISS EFFICIENT FRONTIER PBR STAGE...
          </span>
        </div>
      </div>
    </section>
  );
}

function SectionLoadingSkeleton({ label }: { label: string }) {
  return (
    <div className="border-b border-[var(--zw-border)] bg-[var(--zw-bg)] py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="zw-card flex h-44 items-center justify-center rounded-2xl">
          <span className="font-mono-tabular text-xs font-semibold tracking-widest text-[var(--zw-ink-muted)]">
            {label}
          </span>
        </div>
      </div>
    </div>
  );
}

const ZENITH_SECTION_IDS = [
  'top',
  'fire-overview',
  'portfolio-optimizer',
  'estate-transfer',
] as const;

const ZENITH_SHORTCUT_ITEMS: readonly StudioShortcutItem[] = [
  { keys: '1-4', labelEn: 'Jump Core Sections', labelVi: 'Chuyển nhanh phân khu' },
  { keys: 'Space', labelEn: 'Play / Pause 3D Frontier', labelVi: 'Chạy / Tạm dừng 3D Frontier' },
  { keys: 'R', labelEn: 'Reset 3D Camera', labelVi: 'Đặt lại góc nhìn 3D' },
  { keys: 'L', labelEn: 'Toggle EN / VI', labelVi: 'Đổi ngôn ngữ EN / VI' },
  { keys: '?', labelEn: 'Shortcut Legend', labelVi: 'Bảng phím tắt' },
];

export default function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [currency, setCurrency] = useState<Currency>('USD');
  // Default: Swiss Private Banking Editorial Daylight (Alabaster #F7F5F0)
  const [theme, setTheme] = useState<Theme>('light');
  const [chartMode, setChartMode] = useState<'real' | 'nominal'>('real');
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);

  const [simulationInput, setSimulationInput] = useState<WealthSimulationInput>(
    DEFAULT_SIMULATION_INPUT,
  );
  const [targetWeights, setTargetWeights] = useState<WeightMap>(createDefaultWeights);
  const [currentHoldings, setCurrentHoldings] = useState<HoldingsMap>(createDefaultHoldings);
  const [taxConfig, setTaxConfig] = useState<VietnamTaxConfig>(DEFAULT_VIETNAM_TAX_CONFIG);
  const [lifeGoals, setLifeGoals] = useState<LifeGoal[]>(() => createDefaultLifeGoals(19_500_000_000));
  const [estateInput, setEstateInput] = useState<EstateTransferInput>(
    DEFAULT_ESTATE_TRANSFER_INPUT,
  );

  const [savedPlans, setSavedPlans] = useState<SavedWealthPlan[]>(() => loadSavedPlans());
  const [plansDrawerOpen, setPlansDrawerOpen] = useState(false);
  const [blueprintModalOpen, setBlueprintModalOpen] = useState(false);
  const [selectedTier, setSelectedTier] = useState<AdvisoryTier | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const t = TRANSLATIONS[locale];

  // Sync HTML dark class & lang attribute cleanly
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = locale;
  }, [theme, locale]);

  // Persist Client Wealth Profiles to localStorage
  useEffect(() => {
    persistSavedPlans(savedPlans);
  }, [savedPlans]);

  // Global VIP Pro Studio Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (blueprintModalOpen) {
          setBlueprintModalOpen(false);
          return;
        }
        if (selectedTier) {
          setSelectedTier(null);
          return;
        }
        if (plansDrawerOpen) {
          setPlansDrawerOpen(false);
          return;
        }
      }
      const action = resolveStudioShortcut(
        extractShortcutEventLike(e),
        ZENITH_SECTION_IDS.length,
        shortcutHelpOpen,
      );
      if (!action) return;
      if (action.type === 'toggle-pause') {
        e.preventDefault();
        dispatchWave9StageControl('toggle-pause');
      } else if (action.type === 'reset-camera') {
        dispatchWave9StageControl('reset-camera');
      } else if (action.type === 'toggle-lang') {
        setLocale((prev) => (prev === 'en' ? 'vi' : 'en'));
      } else if (action.type === 'toggle-help') {
        e.preventDefault();
        setShortcutHelpOpen((prev) => !prev);
      } else if (action.type === 'close-help') {
        setShortcutHelpOpen(false);
      } else if (action.type === 'section') {
        const targetId = ZENITH_SECTION_IDS[action.index - 1];
        if (targetId) {
          document
            .getElementById(targetId)
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutHelpOpen, blueprintModalOpen, selectedTier, plansDrawerOpen]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  // Core quantitative computations
  const portfolioMetrics = useMemo(() => analyzePortfolio(targetWeights), [targetWeights]);
  const efficientFrontier = useMemo(() => buildMarkowitzFrontier(), []);
  const efficiencyGap = useMemo(
    () => evaluateFrontierEfficiencyGap(targetWeights, efficientFrontier),
    [targetWeights, efficientFrontier],
  );

  const effectiveSimInput = useMemo<WealthSimulationInput>(() => {
    if (simulationInput.riskProfile === 'portfolio') {
      return {
        ...simulationInput,
        customExpectedReturnPct: portfolioMetrics.expectedReturnPct,
        customVolatilityPct: portfolioMetrics.volatilityPct,
      };
    }
    return simulationInput;
  }, [simulationInput, portfolioMetrics]);

  const simulation = useMemo(
    () => runMonteCarloSimulation(effectiveSimInput),
    [effectiveSimInput],
  );

  const rebalanceSummary = useMemo(
    () => generateRebalanceTickets(currentHoldings, targetWeights),
    [currentHoldings, targetWeights],
  );

  // Historical Crisis Stress-Test Replay across 4 macro regimes
  const stressSuite = useMemo(() => {
    const activePortfolioAum = Math.max(
      rebalanceSummary.totalPortfolioVnd,
      simulationInput.initialCapitalVnd,
    );
    return runHistoricalStressTestSuite(
      targetWeights,
      activePortfolioAum,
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

  // Vietnam Tax & Fee Drag Optimizer (10-30 Years)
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

  // Multi-Milestone Life Goals Waterfall
  const goalsResult = useMemo(
    () => evaluateMultiGoalPlan(lifeGoals, simulation, simulation.appliedReturnPct),
    [lifeGoals, simulation],
  );

  // Generational Estate Transfer & Family Trust Simulation (v4.0 Flagship)
  const estateResult = useMemo(() => simulateEstateTransfer(estateInput), [estateInput]);

  // Handlers
  const handleUpdateSimInput = (patch: Partial<WealthSimulationInput>) => {
    setSimulationInput((prev) => ({ ...prev, ...patch }));
  };

  const handleWeightSlide = (assetId: AssetClassId, nextWeight: number) => {
    setTargetWeights((prev) => normalizeWeights(prev, assetId, nextWeight));
  };

  const handleSelectPreset = (weights: WeightMap, label?: string) => {
    const normalized = normalizeWeights(weights);
    setTargetWeights(normalized);
    if (label) {
      const m = analyzePortfolio(normalized);
      showToast(
        locale === 'vi'
          ? `Đã tối ưu sang ${label} — Sharpe ${m.sharpeRatio.toFixed(2)} (μ ${m.expectedReturnPct}% · σ ${m.volatilityPct}%)`
          : `Adopted ${label} — Sharpe ${m.sharpeRatio.toFixed(2)} (μ ${m.expectedReturnPct}% · σ ${m.volatilityPct}%)`,
      );
    }
  };

  const handleHoldingChange = (assetId: AssetClassId, amountVnd: number) => {
    setCurrentHoldings((prev) => ({
      ...prev,
      [assetId]: Math.max(0, Math.round(amountVnd)),
    }));
  };

  const handleExecuteRebalance = () => {
    setCurrentHoldings(applyRebalanceToHoldings(rebalanceSummary));
    showToast(
      locale === 'vi'
        ? 'Đã áp dụng tái cân bằng danh mục — Độ lệch 0.0% (ΣΔ = 0)'
        : 'Portfolio rebalanced to target weights — 0.0% drift (ΣΔ = 0)',
    );
  };

  const handleResetDrift = () => {
    setCurrentHoldings(createDefaultHoldings());
    showToast(
      locale === 'vi'
        ? 'Đã nạp dữ liệu lệch thị trường mẫu để mô phỏng tái cân bằng'
        : 'Simulated market drift restored for rebalance ticket testing',
    );
  };

  const handleSyncToFire = () => {
    setSimulationInput((prev) => ({
      ...prev,
      riskProfile: 'portfolio',
      customExpectedReturnPct: portfolioMetrics.expectedReturnPct,
      customVolatilityPct: portfolioMetrics.volatilityPct,
    }));
    const simEl = document.getElementById('fire-simulator');
    if (simEl) simEl.scrollIntoView({ behavior: 'smooth' });
    showToast(
      locale === 'vi'
        ? `Đã đồng bộ μ=${portfolioMetrics.expectedReturnPct}% · σ=${portfolioMetrics.volatilityPct}% lên Monte Carlo`
        : `Synced μ=${portfolioMetrics.expectedReturnPct}% · σ=${portfolioMetrics.volatilityPct}% to Monte Carlo`,
    );
  };

  const handleApplyDefensiveHedge = () => {
    const hedged = buildDefensiveHedgeWeights(targetWeights);
    setTargetWeights(hedged);
    showToast(
      locale === 'vi'
        ? 'Đã dịch chuyển +10% sang Vàng SJC & Tiền mặt dự phòng khủng hoảng'
        : 'Shifted +10% into SJC Gold & High-Yield Cash crisis buffer',
    );
  };

  const handleApplyMaxSharpeFromStress = () => {
    handleSelectPreset(efficientFrontier.maxSharpe.weights, t.frontierMaxSharpe);
  };

  const handleUpdateTaxConfig = (patch: Partial<VietnamTaxConfig>) => {
    setTaxConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleUpdateGoal = (goalId: string, patch: Partial<LifeGoal>) => {
    setLifeGoals((prev) => prev.map((g) => (g.id === goalId ? { ...g, ...patch } : g)));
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
    showToast(
      locale === 'vi'
        ? 'Đã đồng bộ mục tiêu Hưu trí từ Ngưỡng FIRE & Chân trời Monte Carlo'
        : 'Retirement milestone synced to live FIRE target & horizon',
    );
  };

  // Estate Transfer Studio handlers (v4.0)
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
    setEstateInput((prev) => {
      const shares = createLegacyTieredShares(count, prev.philanthropyPct);
      return {
        ...prev,
        heirsCount: count,
        heirSharesPct: shares,
      };
    });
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
    showToast(
      locale === 'vi'
        ? 'Đã xuất Hồ Sơ Ủy Thác Di Sản & Family Trust (.md UTF-8 BOM)'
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
    showToast(
      locale === 'vi'
        ? 'Đã xuất bảng mô phỏng FIRE định dạng CSV (UTF-8 BOM)'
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
    showToast(
      locale === 'vi'
        ? 'Đã xuất phiếu lệnh tái cân bằng CSV (UTF-8 BOM)'
        : 'Exported Auto-Rebalance Trade Tickets CSV (UTF-8 BOM)',
    );
  };

  const handleSync3DFrontierToFire = (expectedReturnPct: number, volatilityPct: number) => {
    setSimulationInput((prev) => ({
      ...prev,
      riskProfile: 'portfolio',
      customExpectedReturnPct: expectedReturnPct,
      customVolatilityPct: volatilityPct,
    }));
    const simEl = document.getElementById('fire-simulator');
    if (simEl) simEl.scrollIntoView({ behavior: 'smooth' });
    showToast(
      locale === 'vi'
        ? `Đã đồng bộ 3D Frontier μ=${expectedReturnPct.toFixed(1)}% · σ=${volatilityPct.toFixed(1)}% vào Monte Carlo FIRE`
        : `Synced 3D Frontier μ=${expectedReturnPct.toFixed(1)}% · σ=${volatilityPct.toFixed(1)}% to Monte Carlo FIRE`,
    );
  };

  const handleSaveCurrentPlan = (name: string) => {
    const newPlan: SavedWealthPlan = {
      id: `plan-${Date.now()}`,
      name,
      clientTier: 'SWISS PRIVATE V5',
      savedAtIso: new Date().toISOString(),
      simulationInput: effectiveSimInput,
      targetWeights: { ...targetWeights },
      currentHoldings: { ...currentHoldings },
      taxConfig: { ...taxConfig },
      lifeGoals: lifeGoals.map((g) => ({ ...g })),
      summaryP50RealVnd: simulation.finalPoint.p50Real,
      summarySuccessPct: simulation.successProbabilityPct,
      summarySharpe: portfolioMetrics.sharpeRatio,
    };
    setSavedPlans((prev) => [newPlan, ...prev]);
    showToast(
      locale === 'vi' ? `Đã lưu hồ sơ "${name}" vào thiết bị` : `Saved client profile "${name}"`,
    );
  };

  const handleLoadPlan = (plan: SavedWealthPlan) => {
    setSimulationInput(plan.simulationInput);
    setTargetWeights(normalizeWeights(plan.targetWeights));
    setCurrentHoldings(plan.currentHoldings);
    if (plan.taxConfig) {
      setTaxConfig(plan.taxConfig);
    }
    if (plan.lifeGoals && plan.lifeGoals.length > 0) {
      setLifeGoals(plan.lifeGoals);
    }
    showToast(
      locale === 'vi' ? `Đã nạp hồ sơ "${plan.name}"` : `Loaded client profile "${plan.name}"`,
    );
  };

  const handleDeletePlan = (planId: string) => {
    setSavedPlans((prev) => prev.filter((p) => p.id !== planId));
  };

  const handlePrintBlueprint = () => {
    setBlueprintModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[var(--zw-bg)] text-[var(--zw-ink)]">
      <div className="no-print">
        <Header
          t={t}
          locale={locale}
          currency={currency}
          theme={theme}
          savedPlansCount={savedPlans.length}
          onLocaleChange={setLocale}
          onCurrencyChange={setCurrency}
          onThemeToggle={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onOpenSavedPlans={() => setPlansDrawerOpen(true)}
          onPrintBlueprint={handlePrintBlueprint}
        />

        <main>
          {/* v5.0 Flagship: 60fps Three.js PBR Swiss Efficient Frontier & Risk-Yield Surface */}
          <Suspense fallback={<Hero3DSkeleton />}>
            <WealthFrontier3DStage
              locale={locale}
              currency={currency}
              theme={theme}
              onSyncPortfolioToFire={handleSync3DFrontierToFire}
            />
          </Suspense>

          <Suspense
            fallback={<SectionLoadingSkeleton label="LOADING MONTE CARLO FIRE WORKBENCH..." />}
          >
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
              onUpdateInput={handleUpdateSimInput}
              onExportCsv={handleExportWealthCsv}
              onOpenSavePlan={() => setPlansDrawerOpen(true)}
            />
          </Suspense>

          <Suspense
            fallback={<SectionLoadingSkeleton label="LOADING MARKOWITZ 40-PORTFOLIO STUDIO..." />}
          >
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
              onWeightSlide={handleWeightSlide}
              onSelectPreset={handleSelectPreset}
              onHoldingChange={handleHoldingChange}
              onExecuteRebalance={handleExecuteRebalance}
              onResetDrift={handleResetDrift}
              onExportRebalanceCsv={handleExportRebalanceCsv}
              onSyncToFire={handleSyncToFire}
            />
          </Suspense>

          <Suspense
            fallback={<SectionLoadingSkeleton label="LOADING CRISIS STRESS-TEST ENGINE..." />}
          >
            <CrisisReplayPanel
              t={t}
              locale={locale}
              currency={currency}
              suite={stressSuite}
              onApplyDefensiveHedge={handleApplyDefensiveHedge}
              onApplyMaxSharpe={handleApplyMaxSharpeFromStress}
            />
          </Suspense>

          <Suspense
            fallback={<SectionLoadingSkeleton label="LOADING VIETNAM TAX & LIFE GOALS..." />}
          >
            <TaxAndGoalsSection
              t={t}
              locale={locale}
              currency={currency}
              taxConfig={taxConfig}
              taxResult={taxResult}
              goalsResult={goalsResult}
              onUpdateTaxConfig={handleUpdateTaxConfig}
              onUpdateGoal={handleUpdateGoal}
              onSyncRetirementGoal={handleSyncRetirementGoal}
            />
          </Suspense>

          <Suspense
            fallback={
              <SectionLoadingSkeleton label="LOADING MULTI-CURRENCY FX & TAX-LOSS HARVESTING LAB..." />
            }
          >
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
          </Suspense>

          {/* v4.0 Flagship: Generational Wealth Transfer, Family Trust & Estate Liquidity Studio */}
          <Suspense
            fallback={
              <SectionLoadingSkeleton label="LOADING GENERATIONAL ESTATE & FAMILY TRUST STUDIO..." />
            }
          >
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
              onPrintDossier={handlePrintBlueprint}
            />
          </Suspense>

          <Suspense
            fallback={<SectionLoadingSkeleton label="LOADING PRIVATE ADVISORY MANDATES..." />}
          >
            <AdvisorySection
              t={t}
              locale={locale}
              currency={currency}
              onSelectTier={(tier) => setSelectedTier(tier)}
            />
          </Suspense>
        </main>

        <Footer t={t} />
      </div>

      <StudioShortcutLegend
        locale={locale}
        open={shortcutHelpOpen}
        onToggle={() => setShortcutHelpOpen((prev) => !prev)}
        onClose={() => setShortcutHelpOpen(false)}
        items={ZENITH_SHORTCUT_ITEMS}
      />

      {/* Lazy-Loaded A4 Private Wealth & Family Estate Mandate Preview & Print Modal */}
      {blueprintModalOpen && (
        <Suspense fallback={null}>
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
            onClose={() => setBlueprintModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Lazy-Loaded MBBank VietQR Checkout Modal (isolates qrcode chunk) */}
      {selectedTier && (
        <Suspense fallback={null}>
          <VietQrCheckoutModal
            tier={selectedTier}
            t={t}
            locale={locale}
            currency={currency}
            onClose={() => setSelectedTier(null)}
          />
        </Suspense>
      )}

      {plansDrawerOpen && (
        <Suspense fallback={null}>
          <SavedPlansDrawer
            open={plansDrawerOpen}
            t={t}
            locale={locale}
            currency={currency}
            plans={savedPlans}
            onClose={() => setPlansDrawerOpen(false)}
            onSaveCurrent={handleSaveCurrentPlan}
            onLoadPlan={handleLoadPlan}
            onDeletePlan={handleDeletePlan}
          />
        </Suspense>
      )}

      {/* Institutional Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-[var(--zw-gold)]/60 bg-[var(--zw-forest)] px-4 py-3 text-xs font-medium text-[var(--zw-forest-ink)] shadow-xl"
        >
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#D4AE5E]" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
}
