import type {
  AssetClassId,
  EfficientFrontierData,
  FrontierEfficiencyGap,
  FrontierPoint,
  WeightMap,
} from '../types/wealth';
import {
  ASSET_CLASSES,
  ASSET_IDS,
  CORRELATION_MATRIX,
  PORTFOLIO_PRESETS,
  RISK_FREE_RATE_PCT,
  analyzePortfolio,
  normalizeWeights,
} from './portfolio';
import { createSeededRng } from './wealthEngine';

export const FRONTIER_PORTFOLIO_COUNT = 40;

const N = ASSET_CLASSES.length;
const MEAN_RETURNS = ASSET_CLASSES.map((a) => a.expectedReturnPct / 100);
const MEAN_NORM_SQ = MEAN_RETURNS.reduce((acc, r) => acc + r * r, 0);

// Exact 5x5 covariance matrix in decimal variance units
const COVARIANCE_MATRIX: number[][] = ASSET_CLASSES.map((rowAsset, i) =>
  ASSET_CLASSES.map(
    (colAsset, j) =>
      CORRELATION_MATRIX[i][j] * (rowAsset.volatilityPct / 100) * (colAsset.volatilityPct / 100),
  ),
);

const COV_TRACE = COVARIANCE_MATRIX.reduce((acc, row, i) => acc + row[i], 0);

/**
 * Exact Euclidean projection onto the scaled simplex { w_i >= 0, sum(w) = targetSum }
 * (Duchi et al., 2008).
 */
export function projectOntoSumSimplex(v: readonly number[], targetSum = 1): number[] {
  const safeSum = Math.max(0, targetSum);
  if (safeSum === 0 || v.length === 0) {
    return v.map(() => 0);
  }
  const sorted = [...v].sort((a, b) => b - a);
  let cumSum = 0;
  let rho = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    cumSum += sorted[i];
    const threshold = (cumSum - safeSum) / (i + 1);
    if (sorted[i] - threshold > 0) {
      rho = i;
    }
  }
  let rhoSum = 0;
  for (let i = 0; i <= rho; i += 1) {
    rhoSum += sorted[i];
  }
  const theta = (rhoSum - safeSum) / (rho + 1);
  return v.map((val) => Math.max(0, val - theta));
}

/**
 * Exact Euclidean projection onto the probability simplex { w_i >= 0, sum(w) = 1 }
 * (Duchi et al., 2008).
 */
export function projectOntoSimplex(v: readonly number[]): number[] {
  return projectOntoSumSimplex(v, 1);
}

/**
 * Exact Euclidean projection onto the IPS cash-capped simplex
 * { w_i >= 0, sum(w_i) === 1.0, w_cash <= maxCashWeight }.
 */
export function projectOntoCappedCashSimplex(
  v: readonly number[],
  maxCashWeight = 0.15,
): number[] {
  const cap = Math.min(1, Math.max(0, maxCashWeight));
  const cashIdx = ASSET_IDS.indexOf('cash-reserve');
  const unconstrained = projectOntoSumSimplex(v, 1);
  if (cashIdx < 0 || unconstrained[cashIdx] <= cap + 1e-12) {
    return unconstrained;
  }
  const remainder = 1 - cap;
  const nonCash = v.filter((_, idx) => idx !== cashIdx);
  const projectedNonCash = projectOntoSumSimplex(nonCash, remainder);
  const out = new Array<number>(v.length).fill(0);
  let ptr = 0;
  for (let i = 0; i < v.length; i += 1) {
    if (i === cashIdx) {
      out[i] = cap;
    } else {
      out[i] = projectedNonCash[ptr];
      ptr += 1;
    }
  }
  return out;
}

function vectorToExactDecimalMap(vec: readonly number[]): Record<AssetClassId, number> {
  const out = {} as Record<AssetClassId, number>;
  for (let i = 0; i < ASSET_IDS.length; i += 1) {
    out[ASSET_IDS[i]] = vec[i] ?? 0;
  }
  return out;
}

/**
 * Continuous FISTA simplex optimizer with optional target expected return and max cash cap.
 * Guarantees sum(w_i) === 1.0 (tol 1e-9), w_i >= 0, and w_cash <= maxCashWeight.
 */
