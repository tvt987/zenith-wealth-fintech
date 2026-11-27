import type {
  AssetClassId,
  AssetShockAttribution,
  CrisisRegimeId,
  CrisisRegimeSpec,
  CrisisReplayPoint,
  CrisisSimulationResult,
  ResilienceGrade,
  StressTestSuiteResult,
  WeightMap,
} from '../types/wealth';
import { ASSET_CLASSES, analyzePortfolio, normalizeWeights } from './portfolio';

export const REPLAY_HORIZON_MONTHS = 36;

export const CRISIS_REGIMES: readonly CrisisRegimeSpec[] = [
  {
    id: 'gfc-2008',
    code: 'GFC-2008',
    period: '2008 – 2009',
    name: {
      vi: 'Khủng Hoảng Tài Chính Toàn Cầu 2008',
      en: '2008 Global Financial Crisis',
    },
    summary: {
      vi: 'Sụp đổ tín dụng toàn cầu: cổ phiếu mất >50%, dòng tiền trú ẩn mạnh vào vàng & trái phiếu chính phủ.',
      en: 'Global systemic credit freeze: equities drop >50% while sovereign bonds & gold act as crisis ballast.',
    },
    troughMonth: 16,
    recoveryVelocityMultiplier: 1.15,
    shocks: {
      'equity-etf': -52.0,
      'tech-ai': -48.0,
      'vn-bonds': 4.5,
      'gold-commodities': 14.0,
      'cash-reserve': 5.2,
    },
  },
  {
    id: 'covid-2020',
    code: 'COVID-2020',
    period: 'Q1 – Q4 2020',
    name: {
      vi: 'Cú Sốc Thanh Khoản COVID-19 2020',
      en: '2020 COVID Shock',
    },
    summary: {
      vi: 'Bán tháo chớp nhoáng 6 tuần toàn cầu (-34% VN30/S&P), phục hồi chữ V siêu nhanh nhờ nới lỏng tiền tệ.',
      en: 'Flash global liquidity panic (-34% equities in 2 months) followed by rapid V-shaped policy rebound.',
    },
    troughMonth: 2,
    recoveryVelocityMultiplier: 1.9,
    shocks: {
      'equity-etf': -34.0,
      'tech-ai': -27.0,
      'vn-bonds': -2.5,
      'gold-commodities': 8.5,
      'cash-reserve': 1.2,
    },
  },
  {
    id: 'vn-bear-2022',
    code: 'VN-BEAR-22',
    period: '2022 – 2023',
    name: {
      vi: 'Thị Trường Gấu VN-Index 2022 (-33%)',
      en: '2022 VN-Index Bear (-33%)',
    },
    summary: {
      vi: 'Thắt chặt tín dụng nội địa, thanh khoản trái phiếu doanh nghiệp căng thẳng, VN-Index giảm -33%, tiền gửi & vàng bảo vệ vốn.',
      en: 'Domestic credit tightening & corporate bond liquidity crunch; VN-Index falls -33% while SJC gold & VND cash hold firm.',
    },
    troughMonth: 10,
    recoveryVelocityMultiplier: 1.05,
    shocks: {
      'equity-etf': -33.0,
      'tech-ai': -34.5,
      'vn-bonds': -11.5,
      'gold-commodities': 6.2,
      'cash-reserve': 6.5,
    },
  },
  {
    id: 'rate-spike-400bps',
    code: 'RATE+400BPS',
    period: 'Macro Shock',
    name: {
      vi: 'Lạm Phát Cao & Sốc Lãi Suất (+400bps)',
      en: 'High Inflation / Rate Spike (+400bps)',
    },
    summary: {
      vi: 'Cổ phiếu tăng trưởng & trái phiếu kỳ hạn dài đồng loạt bị định giá lại khi lãi suất tăng sốc +400bps; vàng & tiền mặt hưởng lợi.',
      en: 'Simultaneous equity multiple compression & bond duration drawdown (-16.5%); gold & floating high-yield cash hedge real capital.',
    },
    troughMonth: 12,
    recoveryVelocityMultiplier: 0.95,
    shocks: {
      'equity-etf': -24.0,
      'tech-ai': -36.0,
      'vn-bonds': -16.5,
      'gold-commodities': 11.0,
      'cash-reserve': 7.8,
    },
  },
] as const;

