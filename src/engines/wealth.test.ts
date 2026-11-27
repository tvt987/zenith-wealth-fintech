import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SIMULATION_INPUT,
  RISK_PROFILES,
  computeFireTargetReal,
  createSeededRng,
  discountForInflation,
  findExactFireYear,
  quantileSorted,
  runMonteCarloSimulation,
} from './wealthEngine';
import {
  ASSET_CLASSES,
  ASSET_IDS,
  PORTFOLIO_PRESETS,
  RISK_FREE_RATE_PCT,
  analyzePortfolio,
  applyRebalanceToHoldings,
  createDefaultHoldings,
  createDefaultWeights,
  generateEfficientFrontier,
  generateRebalanceTickets,
  normalizeWeights,
} from './portfolio';
import {
  FRONTIER_PORTFOLIO_COUNT,
  buildMarkowitzFrontier,
  evaluateFrontierEfficiencyGap,
  projectOntoSimplex,
} from './frontierEngine';
import {
  CRISIS_REGIMES,
  REPLAY_HORIZON_MONTHS,
  buildDefensiveHedgeWeights,
  classifyResilienceGrade,
  runHistoricalStressTestSuite,
  simulateCrisisRegime,
} from './stressTestEngine';
import {
  DEFAULT_VIETNAM_TAX_CONFIG,
  VIETNAM_DIVIDEND_WITHHOLDING_PCT,
  VIETNAM_TRANSFER_TAX_PCT,
  calculateVietnamTaxFeeDrag,
  computeRequiredMonthlySinkingDca,
  createDefaultLifeGoals,
  evaluateMultiGoalPlan,
} from './taxGoalsEngine';
import {
  MBBANK_CONFIG,
  buildVietQrPayload,
  computeCrc16Ccitt,
  sanitizeVietQrMemo,
} from './vietqr';
import { getSeededPlans } from './storage';
import { ADVISORY_TIERS } from '../data/advisory';
import { buildRebalanceCsvBom, buildWealthProjectionCsvBom } from './exportEngine';
import { VND_PER_USD, formatCompactCurrency, formatCurrency, vndToCurrency } from './format';
import type { HoldingsMap, WeightMap } from '../types/wealth';

