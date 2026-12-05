import type {
  AssetClassId,
  AssetClassSpec,
  EfficientFrontierData,
  FrontierPoint,
  HoldingsMap,
  LocalizedText,
  PortfolioMetrics,
  RebalanceSummary,
  RebalanceTicket,
  WeightMap,
} from '../types/wealth';
import { createSeededRng } from './wealthEngine';

export const RISK_FREE_RATE_PCT = 4.5;

export const ASSET_CLASSES: readonly AssetClassSpec[] = [
  {
    id: 'equity-etf',
    ticker: 'VN30 · VOO',
    name: {
      vi: 'Quỹ ETF Cổ Phiếu VN30 / S&P 500',
      en: 'VN30 / S&P 500 Equity ETFs',
    },
    shortName: {
      vi: 'ETF VN30/S&P',
      en: 'Equity ETFs',
    },
    benchmark: 'E1VFVN30 / VOO',
    expectedReturnPct: 11.4,
    volatilityPct: 16.5,
    dividendYieldPct: 1.9,
    color: '#06b6d4',
    defaultWeightPct: 35,
    defaultHoldingVnd: 1_120_000_000,
  },
  {
    id: 'tech-ai',
    ticker: 'QQQ · FPT',
    name: {
      vi: 'Tăng Trưởng Công Nghệ & AI',
      en: 'Tech & AI Growth',
    },
    shortName: {
      vi: 'Tech & AI',
      en: 'Tech & AI',
    },
    benchmark: 'NASDAQ-100 / AI Leaders',
    expectedReturnPct: 15.8,
    volatilityPct: 24.0,
    dividendYieldPct: 0.7,
    color: '#10b981',
    defaultWeightPct: 20,
    defaultHoldingVnd: 860_000_000,
  },
  {
    id: 'vn-bonds',
    ticker: 'VGB · TCBF',
    name: {
      vi: 'Trái Phiếu Chính Phủ & Doanh Nghiệp VN',
      en: 'Vietnam Corporate & Govt Bonds',
    },
    shortName: {
      vi: 'Trái Phiếu VN',
      en: 'VN Bonds',
    },
    benchmark: 'VN 10Y / Inv-Grade Corp',
    expectedReturnPct: 7.4,
    volatilityPct: 5.2,
    dividendYieldPct: 6.8,
    color: '#d4a853',
    defaultWeightPct: 25,
    defaultHoldingVnd: 490_000_000,
  },
  {
    id: 'gold-commodities',
    ticker: 'SJC · XAU',
    name: {
      vi: 'Vàng SJC & Hàng Hóa Phòng Thủ',
      en: 'SJC Gold / Commodities',
    },
    shortName: {
      vi: 'Vàng SJC',
      en: 'SJC Gold',
    },
    benchmark: 'XAUUSD / SJC Bullion',
    expectedReturnPct: 8.8,
    volatilityPct: 12.6,
    dividendYieldPct: 0.0,
    color: '#f59e0b',
    defaultWeightPct: 12,
    defaultHoldingVnd: 350_000_000,
  },
  {
    id: 'cash-reserve',
    ticker: 'MMF · TCB',
    name: {
      vi: 'Dự Phòng Thanh Khoản Lãi Cao',
      en: 'High-Yield Cash Reserve',
    },
    shortName: {
      vi: 'Tiền Mặt Lãi Cao',
      en: 'Cash Reserve',
    },
    benchmark: 'Term Deposit 6M / T-Bill',
    expectedReturnPct: 5.1,
    volatilityPct: 1.1,
    dividendYieldPct: 5.1,
    color: '#8b5cf6',
    defaultWeightPct: 8,
    defaultHoldingVnd: 180_000_000,
  },
] as const;

export const ASSET_IDS: readonly AssetClassId[] = ASSET_CLASSES.map((a) => a.id);

/**
 * 5x5 institutional correlation matrix matching ASSET_CLASSES order:
 * [equity-etf, tech-ai, vn-bonds, gold-commodities, cash-reserve]
 */
export const CORRELATION_MATRIX: readonly (readonly number[])[] = [
  [1.0, 0.78, 0.14, -0.06, 0.02],
  [0.78, 1.0, 0.05, -0.1, 0.0],
  [0.14, 0.05, 1.0, 0.16, 0.24],
  [-0.06, -0.1, 0.16, 1.0, 0.06],
  [0.02, 0.0, 0.24, 0.06, 1.0],
];