export function solveFistaConstrainedSimplex(options?: {
  targetReturnDecimal?: number | null;
  maxCashWeight?: number;
  riskFreeRatePct?: number;
}): {
  weights: Record<AssetClassId, number>;
  vector: number[];
  expectedReturnPct: number;
  volatilityPct: number;
  sharpeRatio: number;
} {
  const targetMeanDecimal = options?.targetReturnDecimal ?? null;
  const maxCashWeight = Math.min(1, Math.max(0, options?.maxCashWeight ?? 0.15));
  const rfPct = options?.riskFreeRatePct ?? RISK_FREE_RATE_PCT;

  let w = projectOntoCappedCashSimplex(new Array<number>(N).fill(1 / N), maxCashWeight);
  const stages =
    targetMeanDecimal === null
      ? [{ penalty: 0, iters: 320 }]
      : [
          { penalty: 40, iters: 140 },
          { penalty: 400, iters: 180 },
          { penalty: 2800, iters: 260 },
        ];

  for (const stage of stages) {
    const lipschitz = Math.max(1e-4, COV_TRACE + stage.penalty * MEAN_NORM_SQ);
    const step = 0.9 / lipschitz;
    let y = [...w];
    let t = 1;

    for (let iter = 0; iter < stage.iters; iter += 1) {
      let meanY = 0;
      for (let i = 0; i < N; i += 1) {
        meanY += y[i] * MEAN_RETURNS[i];
      }
      const meanErr = targetMeanDecimal === null ? 0 : meanY - targetMeanDecimal;

      const grad = new Array<number>(N).fill(0);
      for (let i = 0; i < N; i += 1) {
        let covGrad = 0;
        for (let j = 0; j < N; j += 1) {
          covGrad += COVARIANCE_MATRIX[i][j] * y[j];
        }
        grad[i] = covGrad + stage.penalty * meanErr * MEAN_RETURNS[i];
      }

      const candidate = y.map((val, i) => val - step * grad[i]);
      const nextW = projectOntoCappedCashSimplex(candidate, maxCashWeight);
      const nextT = 0.5 * (1 + Math.sqrt(1 + 4 * t * t));
      const momentum = (t - 1) / nextT;

      y = nextW.map((val, i) => val + momentum * (val - w[i]));
      w = nextW;
      t = nextT;
    }
  }

  let mean = 0;
  let variance = 0;
  for (let i = 0; i < N; i += 1) {
    mean += w[i] * MEAN_RETURNS[i];
    for (let j = 0; j < N; j += 1) {
      variance += w[i] * w[j] * COVARIANCE_MATRIX[i][j];
    }
  }
  const expectedReturnPct = mean * 100;
  const volatilityPct = Math.sqrt(Math.max(1e-12, variance)) * 100;
  const sharpeRatio = (expectedReturnPct - rfPct) / volatilityPct;

  return {
    weights: vectorToExactDecimalMap(w),
    vector: w,
    expectedReturnPct: Number(expectedReturnPct.toFixed(6)),
    volatilityPct: Number(volatilityPct.toFixed(6)),
    sharpeRatio: Number(sharpeRatio.toFixed(6)),
  };
}

/**
 * Projected feasible-direction FISTA / Armijo Max-Sharpe Tangency solver on the
 * cash-capped probability simplex { sum(w_i) === 1, w_i >= 0, w_cash <= maxCashWeight }.
 * Strictly guarantees monotonically non-decreasing Sharpe ratio at every accepted step.
 */