describe('Zenith Wealth — Deterministic Monte Carlo & FIRE Engine', () => {
  it('produces bit-for-bit deterministic trajectories for identical seeds', () => {
    const runA = runMonteCarloSimulation(DEFAULT_SIMULATION_INPUT);
    const runB = runMonteCarloSimulation(DEFAULT_SIMULATION_INPUT);

    expect(runA.pathsCount).toBe(200);
    expect(runA.series.length).toBe(DEFAULT_SIMULATION_INPUT.horizonYears + 1);
    expect(runA.finalPoint.p50Nominal).toBe(runB.finalPoint.p50Nominal);
    expect(runA.finalPoint.p10Real).toBe(runB.finalPoint.p10Real);
    expect(runA.finalPoint.p90Real).toBe(runB.finalPoint.p90Real);
    expect(runA.successProbabilityPct).toBe(runB.successProbabilityPct);
    expect(runA.fireYearP50).toBe(runB.fireYearP50);
  });

  it('strictly preserves P10 <= P50 <= P90 across every horizon year (nominal & real)', () => {
    const result = runMonteCarloSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      horizonYears: 30,
      riskProfile: 'high-alpha',
    });

    for (const pt of result.series) {
      expect(pt.p10Nominal).toBeLessThanOrEqual(pt.p50Nominal);
      expect(pt.p50Nominal).toBeLessThanOrEqual(pt.p90Nominal);
      expect(pt.p10Real).toBeLessThanOrEqual(pt.p50Real);
      expect(pt.p50Real).toBeLessThanOrEqual(pt.p90Real);
      expect(pt.p10Real).toBeGreaterThanOrEqual(0);
    }
  });

  it('starts Year 0 at exact initialCapitalVnd for all percentiles', () => {
    const result = runMonteCarloSimulation(DEFAULT_SIMULATION_INPUT);
    const y0 = result.series[0];
    expect(y0.year).toBe(0);
    expect(y0.p10Nominal).toBe(DEFAULT_SIMULATION_INPUT.initialCapitalVnd);
    expect(y0.p50Nominal).toBe(DEFAULT_SIMULATION_INPUT.initialCapitalVnd);
    expect(y0.p90Nominal).toBe(DEFAULT_SIMULATION_INPUT.initialCapitalVnd);
    expect(y0.p50Real).toBe(DEFAULT_SIMULATION_INPUT.initialCapitalVnd);
  });

  it('discounts nominal wealth to real purchasing power accurately', () => {
    const discounted = discountForInflation(1_000_000_000, 5, 10);
    const expected = 1_000_000_000 / Math.pow(1.05, 10);
    expect(discounted).toBeCloseTo(expected, 4);

    const sim = runMonteCarloSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      annualInflationPct: 4.5,
      horizonYears: 15,
    });
    const finalPt = sim.finalPoint;
    const expectedFactor = Math.pow(1.045, 15);
    expect(finalPt.p50Real).toBeCloseTo(finalPt.p50Nominal / expectedFactor, 2);
    expect(finalPt.p50Real).toBeLessThan(finalPt.p50Nominal);
  });

  it('preserves real === nominal when annual inflation is 0%', () => {
    const sim = runMonteCarloSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      annualInflationPct: 0,
      horizonYears: 12,
    });
    for (const pt of sim.series) {
      expect(pt.p50Real).toBeCloseTo(pt.p50Nominal, 6);
      expect(pt.fireTargetReal).toBeCloseTo(pt.fireTargetNominal, 6);
    }
  });

  it('computes FIRE Target Real correctly from monthly retirement expense & SWR', () => {
    expect(computeFireTargetReal(50_000_000, 4.0)).toBeCloseTo(15_000_000_000, 2);
    expect(computeFireTargetReal(50_000_000, 3.5)).toBeGreaterThan(
      computeFireTargetReal(50_000_000, 4.0),
    );
  });

  it('returns FIRE year 0 when initial capital already meets or exceeds FIRE target', () => {
    const sim = runMonteCarloSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      initialCapitalVnd: 25_000_000_000,
      monthlyRetirementExpenseVnd: 50_000_000,
      safeWithdrawalRatePct: 4.0,
    });
    expect(sim.fireYearP50).toBe(0);
    expect(sim.fireYearP10).toBe(0);
    expect(sim.fireYearP90).toBe(0);
  });

  it('returns null FIRE year when target is mathematically unreachable within horizon', () => {
    const sim = runMonteCarloSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      initialCapitalVnd: 50_000_000,
      monthlyContributionVnd: 5_000_000,
      horizonYears: 5,
      monthlyRetirementExpenseVnd: 200_000_000,
      safeWithdrawalRatePct: 3.5,
      riskProfile: 'conservative',
    });
    expect(sim.fireYearP50).toBeNull();
    expect(sim.successProbabilityPct).toBe(0);
  });

  it('computes interpolated fractional FIRE crossing year accurately', () => {
    const sim = runMonteCarloSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      initialCapitalVnd: 2_000_000_000,
      monthlyContributionVnd: 60_000_000,
      horizonYears: 25,
      monthlyRetirementExpenseVnd: 55_000_000,
      safeWithdrawalRatePct: 4.0,
      riskProfile: 'balanced',
    });
    expect(sim.fireYearP50).not.toBeNull();
    expect(sim.fireYearP50 as number).toBeGreaterThan(0);
    expect(sim.fireYearP50 as number).toBeLessThanOrEqual(25);
    if (sim.fireYearP90 !== null && sim.fireYearP50 !== null) {
      expect(sim.fireYearP90).toBeLessThanOrEqual(sim.fireYearP50);
    }
    expect(findExactFireYear([], (p) => p.p50Real)).toBeNull();
  });

  it('increases median final wealth and success probability with higher monthly DCA', () => {
    const lowDca = runMonteCarloSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      monthlyContributionVnd: 20_000_000,
    });
    const highDca = runMonteCarloSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      monthlyContributionVnd: 80_000_000,
    });
    expect(highDca.finalPoint.p50Real).toBeGreaterThan(lowDca.finalPoint.p50Real);
    expect(highDca.successProbabilityPct).toBeGreaterThanOrEqual(lowDca.successProbabilityPct);
  });

  it('applies custom portfolio expected return and volatility when riskProfile is portfolio', () => {
    const sim = runMonteCarloSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      riskProfile: 'portfolio',
      customExpectedReturnPct: 12.15,
      customVolatilityPct: 14.3,
    });
    expect(sim.appliedReturnPct).toBe(12.15);
    expect(sim.appliedVolatilityPct).toBe(14.3);
    expect(RISK_PROFILES['high-alpha'].expectedReturnPct).toBeGreaterThan(
      RISK_PROFILES.conservative.expectedReturnPct,
    );
  });

  it('executes 200 seeded paths rapidly and computes quantiles cleanly', () => {
    const rng = createSeededRng(42);
    const sample = rng();
    expect(sample).toBeGreaterThanOrEqual(0);
    expect(sample).toBeLessThan(1);
    expect(quantileSorted([10, 20, 30, 40, 50], 0.5)).toBe(30);
    expect(quantileSorted([10, 20], 0.25)).toBe(12.5);

    const sim = runMonteCarloSimulation(DEFAULT_SIMULATION_INPUT);
    expect(sim.computeMs).toBeLessThan(50);
  });
});