export interface PortfolioPreset {
  id: string;
  name: LocalizedText;
  tag: string;
  weights: WeightMap;
}

export const PORTFOLIO_PRESETS: readonly PortfolioPreset[] = [
  {
    id: 'sovereign-core',
    name: { vi: 'Sovereign 60/40', en: 'Sovereign 60/40' },
    tag: 'CORE',
    weights: {
      'equity-etf': 35,
      'tech-ai': 20,
      'vn-bonds': 25,
      'gold-commodities': 12,
      'cash-reserve': 8,
    },
  },
  {
    id: 'capital-shield',
    name: { vi: 'Khiên Bảo Toàn', en: 'Capital Shield' },
    tag: 'DEFENSIVE',
    weights: {
      'equity-etf': 18,
      'tech-ai': 7,
      'vn-bonds': 42,
      'gold-commodities': 18,
      'cash-reserve': 15,
    },
  },
  {
    id: 'vietnam-alpha',
    name: { vi: 'Vietnam Growth', en: 'Vietnam Alpha' },
    tag: 'SHARPE MAX',
    weights: {
      'equity-etf': 38,
      'tech-ai': 26,
      'vn-bonds': 20,
      'gold-commodities': 11,
      'cash-reserve': 5,
    },
  },
  {
    id: 'ai-hypergrowth',
    name: { vi: 'AI Siêu Tăng Trưởng', en: 'AI Hyper-Growth' },
    tag: 'HIGH BETA',
    weights: {
      'equity-etf': 32,
      'tech-ai': 46,
      'vn-bonds': 10,
      'gold-commodities': 8,
      'cash-reserve': 4,
    },
  },
];

export function createDefaultWeights(): WeightMap {
  return {
    'equity-etf': 35,
    'tech-ai': 20,
    'vn-bonds': 25,
    'gold-commodities': 12,
    'cash-reserve': 8,
  };
}

export function createDefaultHoldings(): HoldingsMap {
  return {
    'equity-etf': 1_120_000_000,
    'tech-ai': 860_000_000,
    'vn-bonds': 490_000_000,
    'gold-commodities': 350_000_000,
    'cash-reserve': 180_000_000,
  };
}

/**
 * Normalizes a WeightMap so all integer weights are >= 0 and sum to strictly 100.
 * When `lockedAssetId` and `nextLockedWeight` are provided, keeps the dragged asset
 * pinned at `nextLockedWeight` and proportionally rescales the remaining 4 assets.
 */
export function normalizeWeights(
  current: WeightMap,
  lockedAssetId?: AssetClassId,
  nextLockedWeight?: number,
): WeightMap {
  const result: WeightMap = { ...current };

  if (lockedAssetId !== undefined && nextLockedWeight !== undefined) {
    const clampedTarget = Math.min(100, Math.max(0, Math.round(nextLockedWeight)));
    result[lockedAssetId] = clampedTarget;
    const remainder = 100 - clampedTarget;
    const otherIds = ASSET_IDS.filter((id) => id !== lockedAssetId);
    const otherSum = otherIds.reduce((acc, id) => acc + Math.max(0, current[id]), 0);

    if (remainder === 0) {
      otherIds.forEach((id) => {
        result[id] = 0;
      });
      return result;
    }

    if (otherSum <= 0) {
      const base = Math.floor(remainder / otherIds.length);
      let leftover = remainder - base * otherIds.length;
      otherIds.forEach((id) => {
        result[id] = base + (leftover > 0 ? 1 : 0);
        if (leftover > 0) leftover -= 1;
      });
      return result;
    }

    const rawAllocations = otherIds.map((id) => ({
      id,
      exact: (Math.max(0, current[id]) / otherSum) * remainder,
    }));

    let allocated = 0;
    const floored = rawAllocations.map((item) => {
      const f = Math.floor(item.exact);
      allocated += f;
      return { id: item.id, floor: f, frac: item.exact - f };
    });

    let residual = remainder - allocated;
    // Largest remainder method guarantees exact sum === 100 with minimal distortion
    floored.sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < floored.length && residual > 0; i += 1) {
      floored[i].floor += 1;
      residual -= 1;
    }

    floored.forEach((item) => {
      result[item.id] = item.floor;
    });
    return result;
  }

  // General normalization without locked asset
  const sum = ASSET_IDS.reduce((acc, id) => acc + Math.max(0, current[id]), 0);
  if (sum <= 0) {
    return createDefaultWeights();
  }

  const exactList = ASSET_IDS.map((id) => ({
    id,
    exact: (Math.max(0, current[id]) / sum) * 100,
  }));

  let allocated = 0;
  const floored = exactList.map((item) => {
    const f = Math.floor(item.exact);
    allocated += f;
    return { id: item.id, floor: f, frac: item.exact - f };
  });

  let residual = 100 - allocated;
  floored.sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < floored.length && residual > 0; i += 1) {
    floored[i].floor += 1;
    residual -= 1;
  }

  floored.forEach((item) => {
    result[item.id] = item.floor;
  });
  return result;
}

