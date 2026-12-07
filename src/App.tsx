import {
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ZenithDeepTabId } from './components/WorkbenchDeepSuite';
import type {
  AdvisoryTier,
  AssetClassId,
  Currency,
  HoldingsMap,
  LifeGoal,
  Locale,
  SavedWealthPlan,
  Theme,
  VietnamTaxConfig,
  WealthSimulationInput,
  WeightMap,
} from './types/wealth';
import {
  DEFAULT_MONTE_CARLO_SEED,
  DEFAULT_SIMULATION_INPUT,
  runMonteCarloSimulation,
} from './engines/wealthEngine';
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
import { loadSavedPlans, persistSavedPlans } from './engines/storage';
import {
  dispatchWave9StageControl,
  extractShortcutEventLike,
  resolveStudioShortcut,
} from './engines/wave9Studio';
import {
  computePrngFingerprint,
  decodeAndVerifyReplayToken,
  encodeReplayToken,
} from './engines/deterministicReplayCodec';
import type { ZenithMacroPresetId, ZenithStageMode } from './stage3d/zenithHeroScene';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import {
  StudioShortcutLegend,
  type StudioShortcutItem,
} from './components/StudioShortcutLegend';

import WealthFrontier3DStage from './components/WealthFrontier3DStage';

const WorkbenchDeepSuite = lazy(() => import('./components/WorkbenchDeepSuite'));
const ProjectDocsDrawer = lazy(() => import('./components/ProjectDocsDrawer'));

const ZENITH_SECTION_IDS = [
  'top',
  'portfolio-optimizer',
  'fire-simulator',
  'estate-transfer',
] as const;

const ZENITH_SHORTCUT_ITEMS: readonly StudioShortcutItem[] = [
  { keys: '1-4', labelEn: 'Jump Core Sections', labelVi: 'Chuyển nhanh phân khu' },
  { keys: 'Space', labelEn: 'Play / Pause 3D Stage', labelVi: 'Chạy / Tạm dừng 3D' },
  { keys: 'R', labelEn: 'Reset 3D Camera', labelVi: 'Đặt lại góc nhìn 3D' },
  { keys: 'L', labelEn: 'Toggle EN / VI', labelVi: 'Đổi ngôn ngữ EN / VI' },
  { keys: '?', labelEn: 'Shortcut Legend', labelVi: 'Bảng phím tắt' },
];