describe('Zenith Wealth — Multi-Asset Portfolio Optimizer & Rebalancer', () => {
  it('normalizes arbitrary weights to strictly 100%', () => {
    const raw: WeightMap = {
      'equity-etf': 33,
      'tech-ai': 33,
      'vn-bonds': 33,
      'gold-commodities': 33,
      'cash-reserve': 33,
    };
    const norm = normalizeWeights(raw);
    const total = ASSET_IDS.reduce((acc, id) => acc + norm[id], 0);
    expect(total).toBe(100);
    ASSET_IDS.forEach((id) => expect(norm[id]).toBeGreaterThanOrEqual(0));
  });

  it('keeps dragged slider asset pinned while normalizing remaining assets to 100%', () => {
    const base = createDefaultWeights();
    const updated = normalizeWeights(base, 'tech-ai', 55);
    expect(updated['tech-ai']).toBe(55);
    const sum = ASSET_IDS.reduce((acc, id) => acc + updated[id], 0);
    expect(sum).toBe(100);

    const allIn = normalizeWeights(base, 'vn-bonds', 100);
    expect(allIn['vn-bonds']).toBe(100);
    expect(allIn['equity-etf']).toBe(0);
    expect(allIn['tech-ai']).toBe(0);
  });

  it('computes exact expected return, volatility, and Sharpe ratio for single-asset portfolio', () => {
    const pureEquity: WeightMap = {
      'equity-etf': 100,
      'tech-ai': 0,
      'vn-bonds': 0,
      'gold-commodities': 0,
      'cash-reserve': 0,
    };
    const spec = ASSET_CLASSES.find((a) => a.id === 'equity-etf')!;
    const metrics = analyzePortfolio(pureEquity);
    const expectedSharpe = (spec.expectedReturnPct - RISK_FREE_RATE_PCT) / spec.volatilityPct;

    expect(metrics.expectedReturnPct).toBeCloseTo(spec.expectedReturnPct, 2);
    expect(metrics.volatilityPct).toBeCloseTo(spec.volatilityPct, 2);
    expect(metrics.sharpeRatio).toBeCloseTo(expectedSharpe, 2);
    expect(metrics.diversificationRatio).toBeCloseTo(1.0, 2);
  });

  it('demonstrates genuine diversification benefit (diversificationRatio > 1) for multi-asset mix', () => {
    const balanced = analyzePortfolio(createDefaultWeights());
    expect(balanced.diversificationRatio).toBeGreaterThan(1.1);
    expect(balanced.expectedReturnPct).toBeGreaterThan(RISK_FREE_RATE_PCT);
    expect(balanced.sharpeRatio).toBeGreaterThan(0.5);
  });

  it('generates legacy Pareto Efficient Frontier with valid Max Sharpe & Min Vol points', () => {
    const frontier = generateEfficientFrontier();
    expect(frontier.cloud.length).toBeGreaterThan(100);
    expect(frontier.frontierCurve.length).toBeGreaterThanOrEqual(6);
    expect(frontier.assetPoints.length).toBe(5);
    expect(frontier.maxSharpe.sharpeRatio).toBeGreaterThan(0.5);
  });

  it('guarantees sum(deltas) === 0 and totalBuy === totalSell on Auto-Rebalance Trade Tickets', () => {
    const oddHoldings: HoldingsMap = {
      'equity-etf': 1_234_567_891,
      'tech-ai': 876_543_217,
      'vn-bonds': 412_345_679,
      'gold-commodities': 298_765_433,
      'cash-reserve': 177_777_783,
    };
    const weights: WeightMap = {
      'equity-etf': 31,
      'tech-ai': 23,
      'vn-bonds': 27,
      'gold-commodities': 13,
      'cash-reserve': 6,
    };
    const summary = generateRebalanceTickets(oddHoldings, weights);
    const sumDeltas = summary.tickets.reduce((acc, t) => acc + t.deltaVnd, 0);

    expect(sumDeltas).toBe(0);
    expect(summary.netDeltaVnd).toBe(0);
    expect(summary.totalBuyVnd).toBe(summary.totalSellVnd);
    expect(summary.tickets.some((t) => t.action === 'BUY')).toBe(true);
    expect(summary.tickets.some((t) => t.action === 'SELL')).toBe(true);
  });

  it('eliminates drift completely after applying rebalance tickets to holdings', () => {
    const initialSummary = generateRebalanceTickets(createDefaultHoldings(), createDefaultWeights());
    expect(initialSummary.maxAbsDriftPct).toBeGreaterThan(2);

    const rebalancedHoldings = applyRebalanceToHoldings(initialSummary);
    const postSummary = generateRebalanceTickets(rebalancedHoldings, createDefaultWeights());

    expect(postSummary.netDeltaVnd).toBe(0);
    expect(postSummary.totalBuyVnd).toBe(0);
    expect(postSummary.totalSellVnd).toBe(0);
    expect(postSummary.tickets.every((t) => t.action === 'HOLD')).toBe(true);
  });
});