export function classifyResilienceGrade(score: number): ResilienceGrade {
  if (score >= 80) return 'FORTRESS';
  if (score >= 62) return 'RESILIENT';
  if (score >= 42) return 'MODERATE';
  return 'FRAGILE';
}

function computeRecoveryMonths(
  maxDrawdownPct: number,
  expectedAnnualReturnPct: number,
  velocityMultiplier: number,
): number {
  if (maxDrawdownPct >= -0.05) return 0;
  const troughFraction = Math.max(0.15, 1 + maxDrawdownPct / 100);
  const requiredGain = 1 / troughFraction - 1;
  const effectiveAnnualRate = Math.max(
    0.045,
    (expectedAnnualReturnPct / 100) * velocityMultiplier,
  );
  const monthlyRate = Math.pow(1 + effectiveAnnualRate, 1 / 12) - 1;
  const rawMonths = Math.log(1 + requiredGain) / Math.log(1 + monthlyRate);
  return Math.max(1, Math.min(72, Math.round(rawMonths)));
}

function buildIndexedCrisisCurve(
  impactPct: number,
  troughMonth: number,
  recoveryMonths: number,
  annualRecoveryPct: number,
): number[] {
  const path: number[] = [];
  const troughLevel = Math.max(15, 100 * (1 + impactPct / 100));
  const postMonthlyGrowth = Math.pow(1 + Math.max(0.04, annualRecoveryPct / 100), 1 / 12);

  for (let m = 0; m <= REPLAY_HORIZON_MONTHS; m += 1) {
    if (m === 0) {
      path.push(100);
      continue;
    }

    if (impactPct >= 0) {
      // Defensive portfolio stays net-positive throughout crisis window
      const progress = Math.min(1, m / Math.max(1, troughMonth));
      const smooth = 1 - Math.pow(1 - progress, 1.5);
      const level =
        m <= troughMonth
          ? 100 + impactPct * smooth
          : (100 + impactPct) * Math.pow(postMonthlyGrowth, m - troughMonth);
      path.push(Number(level.toFixed(2)));
      continue;
    }

    if (m <= troughMonth) {
      const progress = m / Math.max(1, troughMonth);
      // Realistic crisis path: sharp drawdown acceleration with mild mid-crash bear bounce
      const baseDrop = Math.pow(progress, 1.25);
      const bearBounce =
        troughMonth >= 6 ? Math.sin(progress * Math.PI * 2) * 0.06 * (1 - progress) : 0;
      const frac = Math.min(1, Math.max(0, baseDrop - bearBounce));
      const level = 100 - (100 - troughLevel) * frac;
      path.push(Number(level.toFixed(2)));
    } else if (recoveryMonths > 0 && m <= troughMonth + recoveryMonths) {
      const recProgress = (m - troughMonth) / recoveryMonths;
      // Convex geometric recovery back to 100
      const level = troughLevel * Math.pow(100 / troughLevel, Math.pow(recProgress, 0.92));
      path.push(Number(level.toFixed(2)));
    } else {
      const extraMonths = m - (troughMonth + recoveryMonths);
      const level = 100 * Math.pow(postMonthlyGrowth, extraMonths);
      path.push(Number(level.toFixed(2)));
    }
  }
  return path;
}

/**
 * Simulates a single historical crisis regime on the user's live multi-asset portfolio,
 * producing exact peak-to-trough drawdown, recovery months, 36-month SVG replay path
 * (Portfolio vs 100% Equity Benchmark vs Max Sharpe), asset attribution, and
 * Cash Buffer Resilience Score (0-100).
 */