export default function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [theme, setTheme] = useState<Theme>('light');
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);

  const [simulationInput, setSimulationInput] = useState<WealthSimulationInput>({
    ...DEFAULT_SIMULATION_INPUT,
    riskProfile: 'portfolio',
  });
  const [targetWeights, setTargetWeights] = useState<WeightMap>(createDefaultWeights);
  const [currentHoldings, setCurrentHoldings] = useState<HoldingsMap>(createDefaultHoldings);
  const [maxCashCapPct, setMaxCashCapPct] = useState<number>(15);
  const [macroPreset, setMacroPreset] = useState<ZenithMacroPresetId>('balanced');
  const [stageMode, setStageMode] = useState<ZenithStageMode>('surface');

  const [replayStatus, setReplayStatus] = useState<{
    state: 'live' | 'verified' | 'tampered';
    prngCheck: string;
    digestShort: string;
    reason?: string;
  }>(() => ({
    state: 'live',
    prngCheck: computePrngFingerprint(DEFAULT_MONTE_CARLO_SEED, 16),
    digestShort: '',
  }));

  const [workbenchUnlocked, setWorkbenchUnlocked] = useState<boolean>(false);
  const [requestedDeepTab, setRequestedDeepTab] = useState<ZenithDeepTabId>('mandate-brief');
  const [requestSeq, setRequestSeq] = useState<number>(0);
  const [savedPlans, setSavedPlans] = useState<SavedWealthPlan[]>(() => loadSavedPlans());
  const [plansDrawerOpen, setPlansDrawerOpen] = useState(false);
  const [blueprintModalOpen, setBlueprintModalOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [selectedTier, setSelectedTier] = useState<AdvisoryTier | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  // Sync HTML dark class & lang attribute
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = locale;
  }, [theme, locale]);

  useEffect(() => {
    persistSavedPlans(savedPlans);
  }, [savedPlans]);

  useEffect(() => {
    const anyModalOpen =
      shortcutHelpOpen || plansDrawerOpen || blueprintModalOpen || docsOpen || Boolean(selectedTier);
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: anyModalOpen } }),
    );
  }, [shortcutHelpOpen, plansDrawerOpen, blueprintModalOpen, docsOpen, selectedTier]);

  // Wave 15 Anti-Lag: post-scroll 280ms settle mount via startTransition (never mid-wheel-burst!)
  useEffect(() => {
    if (workbenchUnlocked) return;
    let settleTimer = 0;
    const docsPrefetchTimer = window.setTimeout(() => {
      void import('./components/ProjectDocsDrawer').catch(() => {});
    }, 750);
    const prefetchTimer = window.setTimeout(() => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      const run = () => { void import('./components/WorkbenchDeepSuite').catch(() => {}); };
      if (ric) ric(run, { timeout: 2400 });
      else run();
    }, 2800);
    const armSettle = () => {
      if (window.scrollY > 24) {
        if (settleTimer) window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(() => {
          startTransition(() => setWorkbenchUnlocked(true));
        }, 280);
      }
    };
    window.addEventListener('scroll', armSettle, { passive: true });
    window.addEventListener('wheel', armSettle, { passive: true });
    return () => {
      window.clearTimeout(docsPrefetchTimer);
      window.clearTimeout(prefetchTimer);
      if (settleTimer) window.clearTimeout(settleTimer);
      window.removeEventListener('scroll', armSettle);
      window.removeEventListener('wheel', armSettle);
    };
  }, [workbenchUnlocked]);

  // Wave 13 Tamper-Evident ?replay=<token> Hydration on Boot
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = new URLSearchParams(window.location.search).get('replay');
    if (!token) return;

    let cancelled = false;
    decodeAndVerifyReplayToken(token)
      .then((res) => {
        if (cancelled) return;
        if (!res.valid || !res.payload || res.payload.appId !== 'zenith-wealth-fintech') {
          setReplayStatus({
            state: 'tampered',
            prngCheck: computePrngFingerprint(DEFAULT_MONTE_CARLO_SEED, 16),
            digestShort: '',
            reason: res.valid ? 'APP_ID_MISMATCH' : res.reason,
          });
          return;
        }
        const p = res.payload.params;
        const cap =
          typeof p.maxCashCap === 'number'
            ? Math.min(15, Math.max(2, Math.round(p.maxCashCap * 100)))
            : 15;
        setMaxCashCapPct(cap);

        const rawW: WeightMap = {
          'equity-etf': typeof p.wEq === 'number' ? p.wEq : 35,
          'tech-ai': typeof p.wTech === 'number' ? p.wTech : 20,
          'vn-bonds': typeof p.wBond === 'number' ? p.wBond : 25,
          'gold-commodities': typeof p.wGold === 'number' ? p.wGold : 12,
          'cash-reserve': typeof p.wCash === 'number' ? p.wCash : 8,
        };
        let normW = normalizeWeights(rawW);
        if (normW['cash-reserve'] > cap) {
          normW = normalizeWeights(normW, 'cash-reserve', cap);
        }
        setTargetWeights(normW);

        if (
          p.preset === 'conservative' ||
          p.preset === 'balanced' ||
          p.preset === 'growth' ||
          p.preset === 'rate-shock-2022'
        ) {
          setMacroPreset(p.preset);
        }
        if (p.mode === 'surface' || p.mode === 'horizon' || p.mode === 'cutaway') {
          setStageMode(p.mode);
        }
        if (p.lighting === 'night') {
          setTheme('dark');
        } else if (p.lighting === 'daylight') {
          setTheme('light');
        }

        setSimulationInput((prev) => ({
          ...prev,
          seed: res.payload!.seed,
          horizonYears: Math.min(45, Math.max(5, res.payload!.stepCount)),
        }));
        setReplayStatus({
          state: 'verified',
          prngCheck: res.payload.prngCheck,
          digestShort: (res.digestHex ?? '').slice(0, 10),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setReplayStatus({
            state: 'tampered',
            prngCheck: computePrngFingerprint(DEFAULT_MONTE_CARLO_SEED, 16),
            digestShort: '',
            reason: 'DECODE_ERROR',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const unlockAndScrollTo = useCallback((sectionId: string, dockTopPx?: number) => {
    if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    const validTabIds: ZenithDeepTabId[] = [
      'portfolio-optimizer',
      'fire-simulator',
      'stress-test',
      'fx-glidepath',
      'estate-transfer',
      'private-advisory',
    ];
    const matchedTab = validTabIds.includes(sectionId as ZenithDeepTabId)
      ? (sectionId as ZenithDeepTabId)
      : 'portfolio-optimizer';
    startTransition(() => {
      setWorkbenchUnlocked(true);
      setRequestedDeepTab(matchedTab);
      setRequestSeq((s) => s + 1);
    });
    window.setTimeout(() => {
      if (dockTopPx !== undefined) {
        window.scrollTo({ top: dockTopPx, behavior: 'auto' });
      } else {
        const el =
          document.getElementById(sectionId) ?? document.getElementById('deep-workbench-root');
        el?.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    }, 60);
  }, []);

  // Global Studio Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (docsOpen) {
          setDocsOpen(false);
          return;
        }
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
          unlockAndScrollTo(targetId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutHelpOpen, blueprintModalOpen, docsOpen, selectedTier, plansDrawerOpen, unlockAndScrollTo]);

  // Core quantitative computations shared with 3D Hero Stage (deferred Monte Carlo/Sharpe/rebalance for <16ms INP!)
  const portfolioMetrics = useMemo(() => analyzePortfolio(targetWeights), [targetWeights]);
  const deferredTargetWeights = useDeferredValue(targetWeights);
  const deferredSimulationInput = useDeferredValue(simulationInput);
  const deferredCurrentHoldings = useDeferredValue(currentHoldings);
  const deferredPortfolioMetrics = useMemo(
    () => analyzePortfolio(deferredTargetWeights),
    [deferredTargetWeights],
  );
  const efficientFrontier = useMemo(() => buildMarkowitzFrontier(), []);
  const efficiencyGap = useMemo(
    () => evaluateFrontierEfficiencyGap(deferredTargetWeights, efficientFrontier),
    [deferredTargetWeights, efficientFrontier],
  );

  const effectiveSimInput = useMemo<WealthSimulationInput>(() => {
    if (deferredSimulationInput.riskProfile === 'portfolio') {
      return {
        ...deferredSimulationInput,
        customExpectedReturnPct: deferredPortfolioMetrics.expectedReturnPct,
        customVolatilityPct: deferredPortfolioMetrics.volatilityPct,
      };
    }
    return deferredSimulationInput;
  }, [deferredSimulationInput, deferredPortfolioMetrics]);

  const simulation = useMemo(
    () => runMonteCarloSimulation(effectiveSimInput),
    [effectiveSimInput],
  );

  const rebalanceSummary = useMemo(
    () => generateRebalanceTickets(deferredCurrentHoldings, deferredTargetWeights),
    [deferredCurrentHoldings, deferredTargetWeights],
  );

  const handleChangeWeights = useCallback(
    (next: WeightMap, note?: string) => {
      let capped = normalizeWeights(next);
      if (capped['cash-reserve'] > maxCashCapPct) {
        capped = normalizeWeights(capped, 'cash-reserve', maxCashCapPct);
      }
      startTransition(() => {
        setTargetWeights(capped);
      });
      if (note) {
        const m = analyzePortfolio(capped);
        showToast(
          locale === 'vi'
            ? `Đã áp dụng ${note} · Sharpe ${m.sharpeRatio.toFixed(2)}`
            : `Adopted ${note} · Sharpe ${m.sharpeRatio.toFixed(2)}`,
        );
      }
    },
    [locale, maxCashCapPct, showToast],
  );

  const handleWeightSlide = (assetId: AssetClassId, nextWeight: number) => {
    const clamped =
      assetId === 'cash-reserve' ? Math.min(maxCashCapPct, nextWeight) : nextWeight;
    let next = normalizeWeights(targetWeights, assetId, clamped);
    if (next['cash-reserve'] > maxCashCapPct) {
      next = normalizeWeights(next, 'cash-reserve', maxCashCapPct);
    }
    startTransition(() => {
      setTargetWeights(next);
    });
  };

  const handleHoldingChange = (assetId: AssetClassId, amountVnd: number) => {
    startTransition(() => {
      setCurrentHoldings((prev) => ({
        ...prev,
        [assetId]: Math.max(0, Math.round(amountVnd)),
      }));
    });
  };

  const handleExecuteRebalance = () => {
    startTransition(() => {
      setCurrentHoldings(applyRebalanceToHoldings(rebalanceSummary));
    });
    showToast(
      locale === 'vi'
        ? 'Đã khớp lệnh tái cân bằng 0 VND (ΣΔ = 0 ₫)'
        : 'Executed zero-sum rebalance orders (ΣΔ = 0 VND)',
    );
  };

  const handleGenerateRebalanceOrdersHero = () => {
    showToast(
      locale === 'vi'
        ? `Đã tạo lệnh tái cân bằng 0 VND · Luân chuyển ${rebalanceSummary.turnoverPct}% (ΣΔ = ${rebalanceSummary.netDeltaVnd} ₫)`
        : `Generated zero-sum rebalance orders · Turnover ${rebalanceSummary.turnoverPct}% (ΣΔ = ${rebalanceSummary.netDeltaVnd} VND)`,
    );
  };

  const handleResetDrift = () => {
    startTransition(() => {
      setCurrentHoldings(createDefaultHoldings());
    });
    showToast(
      locale === 'vi'
        ? 'Đã nạp dữ liệu lệch thị trường mẫu'
        : 'Restored sample market drift holdings',
    );
  };

  const handleSyncToFire = () => {
    startTransition(() => {
      setSimulationInput((prev) => ({
        ...prev,
        riskProfile: 'portfolio',
        customExpectedReturnPct: portfolioMetrics.expectedReturnPct,
        customVolatilityPct: portfolioMetrics.volatilityPct,
      }));
    });
    unlockAndScrollTo('fire-simulator');
    showToast(
      locale === 'vi'
        ? `Đã đồng bộ μ=${portfolioMetrics.expectedReturnPct}% · σ=${portfolioMetrics.volatilityPct}% sang FIRE`
        : `Synced μ=${portfolioMetrics.expectedReturnPct}% · σ=${portfolioMetrics.volatilityPct}% to FIRE`,
    );
  };

  const handleSealReplayUrl = async () => {
    try {
      const seed = simulationInput.seed ?? DEFAULT_MONTE_CARLO_SEED;
      const encoded = await encodeReplayToken({
        appId: 'zenith-wealth-fintech',
        seed,
        stepCount: simulationInput.horizonYears,
        params: {
          lighting: theme === 'dark' ? 'night' : 'daylight',
          maxCashCap: Number((maxCashCapPct / 100).toFixed(2)),
          mode: stageMode,
          preset: macroPreset,
          wBond: targetWeights['vn-bonds'],
          wCash: targetWeights['cash-reserve'],
          wEq: targetWeights['equity-etf'],
          wGold: targetWeights['gold-commodities'],
          wTech: targetWeights['tech-ai'],
        },
        events: [
          {
            frame: 1,
            action: 'rebalance',
            value: Number((maxCashCapPct / 100).toFixed(2)),
          },
        ],
      });

      const url = new URL(window.location.href);
      url.searchParams.set('replay', encoded.token);
      window.history.replaceState(null, '', `${url.pathname}?${url.searchParams.toString()}${url.hash}`);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url.toString()).catch(() => undefined);
      }

      setReplayStatus({
        state: 'verified',
        prngCheck: encoded.payload.prngCheck,
        digestShort: encoded.digestHex.slice(0, 10),
      });
      showToast(
        locale === 'vi'
          ? `Đã niêm phong ?replay= SHA-256 ${encoded.digestHex.slice(0, 10)}`
          : `Sealed tamper-evident ?replay= SHA-256 ${encoded.digestHex.slice(0, 10)}`,
      );
    } catch {
      showToast(locale === 'vi' ? 'Không thể tạo mã ?replay=' : 'Unable to seal ?replay= token');
    }
  };

  const handleSaveCurrentPlan = (
    name: string,
    taxConfig: VietnamTaxConfig,
    lifeGoals: LifeGoal[],
  ) => {
    const newPlan: SavedWealthPlan = {
      id: `plan-${Date.now()}`,
      name,
      clientTier: 'ZURICH PRIVATE',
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
      locale === 'vi' ? `Đã lưu hồ sơ "${name}"` : `Saved client profile "${name}"`,
    );
  };

  const handleLoadPlan = (plan: SavedWealthPlan) => {
    setSimulationInput(plan.simulationInput);
    let norm = normalizeWeights(plan.targetWeights);
    if (norm['cash-reserve'] > maxCashCapPct) {
      norm = normalizeWeights(norm, 'cash-reserve', maxCashCapPct);
    }
    setTargetWeights(norm);
    setCurrentHoldings(plan.currentHoldings);
    showToast(
      locale === 'vi' ? `Đã nạp hồ sơ "${plan.name}"` : `Loaded client profile "${plan.name}"`,
    );
  };

  return (
    <div className="min-h-screen bg-[var(--zw-bg)] text-[var(--zw-ink)]">
      <div className="no-print">
        <Header
          locale={locale}
          currency={currency}
          savedPlansCount={savedPlans.length}
          onLocaleChange={(next) => startTransition(() => setLocale(next))}
          onCurrencyChange={(next) => startTransition(() => setCurrency(next))}
          onOpenDocs={() => setDocsOpen(true)}
          onPrefetchDocs={() => {
            void import('./components/ProjectDocsDrawer').catch(() => {});
          }}
          onOpenSavedPlans={() => {
            startTransition(() => {
              setWorkbenchUnlocked(true);
              setPlansDrawerOpen(true);
            });
          }}
          onPrintBlueprint={() => {
            startTransition(() => {
              setWorkbenchUnlocked(true);
              setBlueprintModalOpen(true);
            });
          }}
          onNavigateSection={(id) => unlockAndScrollTo(id)}
          onToggleShortcuts={() => setShortcutHelpOpen((p) => !p)}
        />

        <main>
          <WealthFrontier3DStage
            locale={locale}
            currency={currency}
            theme={theme}
            targetWeights={targetWeights}
            portfolioMetrics={portfolioMetrics}
            frontier={efficientFrontier}
            rebalanceSummary={rebalanceSummary}
            simulationInput={effectiveSimInput}
            simulation={simulation}
            maxCashCapPct={maxCashCapPct}
            macroPreset={macroPreset}
            stageMode={stageMode}
            replayStatus={replayStatus}
            onThemeToggle={() =>
              startTransition(() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark')))
            }
            onChangeWeights={handleChangeWeights}
            onChangeMaxCashCapPct={(cap) => startTransition(() => setMaxCashCapPct(cap))}
            onChangeMacroPreset={(p) => startTransition(() => setMacroPreset(p))}
            onChangeStageMode={(m) => startTransition(() => setStageMode(m))}
            onGenerateRebalanceOrders={handleGenerateRebalanceOrdersHero}
            onJumpDeepWorkbench={() => startTransition(() => setWorkbenchUnlocked(true))}
            onSealReplayUrl={handleSealReplayUrl}
          />

          {/* Single Deferred Deep Quantitative Workbench Chunk (Rule 5: <=4 eager T=0 chunks + 1 deferred) */}
          {workbenchUnlocked ? (
            <Suspense
              fallback={
                <section className="border-b border-[var(--zw-border)] bg-[var(--zw-bg)] py-16">
                  <div className="mx-auto max-w-[1440px] px-4">
                    <div className="zw-card flex min-h-[560px] items-center justify-center rounded-2xl p-8">
                      <span className="font-mono-tabular text-xs font-bold tracking-[0.14em] text-[var(--zw-ink-muted)]">
                        LOADING QUANTITATIVE PRIVATE BANKING WORKBENCH...
                      </span>
                    </div>
                  </div>
                </section>
              }
            >
              <WorkbenchDeepSuite
                locale={locale}
                currency={currency}
                simulationInput={simulationInput}
                effectiveSimInput={effectiveSimInput}
                simulation={simulation}
                portfolioMetrics={portfolioMetrics}
                targetWeights={targetWeights}
                currentHoldings={currentHoldings}
                efficientFrontier={efficientFrontier}
                efficiencyGap={efficiencyGap}
                rebalanceSummary={rebalanceSummary}
                savedPlans={savedPlans}
                plansDrawerOpen={plansDrawerOpen}
                blueprintModalOpen={blueprintModalOpen}
                selectedTier={selectedTier}
                requestedTab={requestedDeepTab}
                requestSeq={requestSeq}
                onUpdateSimInput={(patch) =>
                  startTransition(() => setSimulationInput((prev) => ({ ...prev, ...patch })))
                }
                onOpenSavePlan={() => setPlansDrawerOpen(true)}
                onClosePlansDrawer={() => setPlansDrawerOpen(false)}
                onSaveCurrentPlan={handleSaveCurrentPlan}
                onLoadPlan={handleLoadPlan}
                onDeletePlan={(id) => setSavedPlans((prev) => prev.filter((p) => p.id !== id))}
                onWeightSlide={handleWeightSlide}
                onSelectPreset={handleChangeWeights}
                onHoldingChange={handleHoldingChange}
                onExecuteRebalance={handleExecuteRebalance}
                onResetDrift={handleResetDrift}
                onSyncToFire={handleSyncToFire}
                onPrintBlueprint={() => setBlueprintModalOpen(true)}
                onCloseBlueprintModal={() => setBlueprintModalOpen(false)}
                onSelectTier={setSelectedTier}
                onShowToast={showToast}
              />
            </Suspense>
          ) : (
            <section
              id="workbench-preview-gate"
              className="border-b border-[var(--zw-border)] bg-[var(--zw-bg)] py-12"
            >
              <div className="mx-auto max-w-[1440px] px-4">
                <div className="zw-card flex min-h-[500px] flex-col items-start justify-between gap-6 rounded-2xl p-6 sm:p-8">
                  <div className="max-w-3xl space-y-2.5">
                    <span className="font-mono-tabular inline-block rounded-full border border-[var(--zw-gold)]/50 bg-[var(--zw-gold-soft)] px-3 py-1 text-[10px] font-bold tracking-[0.14em] text-[var(--zw-gold)]">
                      {locale === 'vi'
                        ? 'TỔ HỢP ĐỊNH LƯỢNG ZÜRICH · TẢI TRỄ THEO YÊU CẦU'
                        : 'ZÜRICH QUANTITATIVE SUITE · DEFERRED ON-DEMAND ENGINE'}
                    </span>
                    <h2 className="font-editorial text-2xl font-bold text-[var(--zw-ink)] sm:text-3xl">
                      {locale === 'vi'
                        ? 'Studio Markowitz 40 Danh Mục, FIRE 200 Kịch Bản, FX/TLH & Di Sản Family Trust'
                        : '40-Portfolio Markowitz Studio, 200-Path FIRE, FX/TLH & Family Trust Suite'}
                    </h2>
                    <p className="text-sm leading-relaxed text-[var(--zw-ink-muted)]">
                      {locale === 'vi'
                        ? 'Cuộn xuống hoặc chọn Bàn Định Lượng để mở ngay toàn bộ bảng phiếu lệnh tái cân bằng 0 VND, kiểm định khủng hoảng vĩ mô 4 thời kỳ, tối ưu thuế Việt Nam và kế hoạch chuyển giao di sản 25 năm.'
                        : 'Scroll naturally or open the Deep Workbench to inspect cash-neutral 0 VND trade tickets, 4-regime historical crisis replay, multi-currency FX forward hedging, and 25-year generational trust modeling.'}
                    </p>
                  </div>

                  <div className="grid w-full gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] p-4">
                      <div className="font-mono-tabular text-[10px] font-bold text-[var(--zw-gold)]">
                        {locale === 'vi'
                          ? '01 · TỐI ƯU FISTA & TÁI CÂN BẰNG 0 ₫'
                          : '01 · FISTA & ZERO-SUM REBALANCE'}
                      </div>
                      <p className="mt-1 text-xs text-[var(--zw-ink-muted)]">
                        {locale === 'vi'
                          ? '40 danh mục biên hiệu quả & khớp lệnh chênh lệch 0 VND.'
                          : '40 optimal frontier nodes & exact 0 VND integer trade reconciliation.'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] p-4">
                      <div className="font-mono-tabular text-[10px] font-bold text-[var(--zw-gold)]">
                        {locale === 'vi'
                          ? '02 · 200 KỊCH BẢN GBM & KHỦNG HOẢNG'
                          : '02 · 200-PATH GBM & CRISIS REPLAY'}
                      </div>
                      <p className="mt-1 text-xs text-[var(--zw-ink-muted)]">
                        {locale === 'vi'
                          ? 'Phân vị P10/P50/P90 sau lạm phát & kiểm định sức bền khủng hoảng.'
                          : 'Inflation-discounted P10/P50/P90 quantiles & 4-regime stress drawdown.'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-bg)] p-4">
                      <div className="font-mono-tabular text-[10px] font-bold text-[var(--zw-gold)]">
                        {locale === 'vi'
                          ? '03 · PHÒNG VỆ TỶ GIÁ & TÍN THÁC GIA TỘC'
                          : '03 · FX HEDGE & ESTATE TRUST'}
                      </div>
                      <p className="mt-1 text-xs text-[var(--zw-ink-muted)]">
                        {locale === 'vi'
                          ? 'Phòng ngừa tỷ giá VND/USD/EUR/Vàng & quỹ tín thác gia tộc.'
                          : 'Wash-sale-safe tax-loss harvesting & 25-year family trust preservation.'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setWorkbenchUnlocked(true)}
                    className="font-mono-tabular cursor-pointer rounded-xl bg-[var(--zw-forest)] px-4 py-2.5 text-xs font-bold text-[var(--zw-forest-ink)] transition-colors hover:bg-[var(--zw-forest-hover)]"
                  >
                    {locale === 'vi'
                      ? 'Mở Toàn Bộ Bàn Định Lượng Chuyên Sâu'
                      : 'Mount Full Quantitative Deep Workbench'}
                  </button>
                </div>
              </div>
            </section>
          )}
        </main>

        <Footer locale={locale} />
      </div>

      <StudioShortcutLegend
        locale={locale}
        open={shortcutHelpOpen}
        onClose={() => setShortcutHelpOpen(false)}
        items={ZENITH_SHORTCUT_ITEMS}
      />

      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            locale={locale}
            open={docsOpen}
            onOpenChange={setDocsOpen}
            hideLauncher
          />
        </Suspense>
      )}

      {/* Top-Right Toast (Zero bottom viewport overlap per Rule 14) */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 top-16 z-50 max-w-sm rounded-xl border border-[#C8A253]/70 bg-[#0F5132] px-3.5 py-2.5 text-xs font-medium text-[#F6F4EE] shadow-lg"
        >
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#E5C886]" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
}