describe('Zenith Wealth v2.0 — Interactive Markowitz Efficient Frontier Engine (40 Portfolios)', () => {
  it('projects arbitrary vectors onto the probability simplex accurately', () => {
    const proj = projectOntoSimplex([-0.5, 1.4, 0.2, -0.1, 0.8]);
    const sum = proj.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1.0, 6);
    proj.forEach((w) => expect(w).toBeGreaterThanOrEqual(0));
  });

  it('computes strictly 40 monotonically ordered Markowitz frontier portfolios', () => {
    const frontier = buildMarkowitzFrontier();
    expect(frontier.frontierPortfolios.length).toBe(FRONTIER_PORTFOLIO_COUNT);
    expect(frontier.frontierPortfolios.length).toBe(40);
    expect(frontier.frontierCurve.length).toBe(40);

    for (let i = 1; i < frontier.frontierPortfolios.length; i += 1) {
      const prev = frontier.frontierPortfolios[i - 1];
      const curr = frontier.frontierPortfolios[i];
      expect(curr.volatilityPct).toBeGreaterThanOrEqual(prev.volatilityPct);
      expect(curr.expectedReturnPct).toBeGreaterThanOrEqual(prev.expectedReturnPct);
    }
  });

  it('guarantees every single frontier portfolio sums strictly to 100% non-negative integer weights', () => {
    const frontier = buildMarkowitzFrontier();
    for (const pt of frontier.frontierPortfolios) {
      const sum = ASSET_IDS.reduce((acc, id) => acc + pt.weights[id], 0);
      expect(sum).toBe(100);
      ASSET_IDS.forEach((id) => {
        expect(Number.isInteger(pt.weights[id])).toBe(true);
        expect(pt.weights[id]).toBeGreaterThanOrEqual(0);
      });
    }
  });

  it('identifies a true Maximum Sharpe Tangency Portfolio beating all presets & pure assets', () => {
    const frontier = buildMarkowitzFrontier();
    const maxSharpe = frontier.maxSharpe;
    expect(maxSharpe.sharpeRatio).toBeGreaterThan(0.65);

    for (const preset of PORTFOLIO_PRESETS) {
      const pm = analyzePortfolio(preset.weights);
      expect(maxSharpe.sharpeRatio).toBeGreaterThanOrEqual(pm.sharpeRatio);
    }

    for (const asset of ASSET_CLASSES) {
      const pure: WeightMap = {
        'equity-etf': 0,
        'tech-ai': 0,
        'vn-bonds': 0,
        'gold-commodities': 0,
        'cash-reserve': 0,
        [asset.id]: 100,
      };
      const am = analyzePortfolio(pure);
      expect(maxSharpe.sharpeRatio).toBeGreaterThanOrEqual(am.sharpeRatio);
    }
  });

  it('identifies a Global Minimum Variance portfolio with lower or equal volatility than all single assets', () => {
    const frontier = buildMarkowitzFrontier();
    const minAssetVol = Math.min(...ASSET_CLASSES.map((a) => a.volatilityPct));
    expect(frontier.minVariance.volatilityPct).toBeLessThanOrEqual(minAssetVol);
    expect(frontier.minVariance.volatilityPct).toBe(frontier.minVolatility.volatilityPct);
  });

  it('quantifies efficiency gap accurately and detects exact Max Sharpe optimality after adoption', () => {
    const frontier = buildMarkowitzFrontier();
    const suboptimal: WeightMap = {
      'equity-etf': 0,
      'tech-ai': 100,
      'vn-bonds': 0,
      'gold-commodities': 0,
      'cash-reserve': 0,
    };
    const gapBefore = evaluateFrontierEfficiencyGap(suboptimal, frontier);
    expect(gapBefore.sharpeGain).toBeGreaterThan(0.15);
    expect(gapBefore.isOptimalSharpe).toBe(false);
    expect(gapBefore.efficiencyScorePct).toBeLessThan(90);

    const gapAfter = evaluateFrontierEfficiencyGap(frontier.maxSharpe.weights, frontier);
    expect(gapAfter.sharpeGain).toBe(0);
    expect(gapAfter.isOptimalSharpe).toBe(true);
    expect(gapAfter.efficiencyScorePct).toBe(100);
  });

  it('produces identical deterministic frontier datasets across repeated builds', () => {
    const a = buildMarkowitzFrontier();
    const b = buildMarkowitzFrontier();
    expect(a.maxSharpe.weights).toEqual(b.maxSharpe.weights);
    expect(a.minVariance.weights).toEqual(b.minVariance.weights);
    expect(a.frontierPortfolios[20]).toEqual(b.frontierPortfolios[20]);
  });
});