/**
 * Computes institutional Modern Portfolio Theory metrics:
 * Expected Return, Volatility (sigma), Sharpe Ratio, Dividend Yield,
 * Diversification Ratio, and parametric 95% Max Drawdown estimate.
 */
export function analyzePortfolio(
  weights: WeightMap,
  riskFreeRatePct: number = RISK_FREE_RATE_PCT,
): PortfolioMetrics {
  const normalized = normalizeWeights(weights);
  const w = ASSET_CLASSES.map((asset) => normalized[asset.id] / 100);

  let expectedReturnPct = 0;
  let dividendYieldPct = 0;
  let weightedIndividualVol = 0;

  for (let i = 0; i < ASSET_CLASSES.length; i += 1) {
    expectedReturnPct += w[i] * ASSET_CLASSES[i].expectedReturnPct;
    dividendYieldPct += w[i] * ASSET_CLASSES[i].dividendYieldPct;
    weightedIndividualVol += w[i] * ASSET_CLASSES[i].volatilityPct;
  }

  // Portfolio variance w^T Sigma w (using decimals for sigma, scaled back to %)
  let variance = 0;
  for (let i = 0; i < ASSET_CLASSES.length; i += 1) {
    for (let j = 0; j < ASSET_CLASSES.length; j += 1) {
      const cov =
        CORRELATION_MATRIX[i][j] *
        (ASSET_CLASSES[i].volatilityPct / 100) *
        (ASSET_CLASSES[j].volatilityPct / 100);
      variance += w[i] * w[j] * cov;
    }
  }

  const volatilityPct = Math.sqrt(Math.max(0, variance)) * 100;
  const sharpeRatio =
    volatilityPct > 0.0001 ? (expectedReturnPct - riskFreeRatePct) / volatilityPct : 0;
  const diversificationRatio =
    volatilityPct > 0.0001 ? weightedIndividualVol / volatilityPct : 1;
  const estimatedMaxDrawdownPct = Math.min(68, Math.max(1.5, volatilityPct * 1.82));

  return {
    expectedReturnPct: Number(expectedReturnPct.toFixed(2)),
    volatilityPct: Number(volatilityPct.toFixed(2)),
    sharpeRatio: Number(sharpeRatio.toFixed(2)),
    dividendYieldPct: Number(dividendYieldPct.toFixed(2)),
    estimatedMaxDrawdownPct: Number(estimatedMaxDrawdownPct.toFixed(1)),
    diversificationRatio: Number(diversificationRatio.toFixed(2)),
    riskFreeRatePct,
  };
}

/**
 * Generates deterministic feasible multi-asset portfolios and extracts
 * the upper Pareto Efficient Frontier curve, Tangency (Max Sharpe) portfolio,
 * and Global Minimum Volatility portfolio for interactive SVG plotting.
 */
