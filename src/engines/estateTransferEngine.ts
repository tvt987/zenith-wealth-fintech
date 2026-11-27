import type {
  Currency,
  EstateHeirAllocation,
  EstateHeirCount,
  EstateLiquidityGrade,
  EstateTransferInput,
  EstateTransferResult,
  EstateYearlyPoint,
  Locale,
  LocalizedText,
  PhilanthropyEndowmentResult,
} from '../types/wealth';
import { formatCompactCurrency, formatCurrency, formatPercent } from './format';
import { BASE_CALENDAR_YEAR } from './wealthEngine';

export const LIQUID_RESERVE_YIELD_PCT = 5.1;
export const VN_DIVIDEND_PIT_RATE = 0.05;
export const DIRECT_FRAGMENTATION_DRAG_RATE = 0.0055;

export const HEIR_COLORS: readonly string[] = [
  '#0B3D2E', // Sovereign Private-Bank Forest Emerald
  '#0F5E72', // Alpine Slate Teal
  '#A67C2E', // Burnished Champagne Gold
  '#5B4399', // Editorial Royal Indigo
];

export const PHILANTHROPY_COLOR = '#2E7D63';

export const HEIR_LABELS: readonly LocalizedText[] = [
  { vi: 'Người Thừa Kế 1 (G2 Trưởng)', en: 'Heir I (G2 Primary)' },
  { vi: 'Người Thừa Kế 2 (G2 Thứ)', en: 'Heir II (G2 Secondary)' },
  { vi: 'Người Thừa Kế 3 (Thế Hệ G3)', en: 'Heir III (G3 Legacy)' },
  { vi: 'Người Thừa Kế 4 (Nhánh Gia Tộc)', en: 'Heir IV (Family Branch)' },
];

export const DEFAULT_ESTATE_TRANSFER_INPUT: EstateTransferInput = {
  estateAumVnd: 21_400_000_000,
  heirsCount: 3,
  heirSharesPct: [35, 30, 25],
  philanthropyPct: 10,
  horizonYears: 25,
  annualReturnPct: 9.4,
  dividendYieldPct: 2.8,
  annualInflationPct: 3.8,
  liquidityReservePct: 15,
  directTransferFeePct: 6.5,
  marketImpactSlippagePct: 3.2,
  trustSetupFeePct: 1.2,
  trustAnnualAdminBps: 45,
  annualDistributionRatePct: 2.0,
};

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function clampHeirCount(count: number): EstateHeirCount {
  if (count <= 2) return 2;
  if (count >= 4) return 4;
  return 3;
}

/**
 * Normalizes multi-heir allocation shares + philanthropic endowment so that
 * sum(heirSharesPct) + philanthropyPct === 100 strictly in non-negative integers.
 */