describe('Zenith Wealth v2.0 — Historical Crisis Stress-Test Replay Engine (4 Regimes)', () => {
  it('models all 4 required historical regimes including 2008 GFC, 2020 COVID, 2022 VN-Index (-33%), and +400bps Rate Spike', () => {
    expect(CRISIS_REGIMES.length).toBe(4);
    const ids = CRISIS_REGIMES.map((r) => r.id);
    expect(ids).toEqual(['gfc-2008', 'covid-2020', 'vn-bear-2022', 'rate-spike-400bps']);
  });

  it('reproduces exact -33.0% drawdown for 100% VN30/Equity allocation in 2022 VN-Index Bear', () => {
    const regime2022 = CRISIS_REGIMES.find((r) => r.id === 'vn-bear-2022')!;
    const pureEquity: WeightMap = {
      'equity-etf': 100,
      'tech-ai': 0,
      'vn-bonds': 0,
      'gold-commodities': 0,
      'cash-reserve': 0,
    };
    const res = simulateCrisisRegime(regime2022, pureEquity, 3_000_000_000, 60_000_000);
    expect(res.maxDrawdownPct).toBe(-33);
    expect(res.estimatedLossVnd).toBe(-990_000_000);
    expect(res.recoveryMonths).toBeGreaterThan(20);
  });

  it('awards FORTRESS resilience and zero drawdown to a cash+gold defensive vault across crises', () => {
    const fortressMix: WeightMap = {
      'equity-etf': 0,
      'tech-ai': 0,
      'vn-bonds': 0,
      'gold-commodities': 40,
      'cash-reserve': 60,
    };
    const suite = runHistoricalStressTestSuite(fortressMix, 5_000_000_000, 60_000_000);
    expect(suite.overallGrade).toBe('FORTRESS');
    expect(suite.averageResilienceScore).toBeGreaterThanOrEqual(85);
    suite.regimes.forEach((r) => {
      expect(r.maxDrawdownPct).toBe(0);
      expect(r.recoveryMonths).toBe(0);
    });
  });

  it('generates 37 monthly replay points (M0..M36) starting at exact index 100', () => {
    const gfc = CRISIS_REGIMES.find((r) => r.id === 'gfc-2008')!;
    const res = simulateCrisisRegime(gfc, createDefaultWeights(), 3_000_000_000, 65_000_000);
    expect(res.monthlyPath.length).toBe(REPLAY_HORIZON_MONTHS + 1);
    expect(res.monthlyPath[0].portfolioIndex).toBe(100);
    expect(res.monthlyPath[0].benchmarkIndex).toBe(100);
    expect(res.monthlyPath[gfc.troughMonth].portfolioIndex).toBeLessThan(100);
  });

  it('reconciles per-asset crisis shock attributions accurately to portfolio impact', () => {
    const rateShock = CRISIS_REGIMES.find((r) => r.id === 'rate-spike-400bps')!;
    const res = simulateCrisisRegime(rateShock, createDefaultWeights(), 4_000_000_000, 65_000_000);
    const sumContrib = res.assetAttribution.reduce((acc, a) => acc + a.contributionPct, 0);
    expect(sumContrib).toBeCloseTo(res.portfolioImpactPct, 1);
    expect(res.assetAttribution.length).toBe(5);
  });

  it('demonstrates higher drawdown & lower resilience for aggressive tech vs defensive hedge', () => {
    const aggressive: WeightMap = {
      'equity-etf': 30,
      'tech-ai': 60,
      'vn-bonds': 5,
      'gold-commodities': 3,
      'cash-reserve': 2,
    };
    const hedged = buildDefensiveHedgeWeights(aggressive);
    const sumHedged = ASSET_IDS.reduce((acc, id) => acc + hedged[id], 0);
    expect(sumHedged).toBe(100);

    const suiteAgg = runHistoricalStressTestSuite(aggressive, 3_000_000_000, 65_000_000);
    const suiteHedged = runHistoricalStressTestSuite(hedged, 3_000_000_000, 65_000_000);

    expect(suiteHedged.averageResilienceScore).toBeGreaterThan(suiteAgg.averageResilienceScore);
    expect(suiteHedged.regimes[0].maxDrawdownPct).toBeGreaterThan(suiteAgg.regimes[0].maxDrawdownPct);
  });

  it('classifies resilience grades cleanly across threshold boundaries', () => {
    expect(classifyResilienceGrade(88)).toBe('FORTRESS');
    expect(classifyResilienceGrade(70)).toBe('RESILIENT');
    expect(classifyResilienceGrade(50)).toBe('MODERATE');
    expect(classifyResilienceGrade(28)).toBe('FRAGILE');
  });
});