export function generateEfficientFrontier(seed = 20260777): EfficientFrontierData {
  const rng = createSeededRng(seed);
  const candidates: FrontierPoint[] = [];

  const pushCandidate = (id: string, weights: WeightMap, label?: string) => {
    const norm = normalizeWeights(weights);
    const metrics = analyzePortfolio(norm);
    candidates.push({
      id,
      label,
      volatilityPct: metrics.volatilityPct,
      expectedReturnPct: metrics.expectedReturnPct,
      sharpeRatio: metrics.sharpeRatio,
      weights: norm,
      isFrontier: false,
    });
  };

  // 1. Single-asset pure corners
  ASSET_CLASSES.forEach((asset) => {
    const w: WeightMap = {
      'equity-etf': 0,
      'tech-ai': 0,
      'vn-bonds': 0,
      'gold-commodities': 0,
      'cash-reserve': 0,
    };
    w[asset.id] = 100;
    pushCandidate(`pure-${asset.id}`, w, asset.ticker);
  });

  // 2. Model presets
  PORTFOLIO_PRESETS.forEach((preset) => {
    pushCandidate(`preset-${preset.id}`, preset.weights, preset.name.en);
  });

  // 3. Pairwise frontier edges across key asset pairs
  const keyPairs: Array<[AssetClassId, AssetClassId]> = [
    ['cash-reserve', 'vn-bonds'],
    ['vn-bonds', 'gold-commodities'],
    ['vn-bonds', 'equity-etf'],
    ['vn-bonds', 'tech-ai'],
    ['equity-etf', 'tech-ai'],
    ['gold-commodities', 'tech-ai'],
    ['cash-reserve', 'tech-ai'],
  ];
  keyPairs.forEach(([a, b], pIdx) => {
    for (let step = 10; step <= 90; step += 10) {
      const w: WeightMap = {
        'equity-etf': 0,
        'tech-ai': 0,
        'vn-bonds': 0,
        'gold-commodities': 0,
        'cash-reserve': 0,
      };
      w[a] = step;
      w[b] = 100 - step;
      pushCandidate(`edge-${pIdx}-${step}`, w);
    }
  });

  // 4. Deterministic interior simplex portfolios (using exponential draws -> Dirichlet(1))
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
    pushCandidate(`sim-${i}`, raw);
  }

  // Sort by ascending volatility, then extract upper Pareto envelope
  const sortedByVol = [...candidates].sort(
    (a, b) => a.volatilityPct - b.volatilityPct || b.expectedReturnPct - a.expectedReturnPct,
  );

  const frontierCurve: FrontierPoint[] = [];
  let maxReturnSoFar = -Infinity;
  for (const pt of sortedByVol) {
    if (pt.expectedReturnPct > maxReturnSoFar + 0.03) {
      pt.isFrontier = true;
      frontierCurve.push(pt);
      maxReturnSoFar = pt.expectedReturnPct;
    }
  }

  let maxSharpe = candidates[0];
  let minVolatility = sortedByVol[0];
  for (const pt of candidates) {
    if (pt.sharpeRatio > maxSharpe.sharpeRatio) {
      maxSharpe = pt;
    }
    if (pt.volatilityPct < minVolatility.volatilityPct) {
      minVolatility = pt;
    }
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
    cloud: candidates,
    frontierCurve,
    frontierPortfolios: frontierCurve,
    maxSharpe,
    minVolatility,
    minVariance: minVolatility,
    riskFreeRatePct: RISK_FREE_RATE_PCT,
    assetPoints,
  };
}

/**
 * Generates exact BUY / SELL / HOLD auto-rebalance trade tickets comparing
 * Current Holdings vs Target Weights. Strictly guarantees sum(deltas) === 0.
 */
