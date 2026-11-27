import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ESTATE_TRANSFER_INPUT,
  LIQUID_RESERVE_YIELD_PCT,
  buildEstateMandateMarkdown,
  classifyEstateLiquidityGrade,
  createEqualHeirShares,
  createLegacyTieredShares,
  normalizeEstateAllocation,
  simulateEstateTransfer,
} from './estateTransferEngine';

describe('Zenith Wealth v4.0 — Generational Estate Transfer & Family Trust Engine', () => {
  it('defaults to 21.4B VND consolidated private client estate with 3 heirs and 10% philanthropy', () => {
    const res = simulateEstateTransfer(DEFAULT_ESTATE_TRANSFER_INPUT);
    expect(res.input.estateAumVnd).toBe(21_400_000_000);
    expect(res.heirs.length).toBe(3);
    expect(res.normalizedPhilanthropyPct).toBe(10);
    expect(res.input.horizonYears).toBe(25);
    expect(res.series.length).toBe(26);
  });

  it('strictly normalizes arbitrary heir shares + philanthropy to exact 100% integers across 2, 3, and 4 heirs', () => {
    for (const heirsCount of [2, 3, 4] as const) {
      for (const philanthropyPct of [0, 7, 15, 20]) {
        const { heirSharesPct, philanthropyPct: normPhil } = normalizeEstateAllocation(
          heirsCount,
          [42, 33, 21, 19],
          philanthropyPct,
        );
        expect(heirSharesPct.length).toBe(heirsCount);
        expect(normPhil).toBe(philanthropyPct);
        const total = heirSharesPct.reduce((a, b) => a + b, 0) + normPhil;
        expect(total).toBe(100);
        heirSharesPct.forEach((s) => {
          expect(Number.isInteger(s)).toBe(true);
          expect(s).toBeGreaterThanOrEqual(0);
        });
      }
    }
  });

  it('keeps pinned heir share intact while redistributing remainder cleanly to 100%', () => {
    const { heirSharesPct, philanthropyPct } = normalizeEstateAllocation(
      3,
      [35, 30, 25],
      10,
      0,
      50,
    );
    expect(heirSharesPct[0]).toBe(50);
    expect(philanthropyPct).toBe(10);
    expect(heirSharesPct.reduce((a, b) => a + b, 0) + philanthropyPct).toBe(100);
  });

  it('handles zero-sum raw heir input gracefully by falling back to equal shares', () => {
    const { heirSharesPct, philanthropyPct } = normalizeEstateAllocation(3, [0, 0, 0], 10);
    expect(heirSharesPct).toEqual([30, 30, 30]);
    expect(philanthropyPct).toBe(10);
  });

  it('clamps philanthropic endowment strictly inside [0%, 20%] bounds', () => {
    const over = normalizeEstateAllocation(2, [50, 50], 45);
    expect(over.philanthropyPct).toBe(20);
    expect(over.heirSharesPct.reduce((a, b) => a + b, 0)).toBe(80);

    const under = normalizeEstateAllocation(2, [50, 50], -10);
    expect(under.philanthropyPct).toBe(0);
    expect(under.heirSharesPct.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('generates equal-split and legacy-tiered presets summing strictly to 100% with philanthropy', () => {
    for (const count of [2, 3, 4] as const) {
      const equal = createEqualHeirShares(count, 12);
      expect(equal.length).toBe(count);
      expect(equal.reduce((a, b) => a + b, 0) + 12).toBe(100);

      const legacy = createLegacyTieredShares(count, 10);
      expect(legacy.length).toBe(count);
      expect(legacy.reduce((a, b) => a + b, 0) + 10).toBe(100);
      expect(legacy[0]).toBeGreaterThanOrEqual(legacy[legacy.length - 1]);
    }
  });

  it('computes exact Year-0 direct liquidation transfer fees, illiquid market impact, and trust setup savings', () => {
    const res = simulateEstateTransfer(DEFAULT_ESTATE_TRANSFER_INPUT);
    // 21.4B * 6.5% = 1.391B transfer fee
    expect(res.directTransferFeeVnd).toBe(Math.round(21_400_000_000 * 0.065));
    // 21.4B * 85% illiquid * 3.2% impact
    expect(res.directMarketImpactVnd).toBe(Math.round(21_400_000_000 * 0.85 * 0.032));
    expect(res.directUpfrontFrictionVnd).toBe(res.directTransferFeeVnd + res.directMarketImpactVnd);
    expect(res.trustSetupFeeVnd).toBe(Math.round(21_400_000_000 * 0.012));
    expect(res.upfrontFeeSavingsVnd).toBe(res.directUpfrontFrictionVnd - res.trustSetupFeeVnd);
    expect(res.upfrontFeeSavingsVnd).toBeGreaterThan(1_500_000_000);
    expect(res.trustStartCorpusVnd).toBeGreaterThan(res.directStartCorpusVnd);
  });

  it('reduces forced fire-sale market impact when liquidity reserve increases', () => {
    const lowLiq = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      liquidityReservePct: 5,
    });
    const highLiq = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      liquidityReservePct: 30,
    });
    expect(highLiq.directMarketImpactVnd).toBeLessThan(lowLiq.directMarketImpactVnd);
    expect(highLiq.immediateLiquidityReserveVnd).toBeGreaterThan(lowLiq.immediateLiquidityReserveVnd);
  });

  it('strictly raises Liquidity Coverage Ratio as liquidity reserve increases and classifies all 4 grades', () => {
    const r5 = simulateEstateTransfer({ ...DEFAULT_ESTATE_TRANSFER_INPUT, liquidityReservePct: 5 });
    const r15 = simulateEstateTransfer({ ...DEFAULT_ESTATE_TRANSFER_INPUT, liquidityReservePct: 15 });
    const r30 = simulateEstateTransfer({ ...DEFAULT_ESTATE_TRANSFER_INPUT, liquidityReservePct: 30 });

    expect(r30.liquidityCoverageRatio).toBeGreaterThan(r15.liquidityCoverageRatio);
    expect(r15.liquidityCoverageRatio).toBeGreaterThan(r5.liquidityCoverageRatio);
    expect(r5.liquidityGrade).toBe('ILLIQUID_RISK');
    expect(r30.liquidityGrade).toBe('SOVEREIGN');

    expect(classifyEstateLiquidityGrade(1.75)).toBe('SOVEREIGN');
    expect(classifyEstateLiquidityGrade(1.25)).toBe('ADEQUATE');
    expect(classifyEstateLiquidityGrade(0.95)).toBe('TIGHT');
    expect(classifyEstateLiquidityGrade(0.5)).toBe('ILLIQUID_RISK');
  });

  it('discounts nominal estate value into exact real purchasing power based on inflation', () => {
    const zeroInf = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      annualInflationPct: 0,
    });
    for (const pt of zeroInf.series) {
      expect(pt.trustRealVnd).toBe(pt.trustNominalVnd);
      expect(pt.directRealVnd).toBe(pt.directNominalVnd);
      expect(pt.inflationErosionVnd).toBe(0);
    }

    const withInf = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      annualInflationPct: 4.5,
      horizonYears: 20,
    });
    const finalPt = withInf.series[20];
    const expectedReal = finalPt.trustNominalVnd / Math.pow(1.045, 20);
    expect(finalPt.trustRealVnd).toBeCloseTo(expectedReal, -3);
    expect(withInf.finalTrustRealVnd).toBeLessThan(withInf.finalTrustNominalVnd);
    expect(withInf.totalInflationErosionVnd).toBeGreaterThan(0);
  });

  it('erodes real purchasing power monotonically as annual inflation increases', () => {
    const lowInf = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      annualInflationPct: 2.0,
    });
    const highInf = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      annualInflationPct: 6.5,
    });
    expect(highInf.finalTrustNominalVnd).toBe(lowInf.finalTrustNominalVnd);
    expect(highInf.finalTrustRealVnd).toBeLessThan(lowInf.finalTrustRealVnd);
    expect(highInf.totalInflationErosionVnd).toBeGreaterThan(lowInf.totalInflationErosionVnd);
  });

  it('generates positive real generational wealth preservation under standard Swiss trust structure', () => {
    const res = simulateEstateTransfer(DEFAULT_ESTATE_TRANSFER_INPUT);
    expect(res.finalTrustRealVnd).toBeGreaterThan(res.finalDirectRealVnd);
    expect(res.netRealWealthPreservedVnd).toBe(res.finalTrustRealVnd - res.finalDirectRealVnd);
    expect(res.netRealWealthPreservedVnd).toBeGreaterThan(3_000_000_000);
    expect(res.netRealWealthUpliftPct).toBeGreaterThan(10);
  });

  it('honestly reflects break-even when trust admin fees are extreme and direct transfer friction is minimal', () => {
    const highAdmin = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      horizonYears: 30,
      directTransferFeePct: 0.5,
      marketImpactSlippagePct: 0.0,
      trustSetupFeePct: 2.5,
      trustAnnualAdminBps: 180,
      dividendYieldPct: 0.0,
    });
    expect(highAdmin.trustNetNominalReturnPct).toBeLessThan(highAdmin.directNetNominalReturnPct);
    expect(highAdmin.netRealWealthPreservedVnd).toBeLessThan(0);
  });

  it('conserves exact integer sum of per-heir + philanthropy real wealth equal to total estate corpus', () => {
    for (const count of [2, 3, 4] as const) {
      const res = simulateEstateTransfer({
        ...DEFAULT_ESTATE_TRANSFER_INPUT,
        heirsCount: count,
        heirSharesPct: createLegacyTieredShares(count, 13),
        philanthropyPct: 13,
      });

      const sumTrust =
        res.heirs.reduce((acc, h) => acc + h.trustFinalRealVnd, 0) +
        res.philanthropy.trustFinalRealVnd;
      const sumDirect =
        res.heirs.reduce((acc, h) => acc + h.directFinalRealVnd, 0) +
        res.philanthropy.directFinalRealVnd;
      const sumInit =
        res.heirs.reduce((acc, h) => acc + h.initialAllocationVnd, 0) +
        res.philanthropy.initialAllocationVnd;

      expect(sumTrust).toBe(res.finalTrustRealVnd);
      expect(sumDirect).toBe(res.finalDirectRealVnd);
      expect(sumInit).toBe(res.input.estateAumVnd);
    }
  });

  it('handles 0% philanthropy by allocating 100% of real wealth directly to heirs', () => {
    const res = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      heirsCount: 2,
      heirSharesPct: [60, 40],
      philanthropyPct: 0,
    });
    expect(res.philanthropy.sharePct).toBe(0);
    expect(res.philanthropy.trustFinalRealVnd).toBe(0);
    expect(res.philanthropy.annualRealGrantVnd).toBe(0);
    expect(res.heirs[0].trustFinalRealVnd + res.heirs[1].trustFinalRealVnd).toBe(
      res.finalTrustRealVnd,
    );
  });

  it('clamps horizon strictly inside 10–30 years and builds exact Year 0..N trajectory series', () => {
    const shortRes = simulateEstateTransfer({ ...DEFAULT_ESTATE_TRANSFER_INPUT, horizonYears: 4 });
    expect(shortRes.input.horizonYears).toBe(10);
    expect(shortRes.series.length).toBe(11);
    expect(shortRes.series[0].year).toBe(0);
    expect(shortRes.series[10].year).toBe(10);

    const longRes = simulateEstateTransfer({ ...DEFAULT_ESTATE_TRANSFER_INPUT, horizonYears: 45 });
    expect(longRes.input.horizonYears).toBe(30);
    expect(longRes.series.length).toBe(31);
    expect(longRes.finalTrustRealVnd).toBeGreaterThan(shortRes.finalTrustRealVnd);
  });

  it('accurately blends invested sleeve return with sovereign liquid reserve yield', () => {
    const res = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      annualReturnPct: 10.0,
      liquidityReservePct: 20,
    });
    const expectedBlended = 0.8 * 10.0 + 0.2 * LIQUID_RESERVE_YIELD_PCT;
    expect(res.blendedGrossReturnPct).toBeCloseTo(expectedBlended, 2);
  });

  it('increases dividend tax-deferral advantage of the Family Trust when dividend yield rises', () => {
    const lowDiv = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      dividendYieldPct: 0.5,
    });
    const highDiv = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      dividendYieldPct: 5.0,
    });
    expect(highDiv.trustNetNominalReturnPct - highDiv.directNetNominalReturnPct).toBeGreaterThan(
      lowDiv.trustNetNominalReturnPct - lowDiv.directNetNominalReturnPct,
    );
    expect(highDiv.netRealWealthPreservedVnd).toBeGreaterThan(lowDiv.netRealWealthPreservedVnd);
  });

  it('accumulates positive cumulative real family distributions across the horizon when distribution rate > 0', () => {
    const withDist = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      annualDistributionRatePct: 2.5,
    });
    const noDist = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      annualDistributionRatePct: 0,
    });
    expect(withDist.cumulativeTrustDistributionsRealVnd).toBeGreaterThan(5_000_000_000);
    expect(noDist.cumulativeTrustDistributionsRealVnd).toBe(0);
    expect(noDist.finalTrustRealVnd).toBeGreaterThan(withDist.finalTrustRealVnd);
  });

  it('scales estate outputs linearly when AUM doubles', () => {
    const base = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      estateAumVnd: 20_000_000_000,
    });
    const doubled = simulateEstateTransfer({
      ...DEFAULT_ESTATE_TRANSFER_INPUT,
      estateAumVnd: 40_000_000_000,
    });
    expect(doubled.finalTrustRealVnd).toBeCloseTo(base.finalTrustRealVnd * 2, -2);
    expect(doubled.netRealWealthPreservedVnd).toBeCloseTo(base.netRealWealthPreservedVnd * 2, -2);
    expect(doubled.liquidityCoverageRatio).toBe(base.liquidityCoverageRatio);
  });

  it('is strictly deterministic across repeated invocations', () => {
    const runA = simulateEstateTransfer(DEFAULT_ESTATE_TRANSFER_INPUT);
    const runB = simulateEstateTransfer(DEFAULT_ESTATE_TRANSFER_INPUT);
    expect(runA).toEqual(runB);
  });

  it('generates UTF-8 BOM Markdown Private Mandate Dossier in Vietnamese and VND', () => {
    const res = simulateEstateTransfer(DEFAULT_ESTATE_TRANSFER_INPUT);
    const md = buildEstateMandateMarkdown(res, 'VND', 'vi');
    expect(md.charCodeAt(0)).toBe(0xfeff);
    expect(md).toContain('ZENITH WEALTH v4.0');
    expect(md).toContain('Người Thừa Kế 1');
    expect(md).toContain('Quỹ Thiện Nguyện Gia Tộc');
    expect(md).toContain('0325456574');
  });

  it('generates UTF-8 BOM Markdown Private Mandate Dossier in English and USD', () => {
    const res = simulateEstateTransfer(DEFAULT_ESTATE_TRANSFER_INPUT);
    const md = buildEstateMandateMarkdown(res, 'USD', 'en');
    expect(md.charCodeAt(0)).toBe(0xfeff);
    expect(md).toContain('GENERATIONAL ESTATE TRANSFER & FAMILY TRUST MANDATE');
    expect(md).toContain('Heir I (G2 Primary)');
    expect(md).toContain('Philanthropic Family Endowment');
    expect(md).toContain('$');
  });

  it('clamps extreme out-of-range inputs cleanly without NaN or negative corpus', () => {
    const extreme = simulateEstateTransfer({
      estateAumVnd: 100,
      heirsCount: 4,
      heirSharesPct: [-5, 999, 0, 0],
      philanthropyPct: 99,
      horizonYears: 100,
      annualReturnPct: -50,
      dividendYieldPct: 90,
      annualInflationPct: 50,
      liquidityReservePct: 95,
      directTransferFeePct: 99,
      marketImpactSlippagePct: 99,
      trustSetupFeePct: 99,
      trustAnnualAdminBps: 9999,
      annualDistributionRatePct: 99,
    });
    expect(Number.isFinite(extreme.finalTrustRealVnd)).toBe(true);
    expect(extreme.finalTrustRealVnd).toBeGreaterThanOrEqual(0);
    expect(extreme.finalDirectRealVnd).toBeGreaterThanOrEqual(0);
    expect(extreme.normalizedPhilanthropyPct).toBe(20);
    expect(
      extreme.normalizedHeirSharesPct.reduce((a, b) => a + b, 0) + extreme.normalizedPhilanthropyPct,
    ).toBe(100);
  });
});
