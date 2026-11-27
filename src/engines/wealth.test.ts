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
  TECHCOMBANK_CONFIG,
  buildVietQrPayload,
  computeCrc16Ccitt,
  sanitizeVietQrMemo,
} from './vietqr';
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
    // 50M/month = 600M/year; at 4% SWR -> 15B VND
    expect(computeFireTargetReal(50_000_000, 4.0)).toBeCloseTo(15_000_000_000, 2);
    // At 3.5% SWR -> higher required capital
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

  it('generates a sorted Pareto Efficient Frontier with valid Max Sharpe & Min Vol points', () => {
    const frontier = generateEfficientFrontier();
    expect(frontier.cloud.length).toBeGreaterThan(100);
    expect(frontier.frontierCurve.length).toBeGreaterThanOrEqual(6);
    expect(frontier.assetPoints.length).toBe(5);

    for (let i = 1; i < frontier.frontierCurve.length; i += 1) {
      expect(frontier.frontierCurve[i].volatilityPct).toBeGreaterThanOrEqual(
        frontier.frontierCurve[i - 1].volatilityPct,
      );
      expect(frontier.frontierCurve[i].expectedReturnPct).toBeGreaterThan(
        frontier.frontierCurve[i - 1].expectedReturnPct,
      );
    }

    for (const pt of frontier.cloud) {
      expect(frontier.maxSharpe.sharpeRatio).toBeGreaterThanOrEqual(pt.sharpeRatio);
      expect(frontier.minVolatility.volatilityPct).toBeLessThanOrEqual(pt.volatilityPct);
    }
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

describe('Zenith Wealth — VietQR, UTF-8 BOM CSV & Dual-Currency Formatting', () => {
  it('builds a spec-compliant Techcombank EMVCo VietQR payload with valid CRC-16', () => {
    const payload = buildVietQrPayload(12_500_000, 'ZNW 2026 TƯ VẤN ĐẦU TƯ');
    expect(payload).toContain(TECHCOMBANK_CONFIG.bankBin);
    expect(payload).toContain(TECHCOMBANK_CONFIG.accountNumber);
    expect(payload).toContain('A000000727');
    expect(payload).toContain('5303704');
    expect(payload).toContain('540812500000');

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
    expect(lines.length).toBe(12); // header + 11 years (0..10)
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
    expect(lines.length).toBe(6); // header + 5 assets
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