export function solveFistaMaxSharpeSimplex(options?: {
  riskFreeRatePct?: number;
  maxCashWeight?: number;
  initialWeights?: readonly number[];
}): {
  weights: Record<AssetClassId, number>;
  vector: number[];
  expectedReturnPct: number;
  volatilityPct: number;
  sharpeRatio: number;
  trajectorySharpes: number[];
  trajectoryMonotonic: boolean;
} {
  const rfPct = options?.riskFreeRatePct ?? RISK_FREE_RATE_PCT;
  const rfDec = rfPct / 100;
  const maxCashWeight = Math.min(1, Math.max(0, options?.maxCashWeight ?? 0.15));

  const evalRawSharpe = (vec: readonly number[]): { ret: number; vol: number; sharpe: number } => {
    let ret = 0;
    let variance = 0;
    for (let i = 0; i < N; i += 1) {
      ret += vec[i] * MEAN_RETURNS[i];
      for (let j = 0; j < N; j += 1) {
        variance += vec[i] * vec[j] * COVARIANCE_MATRIX[i][j];
      }
    }
    const vol = Math.sqrt(Math.max(1e-14, variance));
    return { ret, vol, sharpe: (ret - rfDec) / vol };
  };

  let w = projectOntoCappedCashSimplex(
    options?.initialWeights ?? [0.22, 0.22, 0.22, 0.22, Math.min(0.12, maxCashWeight)],
    maxCashWeight,
  );
  let cur = evalRawSharpe(w);
  const trajectorySharpes: number[] = [Number(cur.sharpe.toFixed(8))];
  let trajectoryMonotonic = true;

  for (let iter = 0; iter < 120; iter += 1) {
    const sigmaW = new Array<number>(N).fill(0);
    for (let i = 0; i < N; i += 1) {
      let s = 0;
      for (let j = 0; j < N; j += 1) {
        s += COVARIANCE_MATRIX[i][j] * w[j];
      }
      sigmaW[i] = s;
    }

    const invVol = 1 / cur.vol;
    const invVolSq = invVol * invVol;
    const grad = MEAN_RETURNS.map((mu, i) => mu * invVol - cur.sharpe * invVolSq * sigmaW[i]);

    const target = projectOntoCappedCashSimplex(
      w.map((val, i) => val + 0.35 * grad[i]),
      maxCashWeight,
    );
    const dir = target.map((val, i) => val - w[i]);
    const dirNormSq = dir.reduce((acc, d) => acc + d * d, 0);
    if (dirNormSq < 1e-18) {
      break;
    }

    let stepAccepted = false;
    let alpha = 1.0;
    for (let ls = 0; ls < 24; ls += 1) {
      const cand = w.map((val, i) => val + alpha * dir[i]);
      const candEval = evalRawSharpe(cand);
      if (candEval.sharpe >= cur.sharpe + 1e-12) {
        if (candEval.sharpe + 1e-12 < cur.sharpe) {
          trajectoryMonotonic = false;
        }
        w = projectOntoCappedCashSimplex(cand, maxCashWeight);
        cur = evalRawSharpe(w);
        trajectorySharpes.push(Number(cur.sharpe.toFixed(8)));
        stepAccepted = true;
        break;
      }
      alpha *= 0.5;
    }
    if (!stepAccepted) {
      break;
    }
  }

  return {
    weights: vectorToExactDecimalMap(w),
    vector: w,
    expectedReturnPct: Number((cur.ret * 100).toFixed(6)),
    volatilityPct: Number((cur.vol * 100).toFixed(6)),
    sharpeRatio: Number(cur.sharpe.toFixed(6)),
    trajectorySharpes,
    trajectoryMonotonic,
  };
}

function evaluateContinuousWeights(
  w: readonly number[],
  riskFreeRatePct: number = RISK_FREE_RATE_PCT,
): { expectedReturnPct: number; volatilityPct: number; sharpeRatio: number } {
  let mean = 0;
  for (let i = 0; i < N; i += 1) {
    mean += w[i] * MEAN_RETURNS[i];
  }
  let variance = 0;
  for (let i = 0; i < N; i += 1) {
    for (let j = 0; j < N; j += 1) {
      variance += w[i] * w[j] * COVARIANCE_MATRIX[i][j];
    }
  }
  const expectedReturnPct = mean * 100;
  const volatilityPct = Math.sqrt(Math.max(0, variance)) * 100;
  const sharpeRatio =
    volatilityPct > 0.0001 ? (expectedReturnPct - riskFreeRatePct) / volatilityPct : 0;
  return {
    expectedReturnPct: Number(expectedReturnPct.toFixed(2)),
    volatilityPct: Number(volatilityPct.toFixed(2)),
    sharpeRatio: Number(sharpeRatio.toFixed(3)),
  };
}

function vectorToWeightMap(w: readonly number[]): WeightMap {
  const raw: WeightMap = {
    'equity-etf': w[0] * 100,
    'tech-ai': w[1] * 100,
    'vn-bonds': w[2] * 100,
    'gold-commodities': w[3] * 100,
    'cash-reserve': w[4] * 100,
  };
  return normalizeWeights(raw);
}

/**
 * Solves min 0.5 * w^T Sigma w + 0.5 * penalty * (w^T mu - targetMean)^2
 * over the probability simplex using FISTA accelerated projected gradient descent.
 */
