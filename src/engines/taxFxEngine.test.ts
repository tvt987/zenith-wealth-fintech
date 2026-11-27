import { describe, expect, it } from 'vitest';
import {
  CURRENCY_SLEEVE_IDS,
  DEFAULT_FX_HEDGE_CONFIG,
  DEFAULT_GLIDEPATH_INPUT,
  GLIDEPATH_PRESETS,
  classifySurvivalGrade,
  computeGlidepathEquityPct,
  createDefaultTaxLots,
  evaluateTaxLossHarvesting,
  normalizeSleeveWeights,
  runGlidepathDrawdownSimulation,
  simulateMultiCurrencyFxHedge,
} from './taxFxEngine';
import { VND_PER_USD } from './format';

describe('Zenith Wealth v3.0 — Multi-Currency FX Hedging Lab (VND / USD / EUR / SJC Gold)', () => {
  it('normalizes arbitrary currency sleeve weights strictly to 100% integers', () => {
    const normalized = normalizeSleeveWeights({
      VND: 25,
      USD: 25,
      EUR: 25,
      XAU_SJC: 50,
    });
    const sum = CURRENCY_SLEEVE_IDS.reduce((acc, id) => acc + normalized[id], 0);
    expect(sum).toBe(100);
    CURRENCY_SLEEVE_IDS.forEach((id) => {
      expect(Number.isInteger(normalized[id])).toBe(true);
      expect(normalized[id]).toBeGreaterThanOrEqual(0);
    });
  });

  it('models all 4 HNW currency sleeves (VND, USD, EUR, XAU_SJC) with zero VND FX shock', () => {
    const res = simulateMultiCurrencyFxHedge(DEFAULT_FX_HEDGE_CONFIG);
    expect(res.sleeves.map((s) => s.id)).toEqual(['VND', 'USD', 'EUR', 'XAU_SJC']);

    const vndSleeve = res.sleeves.find((s) => s.id === 'VND')!;
    expect(vndSleeve.fxShockPct).toBe(0);
    expect(vndSleeve.unhedgedPnlVnd).toBe(0);
    expect(vndSleeve.carryCostVnd).toBe(0);
    expect(vndSleeve.hedgeable).toBe(false);
  });

  it('monotonically reduces portfolio FX volatility and 95% FX VaR as forward hedge ratio increases 0% -> 100%', () => {
    const h0 = simulateMultiCurrencyFxHedge({
      ...DEFAULT_FX_HEDGE_CONFIG,
      forwardHedgeRatioPct: 0,
    });
    const h50 = simulateMultiCurrencyFxHedge({
      ...DEFAULT_FX_HEDGE_CONFIG,
      forwardHedgeRatioPct: 50,
    });
    const h100 = simulateMultiCurrencyFxHedge({
      ...DEFAULT_FX_HEDGE_CONFIG,
      forwardHedgeRatioPct: 100,
    });

    expect(h0.hedgedFxVolPct).toBeCloseTo(h0.unhedgedFxVolPct, 4);
    expect(h50.hedgedFxVolPct).toBeLessThan(h0.hedgedFxVolPct);
    expect(h100.hedgedFxVolPct).toBeLessThan(h50.hedgedFxVolPct);
    expect(h100.volReductionPct).toBeGreaterThan(h50.volReductionPct);
    expect(h100.fxVar95HedgedVnd).toBeLessThan(h0.fxVar95UnhedgedVnd);
  });

  it('matches unhedged P&L exactly with zero carry cost when forward hedge ratio is 0%', () => {
    const res = simulateMultiCurrencyFxHedge({
      ...DEFAULT_FX_HEDGE_CONFIG,
      forwardHedgeRatioPct: 0,
    });
    expect(res.hedgedNotionalVnd).toBe(0);
    expect(res.forwardCarryCostVnd).toBe(0);
    expect(res.netHedgedPnlVnd).toBe(res.unhedgedPnlVnd);
    expect(res.hedgeProtectionDeltaVnd).toBe(0);
  });

  it('fully neutralizes USD & EUR FX shock P&L at 100% hedge while preserving SJC/XAU Gold exposure', () => {
    const res = simulateMultiCurrencyFxHedge({
      ...DEFAULT_FX_HEDGE_CONFIG,
      usdVndShockPct: -12,
      eurVndShockPct: -10,
      goldShockPct: 15,
      forwardHedgeRatioPct: 100,
      annualCarryCostBps: 100,
    });

    const usd = res.sleeves.find((s) => s.id === 'USD')!;
    const eur = res.sleeves.find((s) => s.id === 'EUR')!;
    const gold = res.sleeves.find((s) => s.id === 'XAU_SJC')!;

    expect(usd.hedgedPnlVnd).toBe(0);
    expect(eur.hedgedPnlVnd).toBe(0);
    expect(gold.hedgedPnlVnd).toBe(gold.unhedgedPnlVnd);
    expect(gold.hedgedPnlVnd).toBeGreaterThan(0);
    expect(res.netHedgedPnlVnd).toBeGreaterThan(res.unhedgedPnlVnd);
    expect(res.hedgeProtectionDeltaVnd).toBeGreaterThan(0);
  });

  it('clamps FX shock sliders strictly inside [-15%, +20%] bounds and scales carry linearly with carry bps', () => {
    const extreme = simulateMultiCurrencyFxHedge({
      ...DEFAULT_FX_HEDGE_CONFIG,
      usdVndShockPct: 45,
      goldShockPct: -35,
      forwardHedgeRatioPct: 80,
      annualCarryCostBps: 120,
    });
    expect(extreme.config.usdVndShockPct).toBe(20);
    expect(extreme.config.goldShockPct).toBe(-15);

    const doubleCarry = simulateMultiCurrencyFxHedge({
      ...DEFAULT_FX_HEDGE_CONFIG,
      forwardHedgeRatioPct: 80,
      annualCarryCostBps: 240,
    });
    expect(doubleCarry.forwardCarryCostVnd).toBeCloseTo(extreme.forwardCarryCostVnd * 2, -2);
  });
});