export function normalizeEstateAllocation(
  heirsCountRaw: number,
  rawHeirShares: readonly number[],
  philanthropyPctRaw: number,
  pinnedIndex?: number,
  pinnedValue?: number,
): { heirSharesPct: number[]; philanthropyPct: number } {
  const heirsCount = clampHeirCount(heirsCountRaw);
  const philanthropyPct = Math.round(clamp(philanthropyPctRaw, 0, 20));
  const heirPool = 100 - philanthropyPct;

  const base: number[] = [];
  for (let i = 0; i < heirsCount; i += 1) {
    const val = rawHeirShares[i];
    base.push(Number.isFinite(val) && val >= 0 ? val : Math.floor(heirPool / heirsCount));
  }

  if (pinnedIndex !== undefined && pinnedIndex >= 0 && pinnedIndex < heirsCount && pinnedValue !== undefined) {
    const clampedPin = Math.round(clamp(pinnedValue, 0, heirPool));
    const remainingPool = heirPool - clampedPin;
    const otherIndices = base.map((_, idx) => idx).filter((idx) => idx !== pinnedIndex);
    const otherSum = otherIndices.reduce((acc, idx) => acc + base[idx], 0);

    const out = new Array<number>(heirsCount).fill(0);
    out[pinnedIndex] = clampedPin;

    if (otherSum <= 0) {
      const equalEach = Math.floor(remainingPool / otherIndices.length);
      otherIndices.forEach((idx, pos) => {
        out[idx] = equalEach + (pos === 0 ? remainingPool - equalEach * otherIndices.length : 0);
      });
    } else {
      let assigned = 0;
      otherIndices.forEach((idx) => {
        const scaled = Math.round((base[idx] / otherSum) * remainingPool);
        out[idx] = Math.max(0, scaled);
        assigned += out[idx];
      });
      const residual = remainingPool - assigned;
      if (residual !== 0) {
        const anchorIdx = otherIndices.reduce(
          (best, idx) => (out[idx] > out[best] ? idx : best),
          otherIndices[0],
        );
        out[anchorIdx] = Math.max(0, out[anchorIdx] + residual);
      }
    }

    // Final safety guarantee
    const finalDiff = heirPool - out.reduce((a, b) => a + b, 0);
    if (finalDiff !== 0) {
      const fallback = otherIndices[0] ?? pinnedIndex;
      out[fallback] = Math.max(0, out[fallback] + finalDiff);
    }
    return { heirSharesPct: out, philanthropyPct };
  }

  const rawSum = base.reduce((acc, v) => acc + v, 0);
  if (rawSum <= 0) {
    return {
      heirSharesPct: createEqualHeirShares(heirsCount, philanthropyPct),
      philanthropyPct,
    };
  }

  const scaled = base.map((v) => Math.max(0, Math.round((v / rawSum) * heirPool)));
  const diff = heirPool - scaled.reduce((acc, v) => acc + v, 0);
  if (diff !== 0) {
    let anchorIdx = 0;
    for (let i = 1; i < heirsCount; i += 1) {
      if (scaled[i] > scaled[anchorIdx]) anchorIdx = i;
    }
    scaled[anchorIdx] = Math.max(0, scaled[anchorIdx] + diff);
  }

  return { heirSharesPct: scaled, philanthropyPct };
}

export function createEqualHeirShares(heirsCount: EstateHeirCount, philanthropyPct: number): number[] {
  const cleanPhil = Math.round(clamp(philanthropyPct, 0, 20));
  const pool = 100 - cleanPhil;
  const base = Math.floor(pool / heirsCount);
  const remainder = pool - base * heirsCount;
  return Array.from({ length: heirsCount }, (_, idx) => base + (idx < remainder ? 1 : 0));
}

export function createLegacyTieredShares(heirsCount: EstateHeirCount, philanthropyPct: number): number[] {
  const templates: Record<EstateHeirCount, number[]> = {
    2: [55, 45],
    3: [40, 33, 27],
    4: [34, 26, 22, 18],
  };
  return normalizeEstateAllocation(heirsCount, templates[heirsCount], philanthropyPct).heirSharesPct;
}

export function classifyEstateLiquidityGrade(coverageRatio: number): EstateLiquidityGrade {
  if (coverageRatio >= 1.5) return 'SOVEREIGN';
  if (coverageRatio >= 1.15) return 'ADEQUATE';
  if (coverageRatio >= 0.85) return 'TIGHT';
  return 'ILLIQUID_RISK';
}

/**
 * Deterministic multi-generational estate transfer, family holding / trust vehicle,
 * inflation erosion, dividend reinvestment, and liquidity coverage simulator.
 */
