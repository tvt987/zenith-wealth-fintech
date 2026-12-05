import type {
  RiskProfileId,
  RiskProfileSpec,
  WealthSimulationInput,
  WealthSimulationResult,
  YearlyPercentilePoint,
} from '../types/wealth';

export const DEFAULT_MONTE_CARLO_SEED = 20261127;
export const DEFAULT_PATHS_COUNT = 200;
export const BASE_CALENDAR_YEAR = 2026;

export const RISK_PROFILES: Record<Exclude<RiskProfileId, 'portfolio'>, RiskProfileSpec> = {
  conservative: {
    id: 'conservative',
    name: { vi: 'Bảo Toàn Vốn', en: 'Conservative' },
    subtitle: { vi: 'Trái phiếu CP · Tiền gửi · Vàng', en: 'Sovereign Bonds · Cash · Gold' },
    expectedReturnPct: 7.2,
    volatilityPct: 6.8,
    tag: 'SHARPE DEFENSIVE',
  },
  balanced: {
    id: 'balanced',
    name: { vi: 'Tăng Trưởng Cân Bằng', en: 'Balanced Growth' },
    subtitle: { vi: 'VN30/S&P 500 · Trái phiếu · Vàng', en: 'VN30/S&P 500 · Bonds · Gold' },
    expectedReturnPct: 10.6,
    volatilityPct: 12.4,
    tag: 'CORE PRIVATE',
  },
  'high-alpha': {
    id: 'high-alpha',
    name: { vi: 'Tăng Trưởng Công Nghệ', en: 'High-Alpha Tech' },
    subtitle: { vi: 'AI/Tech Global · Cổ phiếu tăng trưởng', en: 'Global AI/Tech · Growth Equity' },
    expectedReturnPct: 14.4,
    volatilityPct: 19.8,
    tag: 'MAX COMPOUND',
  },
};

export const DEFAULT_SIMULATION_INPUT: WealthSimulationInput = {
  initialCapitalVnd: 1_200_000_000,
  monthlyContributionVnd: 45_000_000,
  horizonYears: 20,
  annualInflationPct: 3.8,
  safeWithdrawalRatePct: 4.0,
  monthlyRetirementExpenseVnd: 65_000_000,
  riskProfile: 'balanced',
  pathsCount: DEFAULT_PATHS_COUNT,
  seed: DEFAULT_MONTE_CARLO_SEED,
};

/**
 * Deterministic Mulberry32 PRNG — guarantees reproducible Monte Carlo runs
 * across browsers, tests, and print snapshots.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Standard normal variate via Box-Muller transform using deterministic PRNG.
 */
export function nextGaussian(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/**
 * Computes exact linear-interpolated quantile on an already-sorted numeric array.
 */
export function quantileSorted(sortedValues: readonly number[], q: number): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];
  const clampedQ = Math.min(1, Math.max(0, q));
  const index = clampedQ * (sortedValues.length - 1);
  const low = Math.floor(index);
  const high = Math.ceil(index);
  if (low === high) return sortedValues[low];
  const weight = index - low;
  return sortedValues[low] * (1 - weight) + sortedValues[high] * weight;
}

export function discountForInflation(
  nominalValue: number,
  annualInflationPct: number,
  years: number,
): number {
  if (years <= 0) return nominalValue;
  const factor = Math.pow(1 + annualInflationPct / 100, years);
  return nominalValue / factor;
}

export function computeFireTargetReal(
  monthlyRetirementExpenseVnd: number,
  safeWithdrawalRatePct: number,
): number {
  const safeRate = Math.max(0.5, safeWithdrawalRatePct) / 100;
  return (Math.max(0, monthlyRetirementExpenseVnd) * 12) / safeRate;
}

/**
 * Exact closed-form Real & Inflation-Adjusted FIRE Corpus:
 * FIRE_real = (annual_expense * (1 + inflation)^years) / safe_withdrawal_rate
 */
export function computeRealFireCorpus(
  annualExpenseVnd: number,
  annualInflationPct: number,
  horizonYears: number,
  safeWithdrawalRatePct: number,
): {
  fireBaseRealVnd: number;
  fireInflationAdjustedVnd: number;
  inflationMultiplier: number;
} {
  const swr = Math.max(0.005, safeWithdrawalRatePct / 100);
  const infl = Math.max(0, annualInflationPct / 100);
  const yrs = Math.max(0, horizonYears);
  const multiplier = Math.pow(1 + infl, yrs);
  const baseReal = Math.max(0, annualExpenseVnd) / swr;
  const adjusted = (Math.max(0, annualExpenseVnd) * multiplier) / swr;
  return {
    fireBaseRealVnd: Number(baseReal.toFixed(2)),
    fireInflationAdjustedVnd: Number(adjusted.toFixed(2)),
    inflationMultiplier: Number(multiplier.toFixed(8)),
  };
}