describe('Zenith Wealth v3.0 — Automated Tax-Loss Harvesting (Wash-Sale-Safe Engine)', () => {
  it('identifies wash-sale-safe swap pairs and strictly blocks lots purchased within 30 days', () => {
    const res = evaluateTaxLossHarvesting({
      portfolioAumVnd: 12_000_000_000,
      taxRatePct: 20,
      enabled: true,
    });

    expect(res.lots.length).toBe(6);
    expect(res.harvestedLotsCount).toBe(3);
    expect(res.washSaleBlockedCount).toBe(1);

    const blockedLot = res.lots.find((l) => l.lot.recentPurchaseWithin30d)!;
    expect(blockedLot.washSaleBlocked).toBe(true);
    expect(blockedLot.eligibleForHarvest).toBe(false);
    expect(blockedLot.reasonCode).toBe('WASH_SALE_LOCK');
    expect(blockedLot.netTaxSavingsVnd).toBe(0);
  });

  it('leaves unrealized gain positions untouched and never triggers false harvesting', () => {
    const res = evaluateTaxLossHarvesting({
      portfolioAumVnd: 12_000_000_000,
      taxRatePct: 20,
      enabled: true,
    });
    const gainLots = res.lots.filter((l) => l.unrealizedPnlVnd >= 0);
    expect(gainLots.length).toBe(2);
    gainLots.forEach((g) => {
      expect(g.reasonCode).toBe('UNREALIZED_GAIN');
      expect(g.eligibleForHarvest).toBe(false);
      expect(g.netTaxSavingsVnd).toBe(0);
    });
  });

  it('computes net after-tax alpha in bps, VND, USD, and 10-year compounded reinvestment value', () => {
    const res = evaluateTaxLossHarvesting({
      portfolioAumVnd: 12_000_000_000,
      taxRatePct: 20,
      enabled: true,
    });

    expect(res.totalHarvestableLossVnd).toBeGreaterThan(500_000_000);
    expect(res.grossTaxSavingsVnd).toBeGreaterThan(res.totalExecutionCostVnd);
    expect(res.netTaxAlphaVnd).toBe(res.grossTaxSavingsVnd - res.totalExecutionCostVnd);
    expect(res.netTaxAlphaUsd).toBe(Math.round(res.netTaxAlphaVnd / VND_PER_USD));
    expect(res.netTaxAlphaBps).toBeGreaterThan(100);
    expect(res.compounded10YrTaxAlphaVnd).toBeGreaterThan(res.netTaxAlphaVnd * 2);
  });

  it('returns zero active tax alpha when automated harvesting is toggled off', () => {
    const res = evaluateTaxLossHarvesting({
      portfolioAumVnd: 12_000_000_000,
      taxRatePct: 20,
      enabled: false,
    });
    expect(res.enabled).toBe(false);
    expect(res.harvestedLotsCount).toBe(0);
    expect(res.netTaxAlphaVnd).toBe(0);
    expect(res.netTaxAlphaBps).toBe(0);
    expect(res.compounded10YrTaxAlphaVnd).toBe(0);
  });

  it('scales harvested savings monotonically with marginal tax bracket and skips de minimis losses', () => {
    const lowTax = evaluateTaxLossHarvesting({
      portfolioAumVnd: 12_000_000_000,
      taxRatePct: 12,
      enabled: true,
    });
    const highTax = evaluateTaxLossHarvesting({
      portfolioAumVnd: 12_000_000_000,
      taxRatePct: 28,
      enabled: true,
    });
    expect(highTax.netTaxAlphaVnd).toBeGreaterThan(lowTax.netTaxAlphaVnd);
    expect(highTax.netTaxAlphaBps).toBeGreaterThan(lowTax.netTaxAlphaBps);

    const tinyLot = {
      ...createDefaultTaxLots(12_000_000_000)[0],
      costBasisVnd: 100_000_000,
      marketValueVnd: 98_500_000, // -1.5M VND < 5M de minimis
    };
    const deMinimisRes = evaluateTaxLossHarvesting({
      portfolioAumVnd: 12_000_000_000,
      taxRatePct: 20,
      enabled: true,
      lots: [tinyLot],
    });
    expect(deMinimisRes.lots[0].reasonCode).toBe('DE_MINIMIS');
    expect(deMinimisRes.harvestedLotsCount).toBe(0);
  });

  it('ensures every eligible replacement ETF has correlation >= 0.95 with distinct ticker', () => {
    const lots = createDefaultTaxLots(15_000_000_000);
    const eligible = lots.filter((l) => l.marketValueVnd < l.costBasisVnd && !l.recentPurchaseWithin30d);
    expect(eligible.length).toBeGreaterThanOrEqual(3);
    eligible.forEach((lot) => {
      expect(lot.replacementTicker).not.toBe(lot.ticker);
      expect(lot.pairCorrelation).toBeGreaterThanOrEqual(0.95);
    });
  });
});