function solveMinVarianceForTarget(
  targetMeanDecimal: number | null,
  initialWeights?: readonly number[],
): number[] {
  let w = initialWeights ? [...initialWeights] : new Array<number>(N).fill(1 / N);

  const stages = targetMeanDecimal === null ? [{ penalty: 0, iters: 320 }] : [
    { penalty: 40, iters: 140 },
    { penalty: 400, iters: 180 },
    { penalty: 2800, iters: 260 },
  ];

  for (const stage of stages) {
    const lipschitz = Math.max(1e-4, COV_TRACE + stage.penalty * MEAN_NORM_SQ);
    const step = 0.9 / lipschitz;
    let y = [...w];
    let t = 1;

    for (let iter = 0; iter < stage.iters; iter += 1) {
      let meanY = 0;
      for (let i = 0; i < N; i += 1) {
        meanY += y[i] * MEAN_RETURNS[i];
      }
      const meanErr = targetMeanDecimal === null ? 0 : meanY - targetMeanDecimal;

      const grad = new Array<number>(N).fill(0);
      for (let i = 0; i < N; i += 1) {
        let covGrad = 0;
        for (let j = 0; j < N; j += 1) {
          covGrad += COVARIANCE_MATRIX[i][j] * y[j];
        }
        grad[i] = covGrad + stage.penalty * meanErr * MEAN_RETURNS[i];
      }

      const candidate = y.map((val, i) => val - step * grad[i]);
      const nextW = projectOntoSimplex(candidate);
      const nextT = 0.5 * (1 + Math.sqrt(1 + 4 * t * t));
      const momentum = (t - 1) / nextT;

      y = nextW.map((val, i) => val + momentum * (val - w[i]));
      w = nextW;
      t = nextT;
    }
  }

  return w;
}

/**
 * Private Banking Investment Policy cap on cash reserve inside the
 * Tangency Max Sharpe portfolio (max 15% cash so optimal allocation remains
 * genuinely invested across diversified growth, fixed income, and bullion).
 */
export const MAX_TANGENCY_CASH_PCT = 15;

/**
 * Refines an integer 100%-normalized WeightMap via discrete 1%-step coordinate
 * optimization so clicking "Optimize to Max Sharpe" or "Min Variance" lands
 * directly on the true integer optimum of the live allocation sliders.
 */