/**
 * Closed-form Geometric Brownian Motion log-normal drift invariant:
 * median(S_t) = S_0 * exp((mu - 0.5 * sigma^2) * t), E[S_t] = S_0 * exp(mu * t).
 */
export function computeClosedFormGbmDrift(
  initialCapitalVnd: number,
  expectedReturnPct: number,
  volatilityPct: number,
  years: number,
): {
  logDriftFactor: number;
  closedFormMedianVnd: number;
  closedFormMeanVnd: number;
} {
  const mu = expectedReturnPct / 100;
  const sigma = volatilityPct / 100;
  const t = Math.max(0, years);
  const logDriftFactor = Math.exp((mu - 0.5 * sigma * sigma) * t);
  const meanFactor = Math.exp(mu * t);
  return {
    logDriftFactor: Number(logDriftFactor.toFixed(10)),
    closedFormMedianVnd: Number((initialCapitalVnd * logDriftFactor).toFixed(2)),
    closedFormMeanVnd: Number((initialCapitalVnd * meanFactor).toFixed(2)),
  };
}

/**
 * Cross-language bit-identical SplitMix32 200-path GBM Quantile Engine
 * shared between TypeScript Vitest, 3D Monte Carlo Wealth Fan, and Python FastAPI pytest.
 */
export function runSplitMixGbm200Quantiles(params: {
  initialCapitalVnd: number;
  monthlyContributionVnd: number;
  expectedReturnPct: number;
  volatilityPct: number;
  annualInflationPct: number;
  horizonYears: number;
  pathsCount?: number;
  seed?: number;
}): {
  pathsCount: number;
  horizonYears: number;
  seed: number;
  pathsMatrixNominal: Float64Array[];
  quantiles: Array<{
    year: number;
    p10Nominal: number;
    p50Nominal: number;
    p90Nominal: number;
    p10Real: number;
    p50Real: number;
    p90Real: number;
  }>;
} {
  const pathsCount = Math.max(20, Math.min(1000, Math.trunc(params.pathsCount ?? 200)));
  const horizonYears = Math.max(1, Math.min(45, Math.trunc(params.horizonYears)));
  let state = (Math.trunc(params.seed ?? DEFAULT_MONTE_CARLO_SEED) >>> 0);

  const nextU01 = (): number => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = Math.imul(state ^ (state >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    const u32 = (z ^ (z >>> 16)) >>> 0;
    return u32 / 4294967296;
  };

  const nextStdNormal = (): number => {
    const u1 = Math.max(1e-12, nextU01());
    const u2 = nextU01();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  };

  const mu = params.expectedReturnPct / 100;
  const sigma = params.volatilityPct / 100;
  const dt = 1 / 12;
  const driftM = (mu - 0.5 * sigma * sigma) * dt;
  const volM = sigma * Math.sqrt(dt);

  const yearBuckets: Float64Array[] = Array.from(
    { length: horizonYears + 1 },
    () => new Float64Array(pathsCount),
  );

  for (let p = 0; p < pathsCount; p += 1) {
    let w = Math.max(0, params.initialCapitalVnd);
    yearBuckets[0][p] = w;
    for (let y = 1; y <= horizonYears; y += 1) {
      for (let m = 0; m < 12; m += 1) {
        const z = nextStdNormal();
        w = Math.max(0, w * Math.exp(driftM + volM * z) + params.monthlyContributionVnd);
      }
      yearBuckets[y][p] = w;
    }
  }

  const quantiles = [];
  for (let y = 0; y <= horizonYears; y += 1) {
    const sorted = Array.from(yearBuckets[y]).sort((a, b) => a - b);
    const p10N = quantileSorted(sorted, 0.1);
    const p50N = quantileSorted(sorted, 0.5);
    const p90N = quantileSorted(sorted, 0.9);
    const inflFactor = Math.pow(1 + params.annualInflationPct / 100, y);
    quantiles.push({
      year: y,
      p10Nominal: Number(p10N.toFixed(2)),
      p50Nominal: Number(p50N.toFixed(2)),
      p90Nominal: Number(p90N.toFixed(2)),
      p10Real: Number((p10N / inflFactor).toFixed(2)),
      p50Real: Number((p50N / inflFactor).toFixed(2)),
      p90Real: Number((p90N / inflFactor).toFixed(2)),
    });
  }

  return {
    pathsCount,
    horizonYears,
    seed: Math.trunc(params.seed ?? DEFAULT_MONTE_CARLO_SEED) >>> 0,
    pathsMatrixNominal: yearBuckets,
    quantiles,
  };
}

export function findExactFireYear(
  series: readonly YearlyPercentilePoint[],
  selector: (pt: YearlyPercentilePoint) => number,
): number | null {
  if (series.length === 0) return null;
  if (selector(series[0]) >= series[0].fireTargetReal) {
    return 0;
  }

  for (let i = 1; i < series.length; i += 1) {
    const prev = series[i - 1];
    const curr = series[i];
    const prevVal = selector(prev);
    const currVal = selector(curr);
    const target = curr.fireTargetReal;

    if (currVal >= target) {
      const span = currVal - prevVal;
      if (span <= 0) return curr.year;
      const frac = Math.min(1, Math.max(0, (target - prevVal) / span));
      return Number((prev.year + frac).toFixed(1));
    }
  }
  return null;
}

export function resolveRiskParameters(input: WealthSimulationInput): {
  expectedReturnPct: number;
  volatilityPct: number;
} {
  if (
    input.riskProfile === 'portfolio' &&
    typeof input.customExpectedReturnPct === 'number' &&
    typeof input.customVolatilityPct === 'number'
  ) {
    return {
      expectedReturnPct: input.customExpectedReturnPct,
      volatilityPct: Math.max(0.5, input.customVolatilityPct),
    };
  }
  const spec =
    input.riskProfile === 'portfolio' ? RISK_PROFILES.balanced : RISK_PROFILES[input.riskProfile];
  return {
    expectedReturnPct: spec.expectedReturnPct,
    volatilityPct: spec.volatilityPct,
  };
}

/**
 * Runs 200 deterministic Geometric Brownian Motion Monte Carlo compounding paths
 * in <5ms, returning P10 / P50 / P90 nominal & real inflation-adjusted trajectories,
 * FIRE target, success probability, and exact year to financial independence.
 */
export function runMonteCarloSimulation(
  rawInput: WealthSimulationInput,
): WealthSimulationResult {
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const horizonYears = Math.min(45, Math.max(1, Math.round(rawInput.horizonYears)));
  const pathsCount = Math.min(1000, Math.max(20, Math.round(rawInput.pathsCount ?? DEFAULT_PATHS_COUNT)));
  const seed = rawInput.seed ?? DEFAULT_MONTE_CARLO_SEED;
  const initialCapitalVnd = Math.max(0, rawInput.initialCapitalVnd);
  const monthlyContributionVnd = Math.max(0, rawInput.monthlyContributionVnd);
  const annualInflationPct = Math.min(20, Math.max(0, rawInput.annualInflationPct));
  const safeWithdrawalRatePct = Math.min(10, Math.max(1, rawInput.safeWithdrawalRatePct));
  const monthlyRetirementExpenseVnd = Math.max(0, rawInput.monthlyRetirementExpenseVnd);

  const normalizedInput: WealthSimulationInput = {
    ...rawInput,
    initialCapitalVnd,
    monthlyContributionVnd,
    horizonYears,
    annualInflationPct,
    safeWithdrawalRatePct,
    monthlyRetirementExpenseVnd,
    pathsCount,
    seed,
  };

  const { expectedReturnPct, volatilityPct } = resolveRiskParameters(normalizedInput);
  const mu = expectedReturnPct / 100;
  const sigma = volatilityPct / 100;
  const dt = 1 / 12;
  const driftMonthly = (mu - 0.5 * sigma * sigma) * dt;
  const volMonthly = sigma * Math.sqrt(dt);

  const rng = createSeededRng(seed);
  let spareGaussian: number | null = null;
  const drawGaussian = (): number => {
    if (spareGaussian !== null) {
      const val = spareGaussian;
      spareGaussian = null;
      return val;
    }
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    const radius = Math.sqrt(-2.0 * Math.log(u1));
    const angle = 2.0 * Math.PI * u2;
    spareGaussian = radius * Math.sin(angle);
    return radius * Math.cos(angle);
  };

  const fireTargetRealVnd = computeFireTargetReal(
    monthlyRetirementExpenseVnd,
    safeWithdrawalRatePct,
  );

  // Matrix storing yearly nominal wealth across all paths: yearBuckets[year][pathIndex]
  const yearBuckets: Float64Array[] = Array.from(
    { length: horizonYears + 1 },
    () => new Float64Array(pathsCount),
  );

  const sampleCount = Math.min(10, pathsCount);
  const samplePathsNominal: number[][] = Array.from({ length: sampleCount }, () =>
    new Array<number>(horizonYears + 1).fill(0),
  );
  const samplePathsReal: number[][] = Array.from({ length: sampleCount }, () =>
    new Array<number>(horizonYears + 1).fill(0),
  );

  for (let p = 0; p < pathsCount; p += 1) {
    let wealth = initialCapitalVnd;
    yearBuckets[0][p] = wealth;
    if (p < sampleCount) {
      samplePathsNominal[p][0] = wealth;
      samplePathsReal[p][0] = wealth;
    }

    for (let y = 1; y <= horizonYears; y += 1) {
      for (let m = 0; m < 12; m += 1) {
        const z = drawGaussian();
        const growthFactor = Math.exp(driftMonthly + volMonthly * z);
        wealth = Math.max(0, wealth * growthFactor + monthlyContributionVnd);
      }
      yearBuckets[y][p] = wealth;
      if (p < sampleCount) {
        samplePathsNominal[p][y] = wealth;
        samplePathsReal[p][y] = discountForInflation(wealth, annualInflationPct, y);
      }
    }
  }

  // Compute P10 / P50 / P90 percentiles per year
  const series: YearlyPercentilePoint[] = [];
  for (let y = 0; y <= horizonYears; y += 1) {
    const sorted = Array.from(yearBuckets[y]).sort((a, b) => a - b);
    const p10Nominal = quantileSorted(sorted, 0.1);
    const p50Nominal = quantileSorted(sorted, 0.5);
    const p90Nominal = quantileSorted(sorted, 0.9);

    const inflationFactor = Math.pow(1 + annualInflationPct / 100, y);
    const p10Real = p10Nominal / inflationFactor;
    const p50Real = p50Nominal / inflationFactor;
    const p90Real = p90Nominal / inflationFactor;

    series.push({
      year: y,
      calendarYear: BASE_CALENDAR_YEAR + y,
      totalContributedVnd: initialCapitalVnd + monthlyContributionVnd * 12 * y,
      p10Nominal,
      p50Nominal,
      p90Nominal,
      p10Real,
      p50Real,
      p90Real,
      fireTargetReal: fireTargetRealVnd,
      fireTargetNominal: fireTargetRealVnd * inflationFactor,
    });
  }

  // Success probability: paths finishing at >= FIRE target (in real purchasing power)
  const finalInflationFactor = Math.pow(1 + annualInflationPct / 100, horizonYears);
  let successCount = 0;
  const finalBucket = yearBuckets[horizonYears];
  for (let p = 0; p < pathsCount; p += 1) {
    const realFinal = finalBucket[p] / finalInflationFactor;
    if (realFinal >= fireTargetRealVnd) {
      successCount += 1;
    }
  }
  const successProbabilityPct = Number(((successCount / pathsCount) * 100).toFixed(1));

  const fireYearP50 = findExactFireYear(series, (pt) => pt.p50Real);
  const fireYearP10 = findExactFireYear(series, (pt) => pt.p10Real);
  const fireYearP90 = findExactFireYear(series, (pt) => pt.p90Real);

  const finalPoint = series[series.length - 1];
  const swrMonthly = safeWithdrawalRatePct / 100 / 12;
  const safeMonthlyIncomeRealVnd = finalPoint.p50Real * swrMonthly;
  const safeMonthlyIncomeNominalVnd = finalPoint.p50Nominal * swrMonthly;
  const totalCompoundingAlphaVnd = finalPoint.p50Nominal - finalPoint.totalContributedVnd;

  const endTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const computeMs = Number(Math.max(0.1, endTime - startTime).toFixed(2));

  return {
    input: normalizedInput,
    appliedReturnPct: expectedReturnPct,
    appliedVolatilityPct: volatilityPct,
    pathsCount,
    seed,
    computeMs,
    fireTargetRealVnd,
    fireTargetNominalFinalVnd: finalPoint.fireTargetNominal,
    successProbabilityPct,
    fireYearP50,
    fireYearP10,
    fireYearP90,
    finalPoint,
    safeMonthlyIncomeRealVnd,
    safeMonthlyIncomeNominalVnd,
    totalCompoundingAlphaVnd,
    series,
    samplePathsNominal,
    samplePathsReal,
  };
}