export function generateRebalanceTickets(
  currentHoldings: HoldingsMap,
  targetWeights: WeightMap,
): RebalanceSummary {
  const normalizedTarget = normalizeWeights(targetWeights);
  const sanitizedHoldings: HoldingsMap = {
    'equity-etf': Math.max(0, Math.round(currentHoldings['equity-etf'])),
    'tech-ai': Math.max(0, Math.round(currentHoldings['tech-ai'])),
    'vn-bonds': Math.max(0, Math.round(currentHoldings['vn-bonds'])),
    'gold-commodities': Math.max(0, Math.round(currentHoldings['gold-commodities'])),
    'cash-reserve': Math.max(0, Math.round(currentHoldings['cash-reserve'])),
  };

  const totalPortfolioVnd = ASSET_IDS.reduce((acc, id) => acc + sanitizedHoldings[id], 0);

  // Allocate exact integer VND targets summing strictly to totalPortfolioVnd
  const rawTargets = ASSET_CLASSES.map((asset) => {
    const exact = (totalPortfolioVnd * normalizedTarget[asset.id]) / 100;
    const rounded = Math.round(exact);
    return { asset, exact, targetAmountVnd: rounded };
  });

  const targetSum = rawTargets.reduce((acc, item) => acc + item.targetAmountVnd, 0);
  const roundingResidual = totalPortfolioVnd - targetSum;
  if (roundingResidual !== 0) {
    // Reconcile ±1-2 VND residual on the highest target weight asset
    let anchorIdx = 0;
    for (let i = 1; i < rawTargets.length; i += 1) {
      if (normalizedTarget[rawTargets[i].asset.id] > normalizedTarget[rawTargets[anchorIdx].asset.id]) {
        anchorIdx = i;
      }
    }
    rawTargets[anchorIdx].targetAmountVnd += roundingResidual;
  }

  let totalBuyVnd = 0;
  let totalSellVnd = 0;
  let maxAbsDriftPct = 0;

  const tickets: RebalanceTicket[] = rawTargets.map(({ asset, targetAmountVnd }) => {
    const currentAmountVnd = sanitizedHoldings[asset.id];
    const currentWeightPct =
      totalPortfolioVnd > 0 ? Number(((currentAmountVnd / totalPortfolioVnd) * 100).toFixed(1)) : 0;
    const targetWeightPct = normalizedTarget[asset.id];
    const deltaVnd = targetAmountVnd - currentAmountVnd;
    const driftPct = Number((currentWeightPct - targetWeightPct).toFixed(1));

    if (Math.abs(driftPct) > maxAbsDriftPct) {
      maxAbsDriftPct = Math.abs(driftPct);
    }

    if (deltaVnd > 0) totalBuyVnd += deltaVnd;
    if (deltaVnd < 0) totalSellVnd += Math.abs(deltaVnd);

    const isMaterial = Math.abs(deltaVnd) >= 500_000;
    const action: 'BUY' | 'SELL' | 'HOLD' = !isMaterial ? 'HOLD' : deltaVnd > 0 ? 'BUY' : 'SELL';

    return {
      assetId: asset.id,
      ticker: asset.ticker,
      name: asset.name,
      color: asset.color,
      currentAmountVnd,
      currentWeightPct,
      targetWeightPct,
      targetAmountVnd,
      deltaVnd,
      driftPct,
      action,
    };
  });

  const netDeltaVnd = tickets.reduce((acc, t) => acc + t.deltaVnd, 0);
  const turnoverPct =
    totalPortfolioVnd > 0 ? Number(((totalBuyVnd / totalPortfolioVnd) * 100).toFixed(1)) : 0;

  return {
    totalPortfolioVnd,
    totalBuyVnd,
    totalSellVnd,
    netDeltaVnd,
    maxAbsDriftPct: Number(maxAbsDriftPct.toFixed(1)),
    turnoverPct,
    tickets,
  };
}

/**
 * Applies rebalance tickets directly to holdings to preview post-rebalance zero-drift state.
 */
export function applyRebalanceToHoldings(summary: RebalanceSummary): HoldingsMap {
  const next: HoldingsMap = {
    'equity-etf': 0,
    'tech-ai': 0,
    'vn-bonds': 0,
    'gold-commodities': 0,
    'cash-reserve': 0,
  };
  summary.tickets.forEach((ticket) => {
    next[ticket.assetId] = ticket.targetAmountVnd;
  });
  return next;
}

/**
 * Canonical 6-decimal weight normalization identical to FastAPI _canonicalize_weight_dict.
 */
export function canonicalizeDecimalWeights(
  rawWeights: Record<AssetClassId, number>,
): Record<AssetClassId, number> {
  const clipped = ASSET_IDS.map((id) => Math.max(0, Number(rawWeights[id] ?? 0)));
  const total = clipped.reduce((a, b) => a + b, 0);
  const scaled =
    total <= 0 ? ASSET_IDS.map(() => 1 / ASSET_IDS.length) : clipped.map((x) => x / total);

  const rounded = scaled.map((x) => Number(x.toFixed(6)));
  const sumRounded = rounded.reduce((a, b) => a + b, 0);
  const diff = Number((1 - sumRounded).toFixed(6));
  if (Math.abs(diff) > 0) {
    let anchorIdx = 0;
    for (let i = 1; i < scaled.length; i += 1) {
      if (scaled[i] > scaled[anchorIdx]) anchorIdx = i;
    }
    rounded[anchorIdx] = Number(Math.max(0, rounded[anchorIdx] + diff).toFixed(6));
  }

  return {
    'equity-etf': rounded[0],
    'tech-ai': rounded[1],
    'vn-bonds': rounded[2],
    'gold-commodities': rounded[3],
    'cash-reserve': rounded[4],
  };
}

export interface CanonicalRebalanceTicket {
  assetId: AssetClassId;
  ticker: string;
  currentAmountVnd: number;
  currentWeight: number;
  targetWeight: number;
  targetAmountVnd: number;
  deltaVnd: number;
  driftPct: number;
  action: 'BUY' | 'SELL' | 'HOLD';
}

