import { useEffect, useMemo, useState } from 'react';
import type {
  AdvisoryTier,
  AssetClassId,
  Currency,
  HoldingsMap,
  Locale,
  SavedWealthPlan,
  Theme,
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
  generateEfficientFrontier,
  generateRebalanceTickets,
  normalizeWeights,
} from './engines/portfolio';
import {
  buildRebalanceCsvBom,
  buildWealthProjectionCsvBom,
  triggerTextDownload,
} from './engines/exportEngine';
import { loadSavedPlans, persistSavedPlans } from './engines/storage';
import { Header } from './components/Header';
import { FireSimulatorSection } from './components/FireSimulatorSection';
import { PortfolioOptimizerSection } from './components/PortfolioOptimizerSection';
import { AdvisorySection } from './components/AdvisorySection';
import { BookingModal } from './components/BookingModal';
import { SavedPlansDrawer } from './components/SavedPlansDrawer';
import { PrintBlueprint } from './components/PrintBlueprint';
import { Footer } from './components/Footer';

export default function App() {
  const [locale, setLocale] = useState<Locale>('vi');
  const [currency, setCurrency] = useState<Currency>('VND');
  const [theme, setTheme] = useState<Theme>('dark');
  const [chartMode, setChartMode] = useState<'real' | 'nominal'>('real');

  const [simulationInput, setSimulationInput] = useState<WealthSimulationInput>(
    DEFAULT_SIMULATION_INPUT,
  );
  const [targetWeights, setTargetWeights] = useState<WeightMap>(createDefaultWeights);
  const [currentHoldings, setCurrentHoldings] = useState<HoldingsMap>(createDefaultHoldings);

  const [savedPlans, setSavedPlans] = useState<SavedWealthPlan[]>(() => loadSavedPlans());
  const [plansDrawerOpen, setPlansDrawerOpen] = useState(false);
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

  // Persist saved plans to localStorage
  useEffect(() => {
    persistSavedPlans(savedPlans);
  }, [savedPlans]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  // Core quantitative computations
  const portfolioMetrics = useMemo(() => analyzePortfolio(targetWeights), [targetWeights]);
  const efficientFrontier = useMemo(() => generateEfficientFrontier(), []);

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

  // Handlers
  const handleUpdateSimInput = (patch: Partial<WealthSimulationInput>) => {
    setSimulationInput((prev) => ({ ...prev, ...patch }));
  };

  const handleWeightSlide = (assetId: AssetClassId, nextWeight: number) => {
    setTargetWeights((prev) => normalizeWeights(prev, assetId, nextWeight));
  };

  const handleSelectPreset = (weights: WeightMap) => {
    setTargetWeights(normalizeWeights(weights));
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

  const handleSaveCurrentPlan = (name: string) => {
    const newPlan: SavedWealthPlan = {
      id: `plan-${Date.now()}`,
      name,
      savedAtIso: new Date().toISOString(),
      simulationInput: effectiveSimInput,
      targetWeights: { ...targetWeights },
      currentHoldings: { ...currentHoldings },
      summaryP50RealVnd: simulation.finalPoint.p50Real,
      summarySuccessPct: simulation.successProbabilityPct,
      summarySharpe: portfolioMetrics.sharpeRatio,
    };
    setSavedPlans((prev) => [newPlan, ...prev]);
    showToast(
      locale === 'vi' ? `Đã lưu kế hoạch "${name}" vào thiết bị` : `Saved "${name}" to browser vault`,
    );
  };

  const handleLoadPlan = (plan: SavedWealthPlan) => {
    setSimulationInput(plan.simulationInput);
    setTargetWeights(normalizeWeights(plan.targetWeights));
    setCurrentHoldings(plan.currentHoldings);
    showToast(
      locale === 'vi' ? `Đã nạp kịch bản "${plan.name}"` : `Loaded blueprint "${plan.name}"`,
    );
  };

  const handleDeletePlan = (planId: string) => {
    setSavedPlans((prev) => prev.filter((p) => p.id !== planId));
  };

  const handlePrintBlueprint = () => {
    window.print();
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
          <FireSimulatorSection
            t={t}
            locale={locale}
            currency={currency}
            input={effectiveSimInput}
            simulation={simulation}
            portfolioMetrics={portfolioMetrics}
            chartMode={chartMode}
            onChartModeChange={setChartMode}
            onUpdateInput={handleUpdateSimInput}
            onExportCsv={handleExportWealthCsv}
            onOpenSavePlan={() => setPlansDrawerOpen(true)}
          />

          <PortfolioOptimizerSection
            t={t}
            locale={locale}
            currency={currency}
            targetWeights={targetWeights}
            currentHoldings={currentHoldings}
            metrics={portfolioMetrics}
            frontier={efficientFrontier}
            rebalanceSummary={rebalanceSummary}
            onWeightSlide={handleWeightSlide}
            onSelectPreset={handleSelectPreset}
            onHoldingChange={handleHoldingChange}
            onExecuteRebalance={handleExecuteRebalance}
            onResetDrift={handleResetDrift}
            onExportRebalanceCsv={handleExportRebalanceCsv}
            onSyncToFire={handleSyncToFire}
          />

          <AdvisorySection
            t={t}
            locale={locale}
            currency={currency}
            onSelectTier={(tier) => setSelectedTier(tier)}
          />
        </main>

        <Footer t={t} />
      </div>

      {/* Printable A4 Investment Policy Statement */}
      <PrintBlueprint
        locale={locale}
        currency={currency}
        simulation={simulation}
        portfolioMetrics={portfolioMetrics}
        targetWeights={targetWeights}
        rebalanceSummary={rebalanceSummary}
      />

      {/* Modals & Drawers */}
      <BookingModal
        tier={selectedTier}
        t={t}
        locale={locale}
        currency={currency}
        onClose={() => setSelectedTier(null)}
      />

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

      {/* Institutional Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-[#d4a853]/50 bg-[#0c111b] px-4 py-3 text-xs font-medium text-[#f8fafc] shadow-xl"
        >
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#10b981]" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
}