export function simulateCrisisRegime(
  regime: CrisisRegimeSpec,
  rawWeights: WeightMap,
  portfolioValueVnd: number,
  monthlyExpenseVnd: number,
  maxSharpeWeights?: WeightMap,
): CrisisSimulationResult {
  const weights = normalizeWeights(rawWeights);
  const safeValueVnd = Math.max(0, Math.round(portfolioValueVnd));
  const safeMonthlyExpense = Math.max(1_000_000, Math.round(monthlyExpenseVnd));
  const portfolioMetrics = analyzePortfolio(weights);

  let portfolioImpactPct = 0;
  const assetAttribution: AssetShockAttribution[] = ASSET_CLASSES.map((asset) => {
    const w = weights[asset.id];
    const shock = regime.shocks[asset.id];
    const contributionPct = (w / 100) * shock;
    portfolioImpactPct += contributionPct;
    return {
      assetId: asset.id,
      ticker: asset.ticker,
      name: asset.name,
      color: asset.color,
      weightPct: w,
      regimeShockPct: shock,
      contributionPct: Number(contributionPct.toFixed(2)),
      contributionVnd: Math.round(safeValueVnd * (contributionPct / 100)),
    };
  });

  portfolioImpactPct = Number(portfolioImpactPct.toFixed(2));
  const maxDrawdownPct = Number(Math.min(0, portfolioImpactPct).toFixed(2));
  const benchmarkDrawdownPct = Number(Math.min(0, regime.shocks['equity-etf']).toFixed(2));
  const drawdownProtectedPct = Number((maxDrawdownPct - benchmarkDrawdownPct).toFixed(2));

  // Optional Max Sharpe comparison in the same crisis regime
  const refSharpeWeights = maxSharpeWeights ? normalizeWeights(maxSharpeWeights) : weights;
  const refSharpeMetrics = analyzePortfolio(refSharpeWeights);
  const maxSharpeImpactPct = ASSET_CLASSES.reduce(
    (acc, asset) => acc + (refSharpeWeights[asset.id] / 100) * regime.shocks[asset.id],
    0,
  );
  const maxSharpeDrawdownPct = Number(Math.min(0, maxSharpeImpactPct).toFixed(2));

  const estimatedLossVnd = Math.round(safeValueVnd * (maxDrawdownPct / 100));
  const troughValueVnd = Math.max(0, safeValueVnd + estimatedLossVnd);

  const recoveryMonths = computeRecoveryMonths(
    maxDrawdownPct,
    portfolioMetrics.expectedReturnPct,
    regime.recoveryVelocityMultiplier,
  );
  const benchmarkRecoveryMonths = computeRecoveryMonths(
    benchmarkDrawdownPct,
    11.4,
    regime.recoveryVelocityMultiplier,
  );
  const maxSharpeRecoveryMonths = computeRecoveryMonths(
    maxSharpeDrawdownPct,
    refSharpeMetrics.expectedReturnPct,
    regime.recoveryVelocityMultiplier,
  );

  // Defensive cash + gold + crisis-resilient bonds buffer
  const cashAndGoldWeightPct = weights['cash-reserve'] + weights['gold-commodities'];
  const resilientBondFactor = regime.shocks['vn-bonds'] >= 0 ? 0.5 : 0.15;
  const defensiveBufferWeightPct = Number(
    (cashAndGoldWeightPct + weights['vn-bonds'] * resilientBondFactor).toFixed(1),
  );
  const defensiveBufferVnd = Math.round(safeValueVnd * (cashAndGoldWeightPct / 100));
  const expenseRunwayMonths = Math.min(120, Math.round(defensiveBufferVnd / safeMonthlyExpense));

  // Composite Cash Buffer Resilience Score (0 - 100)
  // 1) Drawdown Containment (0..55): 0% DD -> 55 pts, -50% DD -> 0 pts
  const drawdownScore = Math.max(0, Math.min(55, 55 * (1 - Math.abs(maxDrawdownPct) / 50)));
  // 2) Liquidity Runway Coverage vs Recovery Duration (0..30): can fund living expenses during recovery without forced selling
  const targetRunway = Math.max(6, recoveryMonths);
  const runwayScore = Math.max(
    0,
    Math.min(30, 30 * Math.min(1, expenseRunwayMonths / targetRunway)),
  );
  // 3) Defensive Asset Ratio (0..15): >= 30% defensive weight earns full 15 pts
  const defensiveScore = Math.max(0, Math.min(15, 15 * Math.min(1, defensiveBufferWeightPct / 30)));
  const cashBufferResilienceScore = Math.round(drawdownScore + runwayScore + defensiveScore);
  const resilienceGrade = classifyResilienceGrade(cashBufferResilienceScore);

  const portfolioCurve = buildIndexedCrisisCurve(
    portfolioImpactPct,
    regime.troughMonth,
    recoveryMonths,
    portfolioMetrics.expectedReturnPct,
  );
  const benchmarkCurve = buildIndexedCrisisCurve(
    regime.shocks['equity-etf'],
    regime.troughMonth,
    benchmarkRecoveryMonths,
    11.4,
  );
  const maxSharpeCurve = buildIndexedCrisisCurve(
    maxSharpeImpactPct,
    regime.troughMonth,
    maxSharpeRecoveryMonths,
    refSharpeMetrics.expectedReturnPct,
  );

  const monthlyPath: CrisisReplayPoint[] = portfolioCurve.map((val, month) => ({
    month,
    portfolioIndex: val,
    benchmarkIndex: benchmarkCurve[month],
    maxSharpeIndex: maxSharpeCurve[month],
    portfolioDrawdownPct: Number(Math.min(0, val - 100).toFixed(2)),
  }));

  return {
    regime,
    portfolioImpactPct,
    maxDrawdownPct,
    benchmarkDrawdownPct,
    maxSharpeDrawdownPct,
    drawdownProtectedPct,
    estimatedLossVnd,
    troughValueVnd,
    recoveryMonths,
    benchmarkRecoveryMonths,
    defensiveBufferVnd,
    defensiveBufferWeightPct,
    expenseRunwayMonths,
    cashBufferResilienceScore,
    resilienceGrade,
    monthlyPath,
    assetAttribution,
  };
}