export function simulateEstateTransfer(rawInput: EstateTransferInput): EstateTransferResult {
  const heirsCount = clampHeirCount(rawInput.heirsCount);
  const estateAumVnd = Math.round(clamp(rawInput.estateAumVnd, 1_000_000_000, 5_000_000_000_000));
  const horizonYears = Math.round(clamp(rawInput.horizonYears, 10, 30));
  const annualReturnPct = clamp(rawInput.annualReturnPct, 4.0, 15.0);
  const dividendYieldPct = clamp(rawInput.dividendYieldPct, 0.0, 6.0);
  const annualInflationPct = clamp(rawInput.annualInflationPct, 0.0, 10.0);
  const liquidityReservePct = clamp(rawInput.liquidityReservePct, 5.0, 35.0);
  const directTransferFeePct = clamp(rawInput.directTransferFeePct, 0.5, 15.0);
  const marketImpactSlippagePct = clamp(rawInput.marketImpactSlippagePct, 0.0, 10.0);
  const trustSetupFeePct = clamp(rawInput.trustSetupFeePct, 0.1, 4.0);
  const trustAnnualAdminBps = Math.round(clamp(rawInput.trustAnnualAdminBps, 10, 200));
  const annualDistributionRatePct = clamp(rawInput.annualDistributionRatePct, 0.0, 5.0);

  const { heirSharesPct, philanthropyPct } = normalizeEstateAllocation(
    heirsCount,
    rawInput.heirSharesPct,
    rawInput.philanthropyPct,
  );

  const cleanInput: EstateTransferInput = {
    estateAumVnd,
    heirsCount,
    heirSharesPct,
    philanthropyPct,
    horizonYears,
    annualReturnPct,
    dividendYieldPct,
    annualInflationPct,
    liquidityReservePct,
    directTransferFeePct,
    marketImpactSlippagePct,
    trustSetupFeePct,
    trustAnnualAdminBps,
    annualDistributionRatePct,
  };

  // Year 0 Transition Friction: Direct Liquidation vs Structured Family Trust
  const liquidWeight = liquidityReservePct / 100;
  const investedWeight = 1 - liquidWeight;

  const directTransferFeeVnd = Math.round(estateAumVnd * (directTransferFeePct / 100));
  // Liquid reserve insulates against forced fire-sale market impact; illiquid assets incur slippage
  const directMarketImpactVnd = Math.round(
    estateAumVnd * investedWeight * (marketImpactSlippagePct / 100),
  );
  const directUpfrontFrictionVnd = directTransferFeeVnd + directMarketImpactVnd;
  const directStartCorpusVnd = Math.max(0, estateAumVnd - directUpfrontFrictionVnd);

  const trustSetupFeeVnd = Math.round(estateAumVnd * (trustSetupFeePct / 100));
  const trustStartCorpusVnd = Math.max(0, estateAumVnd - trustSetupFeeVnd);
  const upfrontFeeSavingsVnd = directUpfrontFrictionVnd - trustSetupFeeVnd;

  // Liquidity Coverage Ratio: Immediate liquid reserve vs (statutory fees + 24 months transition stipend)
  const immediateLiquidityReserveVnd = Math.round(estateAumVnd * liquidWeight);
  const twoYearTransitionStipendVnd = Math.round(
    estateAumVnd * (annualDistributionRatePct / 100) * 2,
  );
  const requiredTransitionLiquidityVnd = Math.max(
    1,
    directTransferFeeVnd + twoYearTransitionStipendVnd,
  );
  const liquidityCoverageRatio = Number(
    (immediateLiquidityReserveVnd / requiredTransitionLiquidityVnd).toFixed(2),
  );
  const liquidityGrade = classifyEstateLiquidityGrade(liquidityCoverageRatio);

  // Annual Nominal Compounding Rates
  const blendedGrossReturn =
    investedWeight * (annualReturnPct / 100) + liquidWeight * (LIQUID_RESERVE_YIELD_PCT / 100);
  const divPitDrag = (dividendYieldPct / 100) * VN_DIVIDEND_PIT_RATE;
  const distRate = annualDistributionRatePct / 100;
  const trustAdminRate = trustAnnualAdminBps / 10_000;

  // Direct accounts suffer 5% VN dividend PIT + 55 bps retail fragmentation drag
  const directNetNominalRate = blendedGrossReturn - divPitDrag - DIRECT_FRAGMENTATION_DRAG_RATE - distRate;
  // Structured Family Holding / Trust compounds dividends tax-deferred with institutional governance fee
  const trustNetNominalRate = blendedGrossReturn - trustAdminRate - distRate;

  const inflRate = annualInflationPct / 100;
  const series: EstateYearlyPoint[] = [];

  let directNominal = directStartCorpusVnd;
  let trustNominal = trustStartCorpusVnd;
  let cumulativeTrustDistributionsReal = 0;

  for (let year = 0; year <= horizonYears; year += 1) {
    const inflFactor = Math.pow(1 + inflRate, year);
    if (year > 0) {
      const annualTrustDistNominal = trustNominal * distRate;
      cumulativeTrustDistributionsReal += annualTrustDistNominal / inflFactor;

      directNominal = Math.max(0, directNominal * (1 + directNetNominalRate));
      trustNominal = Math.max(0, trustNominal * (1 + trustNetNominalRate));
    }

    const directReal = directNominal / inflFactor;
    const trustReal = trustNominal / inflFactor;

    series.push({
      year,
      calendarYear: BASE_CALENDAR_YEAR + year,
      directNominalVnd: Math.round(directNominal),
      directRealVnd: Math.round(directReal),
      trustNominalVnd: Math.round(trustNominal),
      trustRealVnd: Math.round(trustReal),
      realAdvantageVnd: Math.round(trustReal - directReal),
      inflationErosionVnd: Math.round(Math.max(0, trustNominal - trustReal)),
      cumulativeTrustDistributionsRealVnd: Math.round(cumulativeTrustDistributionsReal),
    });
  }

  const finalPoint = series[series.length - 1];
  const finalDirectNominalVnd = finalPoint.directNominalVnd;
  const finalDirectRealVnd = finalPoint.directRealVnd;
  const finalTrustNominalVnd = finalPoint.trustNominalVnd;
  const finalTrustRealVnd = finalPoint.trustRealVnd;
  const netRealWealthPreservedVnd = finalTrustRealVnd - finalDirectRealVnd;
  const netRealWealthUpliftPct =
    finalDirectRealVnd > 0
      ? Number(((netRealWealthPreservedVnd / finalDirectRealVnd) * 100).toFixed(2))
      : 0;
  const totalInflationErosionVnd = finalPoint.inflationErosionVnd;

  // Allocate final real wealth across heirs + philanthropy with exact integer reconciliation
  const heirs: EstateHeirAllocation[] = heirSharesPct.map((sharePct, idx) => {
    const frac = sharePct / 100;
    const initialAllocationVnd = Math.round(estateAumVnd * frac);
    const directFinalReal = Math.round(finalDirectRealVnd * frac);
    const trustFinalReal = Math.round(finalTrustRealVnd * frac);
    return {
      index: idx,
      id: `heir-${idx + 1}`,
      label: HEIR_LABELS[idx] ?? { vi: `Người Thừa Kế ${idx + 1}`, en: `Heir ${idx + 1}` },
      sharePct,
      color: HEIR_COLORS[idx % HEIR_COLORS.length],
      initialAllocationVnd,
      directFinalRealVnd: directFinalReal,
      trustFinalRealVnd: trustFinalReal,
      trustAdvantageRealVnd: trustFinalReal - directFinalReal,
      annualRealStipendVnd: Math.round(trustFinalReal * distRate),
    };
  });

  const philFrac = philanthropyPct / 100;
  const philanthropy: PhilanthropyEndowmentResult = {
    sharePct: philanthropyPct,
    color: PHILANTHROPY_COLOR,
    initialAllocationVnd: Math.round(estateAumVnd * philFrac),
    directFinalRealVnd: Math.round(finalDirectRealVnd * philFrac),
    trustFinalRealVnd: Math.round(finalTrustRealVnd * philFrac),
    trustAdvantageRealVnd:
      Math.round(finalTrustRealVnd * philFrac) - Math.round(finalDirectRealVnd * philFrac),
    annualRealGrantVnd: Math.round(finalTrustRealVnd * philFrac * distRate),
  };

  // Reconcile rounding residual on Heir 1 so sum(heirs) + philanthropy === total exactly
  if (heirs.length > 0) {
    const sumTrust =
      heirs.reduce((acc, h) => acc + h.trustFinalRealVnd, 0) + philanthropy.trustFinalRealVnd;
    const sumDirect =
      heirs.reduce((acc, h) => acc + h.directFinalRealVnd, 0) + philanthropy.directFinalRealVnd;
    const sumInit =
      heirs.reduce((acc, h) => acc + h.initialAllocationVnd, 0) + philanthropy.initialAllocationVnd;

    heirs[0].trustFinalRealVnd += finalTrustRealVnd - sumTrust;
    heirs[0].directFinalRealVnd += finalDirectRealVnd - sumDirect;
    heirs[0].trustAdvantageRealVnd = heirs[0].trustFinalRealVnd - heirs[0].directFinalRealVnd;
    heirs[0].initialAllocationVnd += estateAumVnd - sumInit;
  }

  return {
    input: cleanInput,
    normalizedHeirSharesPct: heirSharesPct,
    normalizedPhilanthropyPct: philanthropyPct,
    heirs,
    philanthropy,
    directTransferFeeVnd,
    directMarketImpactVnd,
    directUpfrontFrictionVnd,
    trustSetupFeeVnd,
    upfrontFeeSavingsVnd,
    directStartCorpusVnd,
    trustStartCorpusVnd,
    finalDirectNominalVnd,
    finalDirectRealVnd,
    finalTrustNominalVnd,
    finalTrustRealVnd,
    netRealWealthPreservedVnd,
    netRealWealthUpliftPct,
    totalInflationErosionVnd,
    cumulativeTrustDistributionsRealVnd: finalPoint.cumulativeTrustDistributionsRealVnd,
    immediateLiquidityReserveVnd,
    requiredTransitionLiquidityVnd,
    liquidityCoverageRatio,
    liquidityGrade,
    blendedGrossReturnPct: Number((blendedGrossReturn * 100).toFixed(2)),
    directNetNominalReturnPct: Number((directNetNominalRate * 100).toFixed(2)),
    trustNetNominalReturnPct: Number((trustNetNominalRate * 100).toFixed(2)),
    series,
  };
}