describe('Zenith Wealth v3.0 — 30-Year Glidepath Retirement Drawdown Simulator', () => {
  it('produces bit-for-bit deterministic 30-year drawdown paths for identical seeds', () => {
    const runA = runGlidepathDrawdownSimulation(DEFAULT_GLIDEPATH_INPUT);
    const runB = runGlidepathDrawdownSimulation(DEFAULT_GLIDEPATH_INPUT);

    expect(runA.series.length).toBe(31);
    expect(runA.survivalRatePct).toBe(runB.survivalRatePct);
    expect(runA.sequenceShockSurvivalPct).toBe(runB.sequenceShockSurvivalPct);
    expect(runA.medianTerminalWealthRealVnd).toBe(runB.medianTerminalWealthRealVnd);
  });

  it('strictly maintains P10 <= P50 <= P90 real corpus and Equity + Bond === 100% at every year', () => {
    const res = runGlidepathDrawdownSimulation(DEFAULT_GLIDEPATH_INPUT);
    expect(res.series[0].p50CorpusRealVnd).toBe(DEFAULT_GLIDEPATH_INPUT.startingCorpusVnd);

    for (const pt of res.series) {
      expect(pt.p10CorpusRealVnd).toBeLessThanOrEqual(pt.p50CorpusRealVnd);
      expect(pt.p50CorpusRealVnd).toBeLessThanOrEqual(pt.p90CorpusRealVnd);
      expect(pt.p10CorpusRealVnd).toBeGreaterThanOrEqual(0);
      expect(pt.equityWeightPct + pt.bondWeightPct).toBe(100);
      expect(pt.survivalRatePct).toBeGreaterThanOrEqual(0);
      expect(pt.survivalRatePct).toBeLessThanOrEqual(100);
    }
  });

  it('monotonically reduces survival probability and terminal wealth as Safe Withdrawal Rate rises 3.0% -> 5.5%', () => {
    const swr30 = runGlidepathDrawdownSimulation({
      ...DEFAULT_GLIDEPATH_INPUT,
      safeWithdrawalRatePct: 3.0,
    });
    const swr40 = runGlidepathDrawdownSimulation({
      ...DEFAULT_GLIDEPATH_INPUT,
      safeWithdrawalRatePct: 4.0,
    });
    const swr55 = runGlidepathDrawdownSimulation({
      ...DEFAULT_GLIDEPATH_INPUT,
      safeWithdrawalRatePct: 5.5,
    });

    expect(swr30.survivalRatePct).toBeGreaterThanOrEqual(swr40.survivalRatePct);
    expect(swr40.survivalRatePct).toBeGreaterThanOrEqual(swr55.survivalRatePct);
    expect(swr30.medianTerminalWealthRealVnd).toBeGreaterThan(swr40.medianTerminalWealthRealVnd);
    expect(swr40.medianTerminalWealthRealVnd).toBeGreaterThan(swr55.medianTerminalWealthRealVnd);
    expect(swr30.survivalRatePct).toBeGreaterThanOrEqual(90);
  });

  it('models Rising Equity Tent, Descending Glidepath, and Static 60/40 weight trajectories accurately', () => {
    // Rising Equity Tent: 40% -> 70% by year 18 and holds 70% to year 30
    expect(computeGlidepathEquityPct(0, 30, 'rising-tent', 40, 70)).toBe(40);
    expect(computeGlidepathEquityPct(18, 30, 'rising-tent', 40, 70)).toBe(70);
    expect(computeGlidepathEquityPct(30, 30, 'rising-tent', 40, 70)).toBe(70);

    // Descending Glidepath: 65% -> 30% linearly
    expect(computeGlidepathEquityPct(0, 30, 'descending', 65, 30)).toBe(65);
    expect(computeGlidepathEquityPct(15, 30, 'descending', 65, 30)).toBe(48);
    expect(computeGlidepathEquityPct(30, 30, 'descending', 65, 30)).toBe(30);

    // Static 60/40
    expect(computeGlidepathEquityPct(0, 30, 'static-60-40', 60, 60)).toBe(60);
    expect(computeGlidepathEquityPct(30, 30, 'static-60-40', 60, 60)).toBe(60);
  });

  it('improves early Sequence-of-Returns stress survival with Rising Equity Tent vs high initial equity at 4.5% SWR', () => {
    const rising = runGlidepathDrawdownSimulation({
      ...DEFAULT_GLIDEPATH_INPUT,
      safeWithdrawalRatePct: 4.5,
      strategy: 'rising-tent',
      ...GLIDEPATH_PRESETS['rising-tent'],
    });
    const highInitialEquity = runGlidepathDrawdownSimulation({
      ...DEFAULT_GLIDEPATH_INPUT,
      safeWithdrawalRatePct: 4.5,
      strategy: 'descending',
      initialEquityPct: 80,
      terminalEquityPct: 35,
    });

    expect(rising.sequenceShockSurvivalPct).toBeGreaterThanOrEqual(
      highInitialEquity.sequenceShockSurvivalPct,
    );
    expect(rising.sequenceShockSurvivalPct).toBeLessThanOrEqual(rising.survivalRatePct);
  });

  it('clamps SWR to [3.0%, 5.5%] and classifies drawdown survival grades cleanly across boundaries', () => {
    const clampedLow = runGlidepathDrawdownSimulation({
      ...DEFAULT_GLIDEPATH_INPUT,
      safeWithdrawalRatePct: 1.5,
    });
    const clampedHigh = runGlidepathDrawdownSimulation({
      ...DEFAULT_GLIDEPATH_INPUT,
      safeWithdrawalRatePct: 9.0,
    });
    expect(clampedLow.input.safeWithdrawalRatePct).toBe(3.0);
    expect(clampedHigh.input.safeWithdrawalRatePct).toBe(5.5);

    expect(classifySurvivalGrade(95)).toBe('BULLETPROOF');
    expect(classifySurvivalGrade(84)).toBe('STRONG');
    expect(classifySurvivalGrade(70)).toBe('CAUTION');
    expect(classifySurvivalGrade(45)).toBe('AT_RISK');
  });

  it('scales initial real monthly withdrawal strictly proportionally to corpus and SWR', () => {
    const res = runGlidepathDrawdownSimulation({
      ...DEFAULT_GLIDEPATH_INPUT,
      startingCorpusVnd: 24_000_000_000,
      safeWithdrawalRatePct: 4.5,
    });
    // 24B * 4.5% / 12 = 90,000,000 VND/month
    expect(res.initialMonthlyWithdrawalRealVnd).toBe(90_000_000);
    expect(res.series[1].annualWithdrawalRealVnd).toBe(1_080_000_000);
  });

  it('preserves bps tax alpha invariance across UHNW AUM scales', () => {
    const aum12B = evaluateTaxLossHarvesting({
      portfolioAumVnd: 12_000_000_000,
      taxRatePct: 20,
      enabled: true,
    });
    const aum36B = evaluateTaxLossHarvesting({
      portfolioAumVnd: 36_000_000_000,
      taxRatePct: 20,
      enabled: true,
    });
    expect(aum36B.netTaxAlphaVnd).toBeCloseTo(aum12B.netTaxAlphaVnd * 3, -2);
    expect(aum36B.netTaxAlphaBps).toBeCloseTo(aum12B.netTaxAlphaBps, 1);
  });
});