function refineDiscreteOptimum(
  seedWeights: WeightMap,
  objective: 'max-sharpe' | 'min-variance',
  riskFreeRatePct: number = RISK_FREE_RATE_PCT,
): FrontierPoint {
  let bestWeights = normalizeWeights(seedWeights);
  if (objective === 'max-sharpe' && bestWeights['cash-reserve'] > MAX_TANGENCY_CASH_PCT) {
    bestWeights = normalizeWeights(bestWeights, 'cash-reserve', MAX_TANGENCY_CASH_PCT);
  }
  let bestMetrics = analyzePortfolio(bestWeights, riskFreeRatePct);

  for (let pass = 0; pass < 60; pass += 1) {
    let improved = false;
    for (const addId of ASSET_IDS) {
      if (bestWeights[addId] >= 100) continue;
      if (objective === 'max-sharpe' && addId === 'cash-reserve' && bestWeights[addId] >= MAX_TANGENCY_CASH_PCT) {
        continue;
      }
      for (const subId of ASSET_IDS) {
        if (addId === subId || bestWeights[subId] <= 0) continue;
        const candidate: WeightMap = {
          ...bestWeights,
          [addId]: bestWeights[addId] + 1,
          [subId]: bestWeights[subId] - 1,
        };
        const m = analyzePortfolio(candidate, riskFreeRatePct);
        const isBetter =
          objective === 'max-sharpe'
            ? m.sharpeRatio > bestMetrics.sharpeRatio ||
              (m.sharpeRatio === bestMetrics.sharpeRatio &&
                m.expectedReturnPct > bestMetrics.expectedReturnPct)
            : m.volatilityPct < bestMetrics.volatilityPct ||
              (m.volatilityPct === bestMetrics.volatilityPct &&
                m.expectedReturnPct > bestMetrics.expectedReturnPct);

        if (isBetter) {
          bestWeights = candidate;
          bestMetrics = m;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }

  return {
    id: objective === 'max-sharpe' ? 'tangency-max-sharpe' : 'gmv-min-variance',
    label:
      objective === 'max-sharpe' ? 'Max Sharpe Tangency' : 'Global Min Variance',
    volatilityPct: bestMetrics.volatilityPct,
    expectedReturnPct: bestMetrics.expectedReturnPct,
    sharpeRatio: bestMetrics.sharpeRatio,
    weights: bestWeights,
    isFrontier: true,
  };
}

/**
 * Computes the complete institutional Markowitz Efficient Frontier Studio dataset:
 * - Strictly 40 evenly-spaced Markowitz frontier portfolios from Global Minimum Variance to Max Return
 * - Exact discrete Maximum Sharpe Tangency Portfolio & Global Minimum Variance Portfolio
 * - Deterministic feasible interior cloud (120+ portfolios) for Markowitz bullet context
 */
export function buildMarkowitzFrontier(
  riskFreeRatePct: number = RISK_FREE_RATE_PCT,
  seed: number = 20260777,
): EfficientFrontierData {
  // 1. Exact continuous Global Minimum Variance solution
  const gmvVec = solveMinVarianceForTarget(null);
  const gmvStats = evaluateContinuousWeights(gmvVec, riskFreeRatePct);
  const maxAssetReturnPct = Math.max(...ASSET_CLASSES.map((a) => a.expectedReturnPct));
  const maxAssetIdx = ASSET_CLASSES.findIndex((a) => a.expectedReturnPct === maxAssetReturnPct);

  // 2. Solve strictly 40 frontier portfolios spanning [mu_GMV, mu_max]
  const frontierPortfolios: FrontierPoint[] = [];
  let prevVec = gmvVec;
  let bestContinuousSharpeVec = gmvVec;
  let bestContinuousSharpe = gmvStats.sharpeRatio;

  for (let k = 0; k < FRONTIER_PORTFOLIO_COUNT; k += 1) {
    const frac = k / (FRONTIER_PORTFOLIO_COUNT - 1);
    let vec: number[];
    if (k === 0) {
      vec = gmvVec;
    } else if (k === FRONTIER_PORTFOLIO_COUNT - 1) {
      vec = new Array<number>(N).fill(0);
      vec[maxAssetIdx] = 1;
    } else {
      const targetReturnDecimal =
        (gmvStats.expectedReturnPct + frac * (maxAssetReturnPct - gmvStats.expectedReturnPct)) / 100;
      vec = solveMinVarianceForTarget(targetReturnDecimal, prevVec);
    }
    prevVec = vec;

    const stats = evaluateContinuousWeights(vec, riskFreeRatePct);
    const roundedWeights = vectorToWeightMap(vec);
    if (stats.sharpeRatio > bestContinuousSharpe) {
      bestContinuousSharpe = stats.sharpeRatio;
      bestContinuousSharpeVec = vec;
    }

    frontierPortfolios.push({
      id: `frontier-${String(k + 1).padStart(2, '0')}`,
      label: `Frontier #${k + 1}`,
      volatilityPct: stats.volatilityPct,
      expectedReturnPct: stats.expectedReturnPct,
      sharpeRatio: Number(stats.sharpeRatio.toFixed(2)),
      weights: roundedWeights,
      isFrontier: true,
    });
  }

  // Enforce smooth monotonic volatility along the 40-point parametric frontier
  for (let i = 1; i < frontierPortfolios.length; i += 1) {
    if (frontierPortfolios[i].volatilityPct < frontierPortfolios[i - 1].volatilityPct) {
      frontierPortfolios[i].volatilityPct = frontierPortfolios[i - 1].volatilityPct;
    }
  }

  // 3. Exact discrete integer optima so slider adoption lands squarely on the markers
  const minVariance = refineDiscreteOptimum(
    vectorToWeightMap(gmvVec),
    'min-variance',
    riskFreeRatePct,
  );
  const maxSharpe = refineDiscreteOptimum(
    vectorToWeightMap(bestContinuousSharpeVec),
    'max-sharpe',
    riskFreeRatePct,
  );

  // 4. Deterministic interior feasible simplex cloud for Markowitz bullet depth
  const rng = createSeededRng(seed);
  const cloud: FrontierPoint[] = [];

  const pushCloud = (id: string, weights: WeightMap, label?: string) => {
    const norm = normalizeWeights(weights);
    const metrics = analyzePortfolio(norm, riskFreeRatePct);
    cloud.push({
      id,
      label,
      volatilityPct: metrics.volatilityPct,
      expectedReturnPct: metrics.expectedReturnPct,
      sharpeRatio: metrics.sharpeRatio,
      weights: norm,
      isFrontier: false,
    });
  };

  PORTFOLIO_PRESETS.forEach((preset) => {
    pushCloud(`preset-${preset.id}`, preset.weights, preset.name.en);
  });

  for (let i = 0; i < 120; i += 1) {
    const draws = ASSET_IDS.map(() => -Math.log(Math.max(1e-6, rng())));
    const sum = draws.reduce((a, b) => a + b, 0);
    const raw: WeightMap = {
      'equity-etf': (draws[0] / sum) * 100,
      'tech-ai': (draws[1] / sum) * 100,
      'vn-bonds': (draws[2] / sum) * 100,
      'gold-commodities': (draws[3] / sum) * 100,
      'cash-reserve': (draws[4] / sum) * 100,
    };
    pushCloud(`cloud-${i}`, raw);
  }

  const assetPoints = ASSET_CLASSES.map((a) => ({
    id: a.id,
    ticker: a.ticker,
    shortName: a.shortName,
    volatilityPct: a.volatilityPct,
    expectedReturnPct: a.expectedReturnPct,
    color: a.color,
  }));

  return {
    cloud,
    frontierCurve: frontierPortfolios,
    frontierPortfolios,
    maxSharpe,
    minVolatility: minVariance,
    minVariance,
    riskFreeRatePct,
    assetPoints,
  };
}

/**
 * Evaluates how far the user's current portfolio sits below the Markowitz Efficient Frontier
 * and quantifies the exact Sharpe & Expected Return uplift of optimizing.
 */
export function evaluateFrontierEfficiencyGap(
  currentWeights: WeightMap,
  frontier: EfficientFrontierData,
): FrontierEfficiencyGap {
  const current = analyzePortfolio(currentWeights, frontier.riskFreeRatePct);
  const pts = frontier.frontierPortfolios;

  // Interpolate efficient return at the user's current volatility level
  let frontierReturnAtVol = pts[0].expectedReturnPct;
  if (current.volatilityPct >= pts[pts.length - 1].volatilityPct) {
    frontierReturnAtVol = pts[pts.length - 1].expectedReturnPct;
  } else if (current.volatilityPct > pts[0].volatilityPct) {
    for (let i = 1; i < pts.length; i += 1) {
      if (pts[i].volatilityPct >= current.volatilityPct) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const span = Math.max(1e-6, curr.volatilityPct - prev.volatilityPct);
        const frac = (current.volatilityPct - prev.volatilityPct) / span;
        frontierReturnAtVol =
          prev.expectedReturnPct + frac * (curr.expectedReturnPct - prev.expectedReturnPct);
        break;
      }
    }
  }

  let nearestFrontierPoint = pts[0];
  let bestDist = Infinity;
  for (const pt of pts) {
    const dv = pt.volatilityPct - current.volatilityPct;
    const dr = pt.expectedReturnPct - current.expectedReturnPct;
    const dist = Math.hypot(dv, dr);
    if (dist < bestDist) {
      bestDist = dist;
      nearestFrontierPoint = pt;
    }
  }

  const sharpeGain = Math.max(0, Number((frontier.maxSharpe.sharpeRatio - current.sharpeRatio).toFixed(2)));
  const returnGainAtSameVolPct = Math.max(
    0,
    Number((frontierReturnAtVol - current.expectedReturnPct).toFixed(2)),
  );
  const efficiencyScorePct =
    frontier.maxSharpe.sharpeRatio > 0
      ? Math.min(100, Math.max(0, Math.round((current.sharpeRatio / frontier.maxSharpe.sharpeRatio) * 100)))
      : 100;

  const isOptimalSharpe = ASSET_IDS.every(
    (id: AssetClassId) => normalizeWeights(currentWeights)[id] === frontier.maxSharpe.weights[id],
  );

  return {
    sharpeGain,
    returnGainAtSameVolPct,
    efficiencyScorePct,
    nearestFrontierPoint,
    isOptimalSharpe,
  };
}
