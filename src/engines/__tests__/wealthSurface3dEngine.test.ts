import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MC_3D_HORIZON_YEARS,
  DEFAULT_MC_3D_PATHS,
  MACRO_REGIME_LIST,
  RETURN_MAX_PCT,
  RETURN_MIN_PCT,
  RISK_MAX_PCT,
  RISK_MIN_PCT,
  SURFACE_GRID_SIZE,
  SWISS_ASSET_IDS,
  SWISS_DEFAULT_WEIGHTS,
  SWISS_FLAGSHIP_AUM_USD,
  applyMacroRegime,
  computeAutoRebalanceTaxHarvest,
  computeMonteCarlo3DRibbons,
  evaluateFrontierReturnAtRisk,
  evaluateSurfaceTopology,
  evaluateSwissPortfolio,
  normalizeSwissWeights,
  riskReturnToWorldXZ,
  solveOptimalTangencyWeights,
  solvePortfolioAtSurfacePoint,
  solvePortfolioForAssetFocus,
  worldXZToRiskReturn,
  type MacroRegimeId,
  type SwissWeightMap,
} from '../wealthSurface3dEngine';

const ALL_REGIMES: MacroRegimeId[] = ['baseline', 'gfc_2008', 'rate_hike_250', 'chf_surge'];

function sumWeights(w: SwissWeightMap): number {
  return SWISS_ASSET_IDS.reduce((acc, id) => acc + w[id], 0);
}