/**
 * Runs all 4 historical crisis regimes and aggregates portfolio-wide resilience metrics.
 */
export function runHistoricalStressTestSuite(
  weights: WeightMap,
  portfolioValueVnd: number,
  monthlyExpenseVnd: number,
  maxSharpeWeights?: WeightMap,
): StressTestSuiteResult {
  const regimes = CRISIS_REGIMES.map((spec) =>
    simulateCrisisRegime(spec, weights, portfolioValueVnd, monthlyExpenseVnd, maxSharpeWeights),
  );

  const avgScore = Math.round(
    regimes.reduce((acc, r) => acc + r.cashBufferResilienceScore, 0) / regimes.length,
  );

  let worst = regimes[0];
  let bestProtected = regimes[0];
  for (const r of regimes) {
    if (r.maxDrawdownPct < worst.maxDrawdownPct) {
      worst = r;
    }
    if (r.drawdownProtectedPct > bestProtected.drawdownProtectedPct) {
      bestProtected = r;
    }
  }

  return {
    regimes,
    averageResilienceScore: avgScore,
    overallGrade: classifyResilienceGrade(avgScore),
    worstRegimeId: worst.regime.id as CrisisRegimeId,
    bestProtectedRegimeId: bestProtected.regime.id as CrisisRegimeId,
  };
}

/**
 * Builds a crisis-defensive hedged allocation by shifting +10% from highest-beta equity
 * into SJC Gold (+5%) and High-Yield Cash Reserve (+5%).
 */
export function buildDefensiveHedgeWeights(current: WeightMap): WeightMap {
  const norm = normalizeWeights(current);
  const next: WeightMap = { ...norm };
  const shiftFrom: AssetClassId[] = ['tech-ai', 'equity-etf'];
  let pool = 0;

  for (const id of shiftFrom) {
    const take = Math.min(next[id], 10 - pool);
    next[id] -= take;
    pool += take;
    if (pool >= 10) break;
  }

  const goldAdd = Math.floor(pool / 2);
  const cashAdd = pool - goldAdd;
  next['gold-commodities'] += goldAdd;
  next['cash-reserve'] += cashAdd;
  return normalizeWeights(next);
}