/**
 * Generates a 1-Click Private Mandate Summary (.md with UTF-8 BOM)
 * styled after a Swiss Private Banking Family Office Governance Dossier.
 */
export function buildEstateMandateMarkdown(
  result: EstateTransferResult,
  currency: Currency,
  locale: Locale,
): string {
  const { input } = result;
  const issuedDate = new Date().toISOString().slice(0, 10);
  const fmt = (val: number, signed = false) =>
    formatCurrency(val, currency, locale, { signed });
  const fmtCompact = (val: number, signed = false) =>
    formatCompactCurrency(val, currency, locale, { signed });

  const lines: string[] =
    locale === 'vi'
      ? [
          '# ZENITH WEALTH v4.0 — BẢN ỦY THÁC KẾ THỪA GIA SẢN & QUỸ TÍN THÁC GIA TỘC',
          '',
          `> **Phân loại:** Swiss Private Banking Editorial Mandate · **Ngày lập:** ${issuedDate} · **Đơn vị tiền tệ:** ${currency}`,
          '',
          '## 1. Tóm Tắt Điều Hành (Executive Mandate Summary)',
          '',
          `- **Quy Mô Gia Sản Chuyển Giao (Estate AUM):** ${fmt(input.estateAumVnd)} (${fmtCompact(input.estateAumVnd)})`,
          `- **Cơ Cấu Thụ Hưởng:** ${input.heirsCount} Người Thừa Kế (${100 - result.normalizedPhilanthropyPct}%) + Quỹ Thiện Nguyện Gia Tộc (${result.normalizedPhilanthropyPct}%)`,
          `- **Chân Trời Bảo Toàn Sức Mua:** ${input.horizonYears} năm (${BASE_CALENDAR_YEAR}–${BASE_CALENDAR_YEAR + input.horizonYears}) · Lạm phát giả định ${formatPercent(input.annualInflationPct, 1)}/năm`,
          `- **Tổng Sức Mua Thực Sau ${input.horizonYears} Năm (Family Trust):** ${fmt(result.finalTrustRealVnd)}`,
          `- **Tổng Sức Mua Thực Nếu Thanh Lý Trực Tiếp:** ${fmt(result.finalDirectRealVnd)}`,
          `- **Giá Trị Bảo Toàn Ròng Nhờ Cấu Trúc Trust/Holding:** ${fmt(result.netRealWealthPreservedVnd, true)} (${formatPercent(result.netRealWealthUpliftPct, 2, true)})`,
          `- **Tỷ Lệ Bao Phủ Thanh Khoản (Liquidity Coverage Ratio):** ${result.liquidityCoverageRatio.toFixed(2)}x (${result.liquidityGrade})`,
          '',
          '## 2. So Sánh Cấu Trúc Chuyển Giao (Direct Liquidation vs Structured Family Trust)',
          '',
          '| Chỉ Tiêu Định Lượng | Thanh Lý Trực Tiếp | Family Holding / Trust | Chênh Lệch (Lợi Ích Trust) |',
          '| :--- | ---: | ---: | ---: |',
          `| Chi phí chuyển giao & ma sát Năm 0 | -${fmtCompact(result.directUpfrontFrictionVnd)} | -${fmtCompact(result.trustSetupFeeVnd)} | ${fmtCompact(result.upfrontFeeSavingsVnd, true)} |`,
          `| Vốn ròng khởi điểm tái đầu tư | ${fmtCompact(result.directStartCorpusVnd)} | ${fmtCompact(result.trustStartCorpusVnd)} | ${fmtCompact(result.trustStartCorpusVnd - result.directStartCorpusVnd, true)} |`,
          `| Lợi suất ròng danh nghĩa / năm | ${formatPercent(result.directNetNominalReturnPct, 2)} | ${formatPercent(result.trustNetNominalReturnPct, 2)} | ${formatPercent(result.trustNetNominalReturnPct - result.directNetNominalReturnPct, 2, true)} |`,
          `| Giá trị thực sau ${input.horizonYears} năm | ${fmtCompact(result.finalDirectRealVnd)} | ${fmtCompact(result.finalTrustRealVnd)} | ${fmtCompact(result.netRealWealthPreservedVnd, true)} |`,
          `| Tổng bào mòn lạm phát (${input.horizonYears}N) | — | -${fmtCompact(result.totalInflationErosionVnd)} | Đã chiết khấu về sức mua ${BASE_CALENDAR_YEAR} |`,
          '',
          '## 3. Phân Bổ Từng Người Thừa Kế & Quỹ Thiện Nguyện',
          '',
          `| Đối Tượng Thụ Hưởng | Tỷ Trọng | Phân Bổ Năm 0 | Thực Nhận Y${input.horizonYears} (Trực Tiếp) | Thực Nhận Y${input.horizonYears} (Trust) | Bảo Toàn Thêm |`,
          '| :--- | ---: | ---: | ---: | ---: | ---: |',
          ...result.heirs.map(
            (h) =>
              `| ${h.label.vi} | ${h.sharePct}% | ${fmtCompact(h.initialAllocationVnd)} | ${fmtCompact(h.directFinalRealVnd)} | ${fmtCompact(h.trustFinalRealVnd)} | ${fmtCompact(h.trustAdvantageRealVnd, true)} |`,
          ),
          `| Quỹ Thiện Nguyện Gia Tộc (Endowment) | ${result.philanthropy.sharePct}% | ${fmtCompact(result.philanthropy.initialAllocationVnd)} | ${fmtCompact(result.philanthropy.directFinalRealVnd)} | ${fmtCompact(result.philanthropy.trustFinalRealVnd)} | ${fmtCompact(result.philanthropy.trustAdvantageRealVnd, true)} |`,
          '',
          '## 4. Điều Khoản Quản Trị & Đệm Thanh Khoản',
          '',
          `- Duy trì đệm thanh khoản ${formatPercent(input.liquidityReservePct, 0)} (${fmtCompact(result.immediateLiquidityReserveVnd)}) tại Tín phiếu/MMF để chi trả toàn bộ phí chuyển giao và 24 tháng chi phí chuyển tiếp mà không buộc bán tháo tài sản cốt lõi.`,
          `- Tái đầu tư 100% cổ tức (${formatPercent(input.dividendYieldPct, 1)}/năm) trong cấu trúc Holding/Trust với phí quản trị định chế ${input.trustAnnualAdminBps} bps/năm.`,
          `- Quyết toán ủy thác Private Desk: MBBank (BIN 970422) · STK 0325456574 · TRUONG VAN TINH.`,
        ]
      : [
          '# ZENITH WEALTH v4.0 — GENERATIONAL ESTATE TRANSFER & FAMILY TRUST MANDATE',
          '',
          `> **Classification:** Swiss Private Banking Editorial Mandate · **Issued:** ${issuedDate} · **Currency:** ${currency}`,
          '',
          '## 1. Executive Mandate Summary',
          '',
          `- **Consolidated Estate AUM:** ${fmt(input.estateAumVnd)} (${fmtCompact(input.estateAumVnd)})`,
          `- **Beneficiary Architecture:** ${input.heirsCount} Heirs (${100 - result.normalizedPhilanthropyPct}%) + Philanthropic Endowment (${result.normalizedPhilanthropyPct}%)`,
          `- **Real Purchasing Power Horizon:** ${input.horizonYears} years (${BASE_CALENDAR_YEAR}–${BASE_CALENDAR_YEAR + input.horizonYears}) · Inflation ${formatPercent(input.annualInflationPct, 1)}/yr`,
          `- **Year-${input.horizonYears} Real Estate Value (Family Trust Vehicle):** ${fmt(result.finalTrustRealVnd)}`,
          `- **Year-${input.horizonYears} Real Estate Value (Direct Liquidation):** ${fmt(result.finalDirectRealVnd)}`,
          `- **Net Real Generational Wealth Preserved:** ${fmt(result.netRealWealthPreservedVnd, true)} (${formatPercent(result.netRealWealthUpliftPct, 2, true)})`,
          `- **Estate Liquidity Coverage Ratio:** ${result.liquidityCoverageRatio.toFixed(2)}x (${result.liquidityGrade})`,
          '',
          '## 2. Structural Comparison (Direct Liquidation vs Family Holding / Trust)',
          '',
          '| Quantitative Metric | Direct Liquidation | Family Holding / Trust | Trust Advantage |',
          '| :--- | ---: | ---: | ---: |',
          `| Year-0 transfer fees & market impact | -${fmtCompact(result.directUpfrontFrictionVnd)} | -${fmtCompact(result.trustSetupFeeVnd)} | ${fmtCompact(result.upfrontFeeSavingsVnd, true)} |`,
          `| Net Day-1 compounding corpus | ${fmtCompact(result.directStartCorpusVnd)} | ${fmtCompact(result.trustStartCorpusVnd)} | ${fmtCompact(result.trustStartCorpusVnd - result.directStartCorpusVnd, true)} |`,
          `| Net annual nominal compounding rate | ${formatPercent(result.directNetNominalReturnPct, 2)} | ${formatPercent(result.trustNetNominalReturnPct, 2)} | ${formatPercent(result.trustNetNominalReturnPct - result.directNetNominalReturnPct, 2, true)} |`,
          `| Year-${input.horizonYears} real purchasing power | ${fmtCompact(result.finalDirectRealVnd)} | ${fmtCompact(result.finalTrustRealVnd)} | ${fmtCompact(result.netRealWealthPreservedVnd, true)} |`,
          `| Cumulative inflation erosion (${input.horizonYears}Y) | — | -${fmtCompact(result.totalInflationErosionVnd)} | Discounted to ${BASE_CALENDAR_YEAR} real terms |`,
          '',
          '## 3. Multi-Heir & Philanthropic Endowment Schedule',
          '',
          `| Beneficiary | Share | Day-0 Allocation | Year-${input.horizonYears} Direct (Real) | Year-${input.horizonYears} Trust (Real) | Net Preservation |`,
          '| :--- | ---: | ---: | ---: | ---: | ---: |',
          ...result.heirs.map(
            (h) =>
              `| ${h.label.en} | ${h.sharePct}% | ${fmtCompact(h.initialAllocationVnd)} | ${fmtCompact(h.directFinalRealVnd)} | ${fmtCompact(h.trustFinalRealVnd)} | ${fmtCompact(h.trustAdvantageRealVnd, true)} |`,
          ),
          `| Philanthropic Family Endowment | ${result.philanthropy.sharePct}% | ${fmtCompact(result.philanthropy.initialAllocationVnd)} | ${fmtCompact(result.philanthropy.directFinalRealVnd)} | ${fmtCompact(result.philanthropy.trustFinalRealVnd)} | ${fmtCompact(result.philanthropy.trustAdvantageRealVnd, true)} |`,
          '',
          '## 4. Liquidity Reserve & Governance Clauses',
          '',
          `- Maintain a ${formatPercent(input.liquidityReservePct, 0)} sovereign liquidity sleeve (${fmtCompact(result.immediateLiquidityReserveVnd)}) to cover statutory estate fees plus 24 months of bridge family distributions with zero forced fire-sale.`,
          `- Reinvest 100% of portfolio dividends (${formatPercent(input.dividendYieldPct, 1)}/yr) inside the consolidated Family Holding / Trust vehicle at ${input.trustAnnualAdminBps} bps/yr institutional administration.`,
          `- Private Desk Settlement: MBBank (BIN 970422) · Acct 0325456574 · TRUONG VAN TINH.`,
        ];

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