describe('Zenith Wealth v2.0 — Vietnam Tax & Fee Drag Optimizer + Multi-Milestone Life Goals', () => {
  it('models Vietnam 0.1% transfer tax, 5% dividend PIT, and TER drag over 10-30 years accurately', () => {
    expect(VIETNAM_TRANSFER_TAX_PCT).toBe(0.1);
    expect(VIETNAM_DIVIDEND_WITHHOLDING_PCT).toBe(5.0);

    const weights = createDefaultWeights();
    const metrics = analyzePortfolio(weights);
    const result = calculateVietnamTaxFeeDrag({
      initialCapitalVnd: 1_500_000_000,
      monthlyContributionVnd: 45_000_000,
      metrics,
      weights,
      config: DEFAULT_VIETNAM_TAX_CONFIG,
    });

    expect(result.series.length).toBe(DEFAULT_VIETNAM_TAX_CONFIG.horizonYears + 1);
    expect(result.finalNetWealthVnd).toBeLessThan(result.finalOptimizedWealthVnd);
    expect(result.finalOptimizedWealthVnd).toBeLessThan(result.finalGrossWealthVnd);
    expect(result.cumulativeTransferTaxVnd).toBeGreaterThan(0);
    expect(result.cumulativeDividendTaxVnd).toBeGreaterThan(0);
    expect(result.cumulativeTerFeeVnd).toBeGreaterThan(0);
    expect(result.zenithTaxAlphaSavedVnd).toBeGreaterThan(500_000_000);
    expect(result.currentAnnualDragBps).toBeGreaterThan(result.optimizedAnnualDragBps);
  });

  it('clamps tax horizon cleanly to 10-30 years and scales drag monotonically with TER & horizon', () => {
    const weights = createDefaultWeights();
    const metrics = analyzePortfolio(weights);

    const tenYr = calculateVietnamTaxFeeDrag({
      initialCapitalVnd: 1_000_000_000,
      monthlyContributionVnd: 30_000_000,
      metrics,
      weights,
      config: { ...DEFAULT_VIETNAM_TAX_CONFIG, horizonYears: 5 }, // clamped to 10
    });
    const thirtyYr = calculateVietnamTaxFeeDrag({
      initialCapitalVnd: 1_000_000_000,
      monthlyContributionVnd: 30_000_000,
      metrics,
      weights,
      config: { ...DEFAULT_VIETNAM_TAX_CONFIG, horizonYears: 35 }, // clamped to 30
    });

    expect(tenYr.config.horizonYears).toBe(10);
    expect(thirtyYr.config.horizonYears).toBe(30);
    expect(thirtyYr.totalWealthDragVnd).toBeGreaterThan(tenYr.totalWealthDragVnd * 5);
  });

  it('produces zero direct tax/fee drag when all statutory taxes and TER are set to 0', () => {
    const weights = createDefaultWeights();
    const metrics = analyzePortfolio(weights);
    const zeroDrag = calculateVietnamTaxFeeDrag({
      initialCapitalVnd: 1_000_000_000,
      monthlyContributionVnd: 20_000_000,
      metrics,
      weights,
      config: {
        horizonYears: 15,
        annualTurnoverPct: 0,
        securitiesTransferTaxPct: 0,
        dividendWithholdingTaxPct: 0,
        fundTerPct: 0,
        optimizedTerPct: 0,
      },
    });
    expect(zeroDrag.directFeeAndTaxPaidVnd).toBe(0);
    expect(zeroDrag.totalWealthDragVnd).toBe(0);
    expect(zeroDrag.finalNetWealthVnd).toBe(zeroDrag.finalGrossWealthVnd);
  });

  it('computes accurate sinking-fund monthly DCA for multi-year life goals', () => {
    const dca10 = computeRequiredMonthlySinkingDca(4_200_000_000, 10, 6.5);
    const dca20 = computeRequiredMonthlySinkingDca(4_200_000_000, 20, 6.5);
    expect(dca10).toBeGreaterThan(dca20);
    expect(dca10).toBeGreaterThan(15_000_000);
    expect(dca10).toBeLessThan(35_000_000);
  });

  it('evaluates Real Estate, Overseas Tuition, and Retirement milestones via chronological waterfall', () => {
    const sim = runMonteCarloSimulation(DEFAULT_SIMULATION_INPUT);
    const goals = createDefaultLifeGoals(sim.fireTargetRealVnd);
    const result = evaluateMultiGoalPlan(goals, sim, sim.appliedReturnPct);

    expect(result.evaluations.length).toBe(3);
    expect(result.evaluations.map((e) => e.goal.category)).toEqual([
      'real-estate',
      'tuition',
      'retirement',
    ]);
    result.evaluations.forEach((ev) => {
      expect(ev.futureCostNominalVnd).toBeGreaterThan(ev.goal.targetAmountRealVnd);
      expect(ev.requiredMonthlyDcaVnd).toBeGreaterThan(0);
    });
    expect(result.waterfallYears.length).toBe(sim.series.length);
  });

  it('increases post-goal residual wealth when a non-retirement milestone is disabled', () => {
    const sim = runMonteCarloSimulation(DEFAULT_SIMULATION_INPUT);
    const goalsAll = createDefaultLifeGoals(sim.fireTargetRealVnd);
    const goalsWithoutRealEstate = goalsAll.map((g) =>
      g.category === 'real-estate' ? { ...g, enabled: false } : g,
    );

    const resAll = evaluateMultiGoalPlan(goalsAll, sim, sim.appliedReturnPct);
    const resLess = evaluateMultiGoalPlan(goalsWithoutRealEstate, sim, sim.appliedReturnPct);

    expect(resLess.totalEnabledCount).toBe(2);
    expect(resLess.residualWealthRealVnd).toBeGreaterThan(resAll.residualWealthRealVnd);
  });

  it('ships seeded VIP PRO Client Wealth Profiles and 18,900,000 VND Private Banking Mandate', () => {
    const plans = getSeededPlans();
    expect(plans.length).toBeGreaterThanOrEqual(3);
    expect(plans[0].taxConfig?.securitiesTransferTaxPct).toBe(0.1);
    expect(plans[0].lifeGoals?.length).toBe(3);

    const vipProTier = ADVISORY_TIERS.find((t) => t.feeVnd === 18_900_000);
    expect(vipProTier).toBeDefined();
    expect(vipProTier?.highlighted).toBe(true);
  });
});

