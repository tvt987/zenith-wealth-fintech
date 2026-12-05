import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  projectOntoCappedCashSimplex,
  projectOntoSimplex,
  solveFistaConstrainedSimplex,
  solveFistaMaxSharpeSimplex,
} from '../frontierEngine';
import { computeCanonicalZeroSumRebalance } from '../portfolio';
import {
  computeClosedFormGbmDrift,
  computeRealFireCorpus,
  runMonteCarloSimulation,
  runSplitMixGbm200Quantiles,
  DEFAULT_SIMULATION_INPUT,
} from '../wealthEngine';
import {
  ClientPerfTelemetryGuard,
  assertRule14Consistency,
  formatTelemetryPill,
} from '../clientPerfTelemetryGuard';
import {
  computePrngFingerprint,
  decodeAndVerifyReplayToken,
  encodeReplayToken,
} from '../deterministicReplayCodec';
import type { AssetClassId, HoldingsMap } from '../../types/wealth';

const goldenPath = resolve(__dirname, '../../../tests/golden_vectors.json');
const golden = JSON.parse(readFileSync(goldenPath, 'utf-8'));

describe('Zenith Wealth Wave 11/13 — Cross-Language golden_vectors.json Parity & Guardrails', () => {
  it('1. verifies FISTA Euclidean & cash-capped simplex projection invariants (sum === 1, w >= 0, w_cash <= cap)', () => {
    for (const c of golden.fista_simplex_optimizer.simplex_projection_cases) {
      const std = projectOntoSimplex(c.input);
      const capped = projectOntoCappedCashSimplex(c.input, c.max_cash_weight);

      expect(std.reduce((a, b) => a + b, 0)).toBeCloseTo(1.0, 9);
      expect(capped.reduce((a, b) => a + b, 0)).toBeCloseTo(1.0, 9);
      std.forEach((w, idx) => {
        expect(w).toBeGreaterThanOrEqual(0);
        expect(w).toBeCloseTo(c.expected_standard_simplex[idx], 8);
      });
      capped.forEach((w, idx) => {
        expect(w).toBeGreaterThanOrEqual(0);
        expect(w).toBeCloseTo(c.expected_capped_simplex[idx], 8);
      });
      expect(capped[4]).toBeLessThanOrEqual(c.max_cash_weight + 1e-9);
    }
  });

  it('2. matches FastAPI FISTA constrained frontier & Max-Sharpe Tangency with monotonic Sharpe ascent', () => {
    for (const fc of golden.fista_simplex_optimizer.constrained_frontier_cases) {
      const res = solveFistaConstrainedSimplex({
        targetReturnDecimal: fc.target_return_decimal,
        maxCashWeight: fc.max_cash_weight,
        riskFreeRatePct: fc.risk_free_rate_pct,
      });
      expect(res.vector.reduce((a, b) => a + b, 0)).toBeCloseTo(1.0, 9);
      expect(res.weights['cash-reserve']).toBeLessThanOrEqual(fc.max_cash_weight + 1e-9);
      res.vector.forEach((w, idx) => {
        expect(w).toBeGreaterThanOrEqual(0);
        expect(w).toBeCloseTo(fc.expected.vector[idx], 7);
      });
      expect(res.expectedReturnPct).toBeCloseTo(fc.expected.expected_return_pct, 5);
      expect(res.volatilityPct).toBeCloseTo(fc.expected.volatility_pct, 5);
      expect(res.sharpeRatio).toBeCloseTo(fc.expected.sharpe_ratio, 5);
    }

    for (const tc of golden.fista_simplex_optimizer.max_sharpe_tangency_cases) {
      const res = solveFistaMaxSharpeSimplex({
        riskFreeRatePct: tc.risk_free_rate_pct,
        maxCashWeight: tc.max_cash_weight,
      });
      expect(res.vector.reduce((a, b) => a + b, 0)).toBeCloseTo(1.0, 9);
      expect(res.weights['cash-reserve']).toBeLessThanOrEqual(tc.max_cash_weight + 1e-9);
      expect(res.trajectoryMonotonic).toBe(true);
      for (let k = 1; k < res.trajectorySharpes.length; k += 1) {
        expect(res.trajectorySharpes[k]).toBeGreaterThanOrEqual(res.trajectorySharpes[k - 1] - 1e-12);
      }
      res.vector.forEach((w, idx) => {
        expect(w).toBeCloseTo(tc.expected.vector[idx], 6);
      });
      expect(res.sharpeRatio).toBeCloseTo(tc.expected.sharpe_ratio, 5);
    }
  });

  it('3. enforces exact 0 VND zero-sum rebalance parity across odd/prime holdings', () => {
    for (const rc of golden.zero_sum_vnd_rebalance) {
      const rb = computeCanonicalZeroSumRebalance(
        rc.holdings_vnd as HoldingsMap,
        rc.target_weights as Record<AssetClassId, number>,
        rc.min_trade_vnd,
      );
      expect(rb.netDeltaVnd).toBe(0);
      expect(rb.totalBuyVnd).toBe(rb.totalSellVnd);
      expect(rb.totalPortfolioVnd).toBe(rc.expected.total_portfolio_vnd);
      expect(rb.totalBuyVnd).toBe(rc.expected.total_buy_vnd);
      expect(rb.totalSellVnd).toBe(rc.expected.total_sell_vnd);

      const sumDeltas = rb.tickets.reduce((acc, t) => acc + t.deltaVnd, 0);
      expect(sumDeltas).toBe(0);

      rb.tickets.forEach((t, idx) => {
        const expT = rc.expected.tickets[idx];
        expect(t.assetId).toBe(expT.asset_id);
        expect(t.targetAmountVnd).toBe(expT.target_amount_vnd);
        expect(t.deltaVnd).toBe(expT.delta_vnd);
        expect(t.action).toBe(expT.action);
      });
    }
  });

  it('4. enforces GBM closed-form log-normal drift & strict 0 <= P10 <= P50 <= P90 quantile ordering', () => {
    for (const gc of golden.gbm_monte_carlo_quantiles.closed_form_drift_cases) {
      const res = computeClosedFormGbmDrift(
        gc.initial_capital_vnd,
        gc.expected_return_pct,
        gc.volatility_pct,
        gc.years,
      );
      expect(res.logDriftFactor).toBeCloseTo(gc.expected.log_drift_factor, 8);
      expect(res.closedFormMedianVnd).toBeCloseTo(gc.expected.closed_form_median_vnd, 1);
      expect(res.closedFormMeanVnd).toBeCloseTo(gc.expected.closed_form_mean_vnd, 1);
    }

    const mcSpec = golden.gbm_monte_carlo_quantiles.seeded_200_path_case;
    const mc = runSplitMixGbm200Quantiles({
      initialCapitalVnd: mcSpec.input.initial_capital_vnd,
      monthlyContributionVnd: mcSpec.input.monthly_contribution_vnd,
      expectedReturnPct: mcSpec.input.expected_return_pct,
      volatilityPct: mcSpec.input.volatility_pct,
      annualInflationPct: mcSpec.input.annual_inflation_pct,
      horizonYears: mcSpec.input.horizon_years,
      pathsCount: mcSpec.input.paths_count,
      seed: mcSpec.input.seed,
    });

    for (const q of mc.quantiles) {
      expect(q.p10Nominal).toBeGreaterThanOrEqual(0);
      expect(q.p10Nominal).toBeLessThanOrEqual(q.p50Nominal);
      expect(q.p50Nominal).toBeLessThanOrEqual(q.p90Nominal);
      expect(q.p10Real).toBeGreaterThanOrEqual(0);
      expect(q.p10Real).toBeLessThanOrEqual(q.p50Real);
      expect(q.p50Real).toBeLessThanOrEqual(q.p90Real);
    }

    for (const cp of mcSpec.checkpoints) {
      const actual = mc.quantiles[cp.year];
      expect(actual.p10Nominal).toBeCloseTo(cp.p10_nominal, 0);
      expect(actual.p50Nominal).toBeCloseTo(cp.p50_nominal, 0);
      expect(actual.p90Nominal).toBeCloseTo(cp.p90_nominal, 0);
      expect(actual.p50Real).toBeCloseTo(cp.p50_real, 0);
    }

    const uiSim = runMonteCarloSimulation(DEFAULT_SIMULATION_INPUT);
    for (const pt of uiSim.series) {
      expect(pt.p10Real).toBeGreaterThanOrEqual(0);
      expect(pt.p10Real).toBeLessThanOrEqual(pt.p50Real);
      expect(pt.p50Real).toBeLessThanOrEqual(pt.p90Real);
    }
  });

  it('5. matches exact closed-form inflation-adjusted FIRE_real vectors', () => {
    for (const fc of golden.real_fire_number) {
      const res = computeRealFireCorpus(
        fc.annual_expense_vnd,
        fc.annual_inflation_pct,
        fc.horizon_years,
        fc.safe_withdrawal_rate_pct,
      );
      expect(res.fireBaseRealVnd).toBeCloseTo(fc.expected.fire_base_real_vnd, 2);
      expect(res.fireInflationAdjustedVnd).toBeCloseTo(fc.expected.fire_inflation_adjusted_vnd, 2);
      expect(res.inflationMultiplier).toBeCloseTo(fc.expected.inflation_multiplier, 7);
    }
  });

  it('6. verifies Wave 13 deterministicReplayCodec SHA-256 vector & tamper defense + Rule 14 telemetry guard', async () => {
    const rv = golden.replay_codec_vector;
    expect(computePrngFingerprint(rv.seed, 16)).toBe(rv.prng_check);

    const encoded = await encodeReplayToken({
      appId: 'zenith-wealth-fintech',
      seed: rv.seed,
      stepCount: 20,
      params: {
        lighting: 'daylight',
        maxCashCap: 0.15,
        preset: 'balanced',
        wBond: 25,
        wCash: 8,
        wEq: 35,
        wGold: 12,
        wTech: 20,
      },
      events: [{ frame: 12, action: 'rebalance', value: 0.15 }],
    });

    expect(encoded.canonicalJson).toBe(rv.canonical_json);
    expect(encoded.digestHex).toBe(rv.sha256_digest_hex);

    const decoded = await decodeAndVerifyReplayToken(encoded.token);
    expect(decoded.valid).toBe(true);
    expect(decoded.payload?.params.wEq).toBe(35);

    const tamperedToken =
      encoded.token.slice(0, -2) + (encoded.token.endsWith('A') ? 'B' : 'A') + 'A';
    const tampered = await decodeAndVerifyReplayToken(tamperedToken);
    expect(tampered.valid).toBe(false);

    // Rule 14 ClientPerfTelemetryGuard warmup skipFirstN: 5 verification
    let fakeClock = 100;
    const pillTarget = { textContent: '' as string | null };
    const guard = new ClientPerfTelemetryGuard({
      skipFirstN: 5,
      tierLabel: 'SW',
      domUpdateStride: 1,
      clock: () => fakeClock,
    });
    guard.bindElement(pillTarget);
    expect(pillTarget.textContent).toBe('WARMUP | SW');

    for (let i = 0; i < 5; i += 1) {
      guard.beginFrame(fakeClock);
      fakeClock += 2.2;
      expect(guard.endFrame(fakeClock)).toBe(false);
      expect(guard.getSnapshot().sampleCount).toBe(0);
    }

    guard.beginFrame(fakeClock);
    fakeClock += 2.1;
    expect(guard.endFrame(fakeClock)).toBe(true);
    const snap = guard.getSnapshot();
    expect(snap.sampleCount).toBe(1);
    expect(snap.warmupFramesSkipped).toBe(5);
    expect(snap.displayedFps).toBe(60);
    expect(assertRule14Consistency(snap.displayedFps, snap.displayedMs)).toBe(true);
    expect(formatTelemetryPill(snap)).toBe('60 FPS \u00B7 2.1ms | SW');
  });
});