export interface CanonicalRebalanceResponse {
  totalPortfolioVnd: number;
  totalBuyVnd: number;
  totalSellVnd: number;
  netDeltaVnd: number;
  maxAbsDriftPct: number;
  turnoverPct: number;
  normalizedTargetWeights: Record<AssetClassId, number>;
  tickets: CanonicalRebalanceTicket[];
}

/**
 * Cross-language bit-identical Zero-Sum VND Rebalancer matching FastAPI compute_rebalance.
 * Strictly guarantees sum(deltaVnd) === 0 VND and totalBuyVnd === totalSellVnd.
 */
export function computeCanonicalZeroSumRebalance(
  currentHoldings: HoldingsMap,
  targetWeights: Record<AssetClassId, number>,
  minTradeVnd = 500_000,
): CanonicalRebalanceResponse {
  const holdings: HoldingsMap = {
    'equity-etf': Math.max(0, Math.trunc(currentHoldings['equity-etf'] ?? 0)),
    'tech-ai': Math.max(0, Math.trunc(currentHoldings['tech-ai'] ?? 0)),
    'vn-bonds': Math.max(0, Math.trunc(currentHoldings['vn-bonds'] ?? 0)),
    'gold-commodities': Math.max(0, Math.trunc(currentHoldings['gold-commodities'] ?? 0)),
    'cash-reserve': Math.max(0, Math.trunc(currentHoldings['cash-reserve'] ?? 0)),
  };
  const normWeights = canonicalizeDecimalWeights(targetWeights);
  const totalPortfolio = ASSET_IDS.reduce((acc, id) => acc + holdings[id], 0);

  const rawTargets: Record<AssetClassId, number> = {
    'equity-etf': Math.floor(totalPortfolio * normWeights['equity-etf'] + 0.5),
    'tech-ai': Math.floor(totalPortfolio * normWeights['tech-ai'] + 0.5),
    'vn-bonds': Math.floor(totalPortfolio * normWeights['vn-bonds'] + 0.5),
    'gold-commodities': Math.floor(totalPortfolio * normWeights['gold-commodities'] + 0.5),
    'cash-reserve': Math.floor(totalPortfolio * normWeights['cash-reserve'] + 0.5),
  };

  const targetSum = ASSET_IDS.reduce((acc, id) => acc + rawTargets[id], 0);
  const residual = totalPortfolio - targetSum;
  if (residual !== 0) {
    let anchorAsset: AssetClassId = ASSET_IDS[0];
    for (const id of ASSET_IDS) {
      if (normWeights[id] > normWeights[anchorAsset]) {
        anchorAsset = id;
      }
    }
    rawTargets[anchorAsset] += residual;
  }

  let totalBuy = 0;
  let totalSell = 0;
  let maxAbsDrift = 0;

  const tickets: CanonicalRebalanceTicket[] = ASSET_CLASSES.map((spec) => {
    const id = spec.id;
    const currAmt = holdings[id];
    const tgtAmt = rawTargets[id];
    const currW = totalPortfolio > 0 ? currAmt / totalPortfolio : 0;
    const tgtW = normWeights[id];
    const delta = tgtAmt - currAmt;
    const driftPct = Number(((currW - tgtW) * 100).toFixed(2));
    if (Math.abs(driftPct) > maxAbsDrift) maxAbsDrift = Math.abs(driftPct);

    if (delta > 0) totalBuy += delta;
    else if (delta < 0) totalSell += Math.abs(delta);

    const action: 'BUY' | 'SELL' | 'HOLD' =
      Math.abs(delta) < minTradeVnd ? 'HOLD' : delta > 0 ? 'BUY' : 'SELL';

    return {
      assetId: id,
      ticker: spec.ticker,
      currentAmountVnd: currAmt,
      currentWeight: Number(currW.toFixed(6)),
      targetWeight: tgtW,
      targetAmountVnd: tgtAmt,
      deltaVnd: delta,
      driftPct,
      action,
    };
  });

  const netDelta = tickets.reduce((acc, t) => acc + t.deltaVnd, 0);
  const turnoverPct =
    totalPortfolio > 0 ? Number(((totalBuy / totalPortfolio) * 100).toFixed(2)) : 0;

  return {
    totalPortfolioVnd: totalPortfolio,
    totalBuyVnd: totalBuy,
    totalSellVnd: totalSell,
    netDeltaVnd: netDelta,
    maxAbsDriftPct: Number(maxAbsDrift.toFixed(2)),
    turnoverPct,
    normalizedTargetWeights: normWeights,
    tickets,
  };
}