describe('Zenith Wealth — Live MBBank VietQR, UTF-8 BOM CSV & Dual-Currency Formatting', () => {
  it('builds a spec-compliant MBBank (970422 / 0325456574 / TRUONG VAN TINH) EMVCo VietQR payload with valid CRC-16', () => {
    expect(MBBANK_CONFIG.bankBin).toBe('970422');
    expect(MBBANK_CONFIG.accountNumber).toBe('0325456574');
    expect(MBBANK_CONFIG.accountName).toBe('TRUONG VAN TINH');

    const payload = buildVietQrPayload(18_900_000, 'ZNW2026 VIP PRO PRIVATE BANKING');
    expect(payload).toContain('970422');
    expect(payload).toContain('0325456574');
    expect(payload).toContain('A000000727');
    expect(payload).toContain('5303704');
    expect(payload).toContain('540818900000');

    const bodyWithoutCrc = payload.slice(0, -4);
    const embeddedCrc = payload.slice(-4);
    expect(embeddedCrc).toBe(computeCrc16Ccitt(bodyWithoutCrc));
  });

  it('sanitizes Vietnamese diacritics and symbols safely for VietQR memos', () => {
    expect(sanitizeVietQrMemo('Trương Văn Tình — Gói Private #1!')).toBe(
      'TRUONG VAN TINH GOI PRIVATE 1',
    );
  });

  it('exports Wealth Projection CSV with UTF-8 BOM and exact horizon rows', () => {
    const sim = runMonteCarloSimulation({
      ...DEFAULT_SIMULATION_INPUT,
      horizonYears: 10,
    });
    const csvVi = buildWealthProjectionCsvBom(sim, 'VND', 'vi');
    expect(csvVi.charCodeAt(0)).toBe(0xfeff);
    const lines = csvVi.trim().split('\r\n');
    expect(lines.length).toBe(12);
    expect(lines[0]).toContain('P50_ThucTe_VND');

    const csvEnUsd = buildWealthProjectionCsvBom(sim, 'USD', 'en');
    expect(csvEnUsd.charCodeAt(0)).toBe(0xfeff);
    expect(csvEnUsd).toContain('P50_Real_USD');
  });

  it('exports Auto-Rebalance Trade Ticket CSV with UTF-8 BOM and all 5 assets', () => {
    const summary = generateRebalanceTickets(createDefaultHoldings(), createDefaultWeights());
    const csv = buildRebalanceCsvBom(summary, 'VND', 'vi');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.trim().split('\r\n');
    expect(lines.length).toBe(6);
    expect(lines[0]).toContain('GiaTriLenh_VND');
  });

  it('formats VND and USD accurately in both full and compact tabular formats', () => {
    expect(vndToCurrency(VND_PER_USD * 100, 'USD')).toBeCloseTo(100, 4);
    expect(formatCurrency(25_400_000, 'USD', 'en')).toBe('$1,000');
    expect(formatCompactCurrency(2_500_000_000, 'VND', 'vi')).toBe('2,50 tỷ ₫');
    expect(formatCompactCurrency(2_500_000_000, 'VND', 'en')).toBe('2.50B ₫');
    expect(formatCompactCurrency(25_400_000_000, 'USD', 'en')).toBe('$1.00M');
  });
});