describe('Zenith Wealth v5.0 — 3D Swiss Efficient Frontier & Risk-Yield Surface Engine', () => {
  it('1. generates a strict 36x36 parametric grid (1,296 vertices & 3,888 position/color floats)', () => {
    const state = applyMacroRegime('baseline');
    expect(state.gridSize).toBe(36);
    expect(SURFACE_GRID_SIZE).toBe(36);
    expect(state.vertexCount).toBe(36 * 36);
    expect(state.positions.length).toBe(36 * 36 * 3);
    expect(state.colors.length).toBe(36 * 36 * 3);
    expect(state.heights.length).toBe(36 * 36);
    expect(state.frontierRidge.length).toBe(36);
  });

  it('2. maintains exact coordinate bijection between (risk σ, return μ) and 3D world (X, Z)', () => {
    const probes: Array<[number, number]> = [
      [RISK_MIN_PCT, RETURN_MIN_PCT],
      [RISK_MAX_PCT, RETURN_MAX_PCT],
      [11.45, 9.25],
      [6.4, 13.8],
      [18.2, 4.1],
    ];
    for (const [risk, ret] of probes) {
      const xz = riskReturnToWorldXZ(risk, ret);
      const back = worldXZToRiskReturn(xz.x, xz.z);
      expect(back.riskPct).toBeCloseTo(risk, 2);
      expect(back.returnPct).toBeCloseTo(ret, 2);
    }
  });

  it('3. safely clamps out-of-range world and risk-return coordinates to [3..24] x [2..16]', () => {
    const low = worldXZToRiskReturn(-999, 999);
    expect(low.riskPct).toBe(RISK_MIN_PCT);
    expect(low.returnPct).toBe(RETURN_MIN_PCT);

    const high = worldXZToRiskReturn(999, -999);
    expect(high.riskPct).toBe(RISK_MAX_PCT);
    expect(high.returnPct).toBe(RETURN_MAX_PCT);
  });

  it('4. produces finite vertex coordinates and strictly bounded [0..1] RGB colors across all 4 macro regimes', () => {
    for (const regime of ALL_REGIMES) {
      const state = applyMacroRegime(regime);
      expect(state.maxHeight).toBeGreaterThan(state.minHeight);
      for (let i = 0; i < state.positions.length; i += 1) {
        expect(Number.isFinite(state.positions[i])).toBe(true);
        expect(Number.isFinite(state.colors[i])).toBe(true);
        expect(state.colors[i]).toBeGreaterThanOrEqual(0);
        expect(state.colors[i]).toBeLessThanOrEqual(1);
      }
    }
  });

  it('5. preserves pure Swiss Alabaster / Emerald / Jade / Gold palette with zero drawdown crimson under baseline', () => {
    for (let r = RISK_MIN_PCT; r <= RISK_MAX_PCT; r += 3) {
      for (let mu = RETURN_MIN_PCT; mu <= RETURN_MAX_PCT; mu += 2) {
        const topo = evaluateSurfaceTopology(r, mu, 'baseline');
        expect(topo.drawdownStress).toBe(0);
      }
    }
  });

  it('6. activates warning crimson shading ONLY in severe shock zones under 2008 GFC while keeping safe-haven calm', () => {
    const equityCanyon = evaluateSurfaceTopology(21, 9, 'gfc_2008');
    const safePlateau = evaluateSurfaceTopology(5.5, 7.5, 'gfc_2008');

    expect(equityCanyon.drawdownStress).toBeGreaterThan(0.75);
    expect(equityCanyon.rgb[0]).toBeGreaterThan(equityCanyon.rgb[1]);
    expect(equityCanyon.rgb[0]).toBeGreaterThan(equityCanyon.rgb[2]);

    expect(safePlateau.drawdownStress).toBe(0);
  });

  it('7. physically collapses the high-risk equity ridge and lifts safe-haven sanctuary during 2008 GFC Shock', () => {
    const baseEquity = evaluateSurfaceTopology(20, 11.5, 'baseline');
    const gfcEquity = evaluateSurfaceTopology(20, 11.5, 'gfc_2008');
    expect(gfcEquity.height).toBeLessThan(baseEquity.height - 0.8);

    const baseSafe = evaluateSurfaceTopology(6.2, 7.2, 'baseline');
    const gfcSafe = evaluateSurfaceTopology(6.2, 7.2, 'gfc_2008');
    expect(gfcSafe.height).toBeGreaterThan(baseSafe.height + 0.3);
  });

  it('8. physically depresses the sovereign bond floor and elevates floating Private Credit under +250bps Rate Hike', () => {
    const baseBond = evaluateSurfaceTopology(4.6, 4.2, 'baseline');
    const hikeBond = evaluateSurfaceTopology(4.6, 4.2, 'rate_hike_250');
    expect(hikeBond.height).toBeLessThan(baseBond.height - 0.6);

    const baseCredit = evaluateSurfaceTopology(10.2, 11.2, 'baseline');
    const hikeCredit = evaluateSurfaceTopology(10.2, 11.2, 'rate_hike_250');
    expect(hikeCredit.height).toBeGreaterThan(baseCredit.height + 0.35);
  });

  it('9. twists topology to lift FX Carry Hedge sanctuary and depress unhedged equities under USD/CHF -12%', () => {
    const baseFx = evaluateSurfaceTopology(7.4, 11.2, 'baseline');
    const chfFx = evaluateSurfaceTopology(7.4, 11.2, 'chf_surge');
    expect(chfFx.height).toBeGreaterThan(baseFx.height + 0.45);

    const baseEq = evaluateSurfaceTopology(20.5, 10.5, 'baseline');
    const chfEq = evaluateSurfaceTopology(20.5, 10.5, 'chf_surge');
    expect(chfEq.height).toBeLessThan(baseEq.height - 0.55);
  });

  it('10. guarantees bit-for-bit determinism across repeated applyMacroRegime builds', () => {
    for (const regime of ALL_REGIMES) {
      const a = applyMacroRegime(regime, SWISS_DEFAULT_WEIGHTS);
      const b = applyMacroRegime(regime, SWISS_DEFAULT_WEIGHTS);
      expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
      expect(Array.from(a.colors)).toEqual(Array.from(b.colors));
      expect(a.portfolioMetrics).toEqual(b.portfolioMetrics);
      expect(a.tangencyBeacon).toEqual(b.tangencyBeacon);
    }
  });

  it('11. models all 5 named Asset-Class Orbs hovering cleanly above their deformed surface anchors', () => {
    const state = applyMacroRegime('baseline');
    expect(state.assetOrbs).toHaveLength(5);
    expect(state.assetOrbs.map((o) => o.name)).toEqual([
      'Global Equities',
      'Swiss Gov Bonds',
      'Physical Gold',
      'Private Credit',
      'FX Carry Hedge',
    ]);
    for (const orb of state.assetOrbs) {
      expect(orb.position.y).toBeGreaterThan(orb.surfaceAnchor.y + 0.65);
      expect(orb.position.x).toBeCloseTo(orb.surfaceAnchor.x, 4);
      expect(orb.position.z).toBeCloseTo(orb.surfaceAnchor.z, 4);
    }
  });

  it('12. builds elevated golden covariance filaments and flags contagion stress links during 2008 GFC', () => {
    const base = applyMacroRegime('baseline');
    const gfc = applyMacroRegime('gfc_2008');

    expect(base.covarianceLinks.length).toBeGreaterThanOrEqual(6);
    for (const link of base.covarianceLinks) {
      expect(link.fromId).not.toBe(link.toId);
      expect(link.control.y).toBeGreaterThan(Math.max(link.start.y, link.end.y));
      expect(link.isStressed).toBe(false);
    }

    const stressedLinks = gfc.covarianceLinks.filter((l) => l.isStressed);
    expect(stressedLinks.length).toBeGreaterThanOrEqual(1);
    const eqCreditLink = gfc.covarianceLinks.find(
      (l) =>
        (l.fromId === 'global_equities' && l.toId === 'private_credit') ||
        (l.fromId === 'private_credit' && l.toId === 'global_equities'),
    );
    expect(eqCreditLink?.correlation).toBeGreaterThan(0.8);
    expect(eqCreditLink?.isStressed).toBe(true);
  });

  it('13. computes a valid diversified Optimal Tangency Beacon with integer weights summing strictly to 100', () => {
    for (const regime of ALL_REGIMES) {
      const state = applyMacroRegime(regime);
      const { weights, metrics, position, surfaceAnchor } = state.tangencyBeacon;
      expect(sumWeights(weights)).toBe(100);
      expect(metrics.efficiencyPct).toBe(100);
      expect(position.y).toBeGreaterThan(surfaceAnchor.y + 0.4);
      let activeSleeves = 0;
      for (const id of SWISS_ASSET_IDS) {
        expect(Number.isInteger(weights[id])).toBe(true);
        expect(weights[id]).toBeGreaterThanOrEqual(0);
        expect(weights[id]).toBeLessThanOrEqual(52);
        if (weights[id] >= 5) activeSleeves += 1;
      }
      expect(activeSleeves).toBeGreaterThanOrEqual(3);
    }
  });

  it('14. proves Optimal Tangency Sharpe dominates default and equal-weight allocations in every macro regime', () => {
    const equalWeights: SwissWeightMap = {
      global_equities: 20,
      swiss_bonds: 20,
      physical_gold: 20,
      private_credit: 20,
      fx_carry_hedge: 20,
    };
    for (const regime of ALL_REGIMES) {
      const opt = solveOptimalTangencyWeights(regime);
      const defM = evaluateSwissPortfolio(SWISS_DEFAULT_WEIGHTS, regime);
      const eqM = evaluateSwissPortfolio(equalWeights, regime);
      expect(opt.metrics.sharpeRatio).toBeGreaterThanOrEqual(defM.sharpeRatio);
      expect(opt.metrics.sharpeRatio).toBeGreaterThanOrEqual(eqM.sharpeRatio);
    }
  });

  it('15. shifts Optimal Tangency weights defensively out of Global Equities into Swiss Bonds & Gold under 2008 GFC', () => {
    const baseOpt = solveOptimalTangencyWeights('baseline').weights;
    const gfcOpt = solveOptimalTangencyWeights('gfc_2008').weights;

    expect(gfcOpt.global_equities).toBeLessThan(baseOpt.global_equities);
    expect(gfcOpt.swiss_bonds + gfcOpt.physical_gold).toBeGreaterThan(
      baseOpt.swiss_bonds + baseOpt.physical_gold,
    );
  });

  it('16. shifts Optimal Tangency weights out of Swiss Gov Bonds into Private Credit & FX Carry under +250bps Rate Hike', () => {
    const gfcOpt = solveOptimalTangencyWeights('gfc_2008').weights;
    const hikeOpt = solveOptimalTangencyWeights('rate_hike_250').weights;

    expect(hikeOpt.swiss_bonds).toBeLessThan(gfcOpt.swiss_bonds);
    expect(hikeOpt.private_credit + hikeOpt.fx_carry_hedge).toBeGreaterThan(55);
  });

  it('17. rotates Optimal Tangency weights strongly into FX Carry Hedge under USD/CHF -12% surge', () => {
    const baseOpt = solveOptimalTangencyWeights('baseline').weights;
    const chfOpt = solveOptimalTangencyWeights('chf_surge').weights;

    expect(chfOpt.fx_carry_hedge).toBeGreaterThan(baseOpt.fx_carry_hedge);
    expect(chfOpt.global_equities).toBeLessThan(baseOpt.global_equities);
  });

  it('18. normalizes arbitrary, skewed, zero, and locked weights strictly to non-negative integers summing to 100', () => {
    const skewed = normalizeSwissWeights({
      global_equities: 33.3,
      swiss_bonds: 12.7,
      physical_gold: 18.4,
      private_credit: 25.1,
      fx_carry_hedge: 10.5,
    });
    expect(sumWeights(skewed)).toBe(100);

    const locked100 = normalizeSwissWeights(SWISS_DEFAULT_WEIGHTS, 'physical_gold', 100);
    expect(locked100.physical_gold).toBe(100);
    expect(sumWeights(locked100)).toBe(100);

    const locked0 = normalizeSwissWeights(SWISS_DEFAULT_WEIGHTS, 'global_equities', 0);
    expect(locked0.global_equities).toBe(0);
    expect(sumWeights(locked0)).toBe(100);

    const zeroFallback = normalizeSwissWeights({
      global_equities: 0,
      swiss_bonds: 0,
      physical_gold: 0,
      private_credit: 0,
      fx_carry_hedge: 0,
    });
    expect(sumWeights(zeroFallback)).toBe(100);
  });

  it('19. solves valid 5-asset portfolio weights summing to 100 when clicking anywhere on the 3D surface', () => {
    const clicks: Array<[number, number]> = [
      [5.0, 4.8],
      [10.5, 9.2],
      [16.8, 11.4],
      [22.0, 14.0],
    ];
    for (const [risk, ret] of clicks) {
      const sol = solvePortfolioAtSurfacePoint(risk, ret, 'baseline');
      expect(sumWeights(sol.weights)).toBe(100);
      expect(sol.metrics.volatilityPct).toBeGreaterThan(0);
      expect(Number.isFinite(sol.cursorPosition.y)).toBe(true);
    }
  });

  it('20. tracks clicked risk monotonically when moving from conservative left to aggressive right on the 3D surface', () => {
    const lowRiskClick = solvePortfolioAtSurfacePoint(5.0, 4.5, 'baseline');
    const midRiskClick = solvePortfolioAtSurfacePoint(10.0, 9.0, 'baseline');
    const highRiskClick = solvePortfolioAtSurfacePoint(18.5, 11.5, 'baseline');

    expect(lowRiskClick.metrics.volatilityPct).toBeLessThan(midRiskClick.metrics.volatilityPct);
    expect(midRiskClick.metrics.volatilityPct).toBeLessThan(highRiskClick.metrics.volatilityPct);
    expect(lowRiskClick.metrics.expectedReturnPct).toBeLessThan(highRiskClick.metrics.expectedReturnPct);
  });

  it('21. yields bit-for-bit deterministic direct surface click solutions', () => {
    const a = solvePortfolioAtSurfacePoint(12.4, 9.8, 'rate_hike_250');
    const b = solvePortfolioAtSurfacePoint(12.4, 9.8, 'rate_hike_250');
    expect(a).toEqual(b);
  });

  it('22. anchors clicked Asset Orb to exact 54% weight while preserving 100% total for every asset class', () => {
    for (const assetId of SWISS_ASSET_IDS) {
      const sol = solvePortfolioForAssetFocus(assetId, 'baseline');
      expect(sol.weights[assetId]).toBe(54);
      expect(sumWeights(sol.weights)).toBe(100);
      expect(Number.isFinite(sol.metrics.sharpeRatio)).toBe(true);
    }
  });

  it('23. quantifies severe portfolio drawdown and deeper 95% VaR under 2008 GFC vs Baseline', () => {
    const baseMetrics = evaluateSwissPortfolio(SWISS_DEFAULT_WEIGHTS, 'baseline');
    const gfcMetrics = evaluateSwissPortfolio(SWISS_DEFAULT_WEIGHTS, 'gfc_2008');

    expect(gfcMetrics.portfolioDrawdownPct).toBeLessThan(baseMetrics.portfolioDrawdownPct - 8);
    expect(gfcMetrics.var95Pct).toBeLessThan(baseMetrics.var95Pct - 5);
    expect(gfcMetrics.sharpeRatio).toBeLessThan(baseMetrics.sharpeRatio);
  });

  it('24. guarantees strict zero-sum rebalance weight deltas (sum === 0) across all regimes', () => {
    const equityHeavy: SwissWeightMap = {
      global_equities: 68,
      swiss_bonds: 8,
      physical_gold: 6,
      private_credit: 14,
      fx_carry_hedge: 4,
    };
    for (const regime of ALL_REGIMES) {
      const rec = computeAutoRebalanceTaxHarvest(equityHeavy, regime);
      const deltaSum = SWISS_ASSET_IDS.reduce((acc, id) => acc + rec.deltasPct[id], 0);
      expect(deltaSum).toBe(0);
      expect(sumWeights(rec.postWeights)).toBe(100);
      expect(rec.turnoverPct).toBeGreaterThan(0);
    }
  });

  it('25. restores Sharpe Ratio and slashes drawdown when executing AUTO-REBALANCE + TAX-LOSS HARVEST under 2008 GFC', () => {
    const rec = computeAutoRebalanceTaxHarvest(SWISS_DEFAULT_WEIGHTS, 'gfc_2008');
    expect(rec.sharpeAfter).toBeGreaterThan(rec.sharpeBefore + 0.5);
    expect(rec.sharpeUplift).toBeGreaterThan(0.5);
    expect(rec.drawdownAfterPct).toBeGreaterThan(rec.drawdownBeforePct);
    expect(rec.drawdownReducedPct).toBeGreaterThan(10);
    expect(rec.var95AfterPct).toBeGreaterThan(rec.var95BeforePct);
  });

  it('26. produces exact flagship Tax Alpha +$48.2K on the $4.20M Swiss Mandate under 2008 GFC harvest', () => {
    const rec = computeAutoRebalanceTaxHarvest(
      SWISS_DEFAULT_WEIGHTS,
      'gfc_2008',
      SWISS_FLAGSHIP_AUM_USD,
    );
    expect(rec.taxAlphaUsd).toBe(48_200);
    expect(rec.taxAlphaFormatted).toBe('+$48.2K');
  });

  it('27. scales Tax-Loss Harvest Alpha strictly monotonically with mandate AUM (0 -> $0, $2M < $6M < $12M)', () => {
    const r0 = computeAutoRebalanceTaxHarvest(SWISS_DEFAULT_WEIGHTS, 'gfc_2008', 0);
    const r2 = computeAutoRebalanceTaxHarvest(SWISS_DEFAULT_WEIGHTS, 'gfc_2008', 2_000_000);
    const r6 = computeAutoRebalanceTaxHarvest(SWISS_DEFAULT_WEIGHTS, 'gfc_2008', 6_000_000);
    const r12 = computeAutoRebalanceTaxHarvest(SWISS_DEFAULT_WEIGHTS, 'gfc_2008', 12_000_000);

    expect(r0.taxAlphaUsd).toBe(0);
    expect(r2.taxAlphaUsd).toBeGreaterThan(0);
    expect(r6.taxAlphaUsd).toBeGreaterThan(r2.taxAlphaUsd);
    expect(r12.taxAlphaUsd).toBeGreaterThan(r6.taxAlphaUsd);
  });

  it('28. simulates exact 1,000 deterministic 3D Monte Carlo paths over 20 years (21 yearly vertices)', () => {
    const a = computeMonteCarlo3DRibbons({
      expectedReturnPct: 9.2,
      volatilityPct: 10.4,
      regime: 'baseline',
    });
    const b = computeMonteCarlo3DRibbons({
      expectedReturnPct: 9.2,
      volatilityPct: 10.4,
      regime: 'baseline',
    });

    expect(a.pathsCount).toBe(DEFAULT_MC_3D_PATHS);
    expect(a.horizonYears).toBe(DEFAULT_MC_3D_HORIZON_YEARS);
    expect(a.years).toHaveLength(21);
    expect(a).toEqual(b);
  });

  it('29. strictly enforces P10 <= P50 <= P90 wealth and 3D elevation monotonicity at every year 0..20', () => {
    for (const regime of ALL_REGIMES) {
      const mc = computeMonteCarlo3DRibbons({
        expectedReturnPct: 8.8,
        volatilityPct: 12.2,
        regime,
      });
      expect(mc.years[0].p10Usd).toBe(mc.initialAumUsd);
      expect(mc.years[0].p50Usd).toBe(mc.initialAumUsd);
      expect(mc.years[0].p90Usd).toBe(mc.initialAumUsd);

      for (const pt of mc.years) {
        expect(pt.p10Usd).toBeLessThanOrEqual(pt.p50Usd);
        expect(pt.p50Usd).toBeLessThanOrEqual(pt.p90Usd);
        expect(pt.p10Pos.y).toBeLessThanOrEqual(pt.p50Pos.y + 1e-4);
        expect(pt.p50Pos.y).toBeLessThanOrEqual(pt.p90Pos.y + 1e-4);
      }
    }
  });

  it('30. elevates 3D Monte Carlo ribbons cleanly above the surface terrain with monotonic X sweep', () => {
    const mc = computeMonteCarlo3DRibbons({
      expectedReturnPct: 9.5,
      volatilityPct: 11.0,
      regime: 'baseline',
    });
    for (let i = 0; i < mc.years.length; i += 1) {
      expect(mc.years[i].p10Pos.y).toBeGreaterThanOrEqual(2.25);
      if (i > 0) {
        expect(mc.years[i].p50Pos.x).toBeGreaterThan(mc.years[i - 1].p50Pos.x);
      }
    }
  });

  it('31. responds accurately to expected return uplift and 2008 GFC sequence-of-returns shock', () => {
    const lowMu = computeMonteCarlo3DRibbons({
      expectedReturnPct: 5.0,
      volatilityPct: 9.5,
      regime: 'baseline',
    });
    const highMu = computeMonteCarlo3DRibbons({
      expectedReturnPct: 11.5,
      volatilityPct: 9.5,
      regime: 'baseline',
    });
    const gfcShocked = computeMonteCarlo3DRibbons({
      expectedReturnPct: 11.5,
      volatilityPct: 9.5,
      regime: 'gfc_2008',
    });

    expect(highMu.terminalP50Usd).toBeGreaterThan(lowMu.terminalP50Usd);
    expect(highMu.successProbabilityPct).toBeGreaterThan(lowMu.successProbabilityPct);
    expect(gfcShocked.terminalP50Usd).toBeLessThan(highMu.terminalP50Usd);
  });

  it('32. widens Year-20 P90-P10 ribbon dispersion monotonically with portfolio volatility & exposes all 4 regime metadata entries', () => {
    const lowVol = computeMonteCarlo3DRibbons({
      expectedReturnPct: 9.0,
      volatilityPct: 6.0,
      regime: 'baseline',
    });
    const highVol = computeMonteCarlo3DRibbons({
      expectedReturnPct: 9.0,
      volatilityPct: 19.0,
      regime: 'baseline',
    });
    const spreadLow = lowVol.terminalP90Usd - lowVol.terminalP10Usd;
    const spreadHigh = highVol.terminalP90Usd - highVol.terminalP10Usd;
    expect(spreadHigh).toBeGreaterThan(spreadLow * 2);

    expect(MACRO_REGIME_LIST).toHaveLength(4);
    expect(evaluateFrontierReturnAtRisk(16, 'baseline')).toBeGreaterThan(
      evaluateFrontierReturnAtRisk(5, 'baseline'),
    );
  });
});
