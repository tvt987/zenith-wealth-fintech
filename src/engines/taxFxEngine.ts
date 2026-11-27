import type {
  CurrencySleeveExposure,
  CurrencySleeveId,
  DrawdownSurvivalGrade,
  FxHedgeConfig,
  FxHedgeSimulationResult,
  GlidepathInput,
  GlidepathSimulationResult,
  GlidepathStrategyId,
  GlidepathYearlyPoint,
  TaxHarvestLotEvaluation,
  TaxLossHarvestingResult,
  TaxLotPosition,
} from '../types/wealth';
import { VND_PER_USD } from './format';
import { createSeededRng, quantileSorted } from './wealthEngine';

export const CURRENCY_SLEEVE_IDS: readonly CurrencySleeveId[] = [
  'VND',
  'USD',
  'EUR',
  'XAU_SJC',
];

export const DEFAULT_FX_HEDGE_CONFIG: FxHedgeConfig = {
  portfolioAumVnd: 12_000_000_000,
  usdVndShockPct: 6.5,
  goldShockPct: 9.0,
  eurVndShockPct: 3.5,
  forwardHedgeRatioPct: 50,
  annualCarryCostBps: 135,
  sleeveWeightsPct: {
    VND: 38,
    USD: 36,
    EUR: 14,
    XAU_SJC: 12,
  },
};

export const DEFAULT_GLIDEPATH_INPUT: GlidepathInput = {
  startingCorpusVnd: 19_500_000_000,
  safeWithdrawalRatePct: 4.0,
  retirementYears: 30,
  annualInflationPct: 3.8,
  strategy: 'rising-tent',
  initialEquityPct: 40,
  terminalEquityPct: 70,
  pathsCount: 200,
  seed: 20263030,
};

export const GLIDEPATH_PRESETS: Record<
  GlidepathStrategyId,
  { initialEquityPct: number; terminalEquityPct: number }
> = {
  'rising-tent': { initialEquityPct: 40, terminalEquityPct: 70 },
  descending: { initialEquityPct: 65, terminalEquityPct: 30 },
  'static-60-40': { initialEquityPct: 60, terminalEquityPct: 60 },
};

const SLEEVE_METADATA: Record<
  CurrencySleeveId,
  {
    label: { vi: string; en: string };
    instrument: string;
    hedgeable: boolean;
    annualFxVolPct: number;
    color: string;
  }
> = {
  VND: {
    label: { vi: 'Việt Nam Đồng (Cơ Sở)', en: 'Vietnamese Dong (Base)' },
    instrument: 'VN30 · VGB · MMF',
    hedgeable: false,
    annualFxVolPct: 0.0,
    color: '#d4a853',
  },
  USD: {
    label: { vi: 'Đô La Mỹ (Cổ Phiếu & T-Bill)', en: 'US Dollar (S&P/Tech & T-Bill)' },
    instrument: 'VOO · QQQ · SGOV',
    hedgeable: true,
    annualFxVolPct: 5.4,
    color: '#06b6d4',
  },
  EUR: {
    label: { vi: 'Euro (Quỹ UCITS Tích Lũy)', en: 'Euro (UCITS Accumulating)' },
    instrument: 'VGK · IEUR · Bunds',
    hedgeable: true,
    annualFxVolPct: 9.2,
    color: '#8b5cf6',
  },
  XAU_SJC: {
    label: { vi: 'Vàng SJC / XAU Toàn Cầu', en: 'SJC / XAU Global Gold' },
    instrument: 'SJC Bullion · XAUUSD',
    hedgeable: false,
    annualFxVolPct: 13.8,
    color: '#f59e0b',
  },
};

/**
 * Pairwise FX correlation matrix matching CURRENCY_SLEEVE_IDS:
 * [VND, USD, EUR, XAU_SJC]
 */
const FX_CORR: readonly (readonly number[])[] = [
  [1.0, 0.0, 0.0, 0.0],
  [0.0, 1.0, 0.42, 0.35],
  [0.0, 0.42, 1.0, 0.25],
  [0.0, 0.35, 0.25, 1.0],
];

const Z_SCORE_95 = 1.64485;

export function normalizeSleeveWeights(
  raw: Record<CurrencySleeveId, number>,
): Record<CurrencySleeveId, number> {
  const sum = CURRENCY_SLEEVE_IDS.reduce((acc, id) => acc + Math.max(0, raw[id] ?? 0), 0);
  if (sum <= 0) {
    return { ...DEFAULT_FX_HEDGE_CONFIG.sleeveWeightsPct };
  }
  const exact = CURRENCY_SLEEVE_IDS.map((id) => ({
    id,
    val: (Math.max(0, raw[id] ?? 0) / sum) * 100,
  }));
  let allocated = 0;
  const floored = exact.map((e) => {
    const f = Math.floor(e.val);
    allocated += f;
    return { id: e.id, floor: f, frac: e.val - f };
  });
  let residual = 100 - allocated;
  floored.sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < floored.length && residual > 0; i += 1) {
    floored[i].floor += 1;
    residual -= 1;
  }
  const out: Record<CurrencySleeveId, number> = {
    VND: 0,
    USD: 0,
    EUR: 0,
    XAU_SJC: 0,
  };
  floored.forEach((f) => {
    out[f.id] = f.floor;
  });
  return out;
}

function computePortfolioFxVolPct(effectiveWeightsDecimal: readonly number[]): number {
  const vols = CURRENCY_SLEEVE_IDS.map((id) => SLEEVE_METADATA[id].annualFxVolPct / 100);
  let variance = 0;
  for (let i = 0; i < CURRENCY_SLEEVE_IDS.length; i += 1) {
    for (let j = 0; j < CURRENCY_SLEEVE_IDS.length; j += 1) {
      variance +=
        effectiveWeightsDecimal[i] *
        effectiveWeightsDecimal[j] *
        vols[i] *
        vols[j] *
        FX_CORR[i][j];
    }
  }
  return Number((Math.sqrt(Math.max(0, variance)) * 100).toFixed(2));
}

/**
 * Models Vietnam + Global HNW multi-currency FX shock & Forward Currency Hedge
 * across VND, USD, EUR, and SJC/XAU Gold with interest-rate differential carry cost.
 */
export function simulateMultiCurrencyFxHedge(
  rawConfig: FxHedgeConfig,
): FxHedgeSimulationResult {
  const portfolioAumVnd = Math.max(100_000_000, Math.round(rawConfig.portfolioAumVnd));
  const usdVndShockPct = Math.min(20, Math.max(-15, rawConfig.usdVndShockPct));
  const goldShockPct = Math.min(20, Math.max(-15, rawConfig.goldShockPct));
  const eurVndShockPct = Math.min(20, Math.max(-15, rawConfig.eurVndShockPct));
  const forwardHedgeRatioPct = Math.min(100, Math.max(0, Math.round(rawConfig.forwardHedgeRatioPct)));
  const annualCarryCostBps = Math.min(450, Math.max(0, Math.round(rawConfig.annualCarryCostBps)));
  const sleeveWeightsPct = normalizeSleeveWeights(rawConfig.sleeveWeightsPct);

  const normalizedConfig: FxHedgeConfig = {
    portfolioAumVnd,
    usdVndShockPct,
    goldShockPct,
    eurVndShockPct,
    forwardHedgeRatioPct,
    annualCarryCostBps,
    sleeveWeightsPct,
  };

  const hedgeFraction = forwardHedgeRatioPct / 100;
  const carryRate = annualCarryCostBps / 10_000;

  const shockBySleeve: Record<CurrencySleeveId, number> = {
    VND: 0,
    USD: usdVndShockPct,
    EUR: eurVndShockPct,
    XAU_SJC: goldShockPct,
  };

  let totalForeignFxExposureVnd = 0;
  let hedgedNotionalVnd = 0;
  let unhedgedPnlVnd = 0;
  let hedgedGrossPnlVnd = 0;
  let forwardCarryCostVnd = 0;

  const sleeves: CurrencySleeveExposure[] = CURRENCY_SLEEVE_IDS.map((id) => {
    const meta = SLEEVE_METADATA[id];
    const weightPct = sleeveWeightsPct[id];
    const baseValueVnd = Math.round((portfolioAumVnd * weightPct) / 100);
    const fxShockPct = shockBySleeve[id];
    const effectiveHedgePct = meta.hedgeable ? forwardHedgeRatioPct : 0;

    const unhedgedPnl = Math.round(baseValueVnd * (fxShockPct / 100)) || 0;
    const residualMultiplier = meta.hedgeable ? 1 - hedgeFraction : 1;
    const hedgedPnl = Math.round(baseValueVnd * (fxShockPct / 100) * residualMultiplier) || 0;
    const carryCost = meta.hedgeable
      ? Math.round(baseValueVnd * hedgeFraction * carryRate) || 0
      : 0;
    const netHedgedPnl = hedgedPnl - carryCost || 0;

    if (id !== 'VND') {
      totalForeignFxExposureVnd += baseValueVnd;
    }
    if (meta.hedgeable) {
      hedgedNotionalVnd += Math.round(baseValueVnd * hedgeFraction);
    }

    unhedgedPnlVnd += unhedgedPnl;
    hedgedGrossPnlVnd += hedgedPnl;
    forwardCarryCostVnd += carryCost;

    return {
      id,
      label: meta.label,
      instrument: meta.instrument,
      weightPct,
      baseValueVnd,
      fxShockPct,
      hedgeable: meta.hedgeable,
      effectiveHedgePct,
      unhedgedPnlVnd: unhedgedPnl,
      hedgedPnlVnd: hedgedPnl,
      carryCostVnd: carryCost,
      netHedgedPnlVnd: netHedgedPnl,
      color: meta.color,
    };
  });

  const netHedgedPnlVnd = hedgedGrossPnlVnd - forwardCarryCostVnd;
  const hedgeProtectionDeltaVnd = netHedgedPnlVnd - unhedgedPnlVnd;

  // Compute exact portfolio FX volatility before & after forward hedging
  const unhedgedEffectiveWeights = CURRENCY_SLEEVE_IDS.map((id) => sleeveWeightsPct[id] / 100);
  const hedgedEffectiveWeights = CURRENCY_SLEEVE_IDS.map((id) => {
    const w = sleeveWeightsPct[id] / 100;
    return SLEEVE_METADATA[id].hedgeable ? w * (1 - hedgeFraction) : w;
  });

  const unhedgedFxVolPct = computePortfolioFxVolPct(unhedgedEffectiveWeights);
  const hedgedFxVolPct = computePortfolioFxVolPct(hedgedEffectiveWeights);
  const volReductionPct =
    unhedgedFxVolPct > 0.0001
      ? Number((((unhedgedFxVolPct - hedgedFxVolPct) / unhedgedFxVolPct) * 100).toFixed(1))
      : 0;

  const fxVar95UnhedgedVnd = Math.round(portfolioAumVnd * (unhedgedFxVolPct / 100) * Z_SCORE_95);
  const fxVar95HedgedVnd = Math.round(portfolioAumVnd * (hedgedFxVolPct / 100) * Z_SCORE_95);

  return {
    config: normalizedConfig,
    sleeves,
    totalForeignFxExposureVnd,
    hedgedNotionalVnd,
    unhedgedPnlVnd,
    hedgedGrossPnlVnd,
    forwardCarryCostVnd,
    netHedgedPnlVnd,
    hedgeProtectionDeltaVnd,
    unhedgedFxVolPct,
    hedgedFxVolPct,
    volReductionPct,
    fxVar95UnhedgedVnd,
    fxVar95HedgedVnd,
  };
}

/**
 * Generates an institutional HNW tax-lot ledger scaled proportionally to portfolio AUM
 * with realistic wash-sale-safe ETF proxy swaps (correlation >= 0.96, non-identical index).
 */
export function createDefaultTaxLots(portfolioAumVnd: number = 12_000_000_000): TaxLotPosition[] {
  const scale = Math.max(0.1, portfolioAumVnd / 12_000_000_000);
  const s = (vnd: number) => Math.round(vnd * scale);

  return [
    {
      id: 'lot-voo-us',
      ticker: 'VOO',
      name: { vi: 'Vanguard S&P 500 ETF (Lô Q1)', en: 'Vanguard S&P 500 ETF (Lot Q1)' },
      replacementTicker: 'IVV',
      replacementName: { vi: 'iShares Core S&P 500 ETF', en: 'iShares Core S&P 500 ETF' },
      sleeve: 'USD',
      costBasisVnd: s(2_450_000_000),
      marketValueVnd: s(2_140_000_000),
      holdingDays: 192,
      recentPurchaseWithin30d: false,
      pairCorrelation: 0.996,
    },
    {
      id: 'lot-qqq-ai',
      ticker: 'QQQ',
      name: { vi: 'Invesco Nasdaq-100 ETF (Lô AI)', en: 'Invesco Nasdaq-100 ETF (AI Lot)' },
      replacementTicker: 'QQQM',
      replacementName: { vi: 'Invesco NASDAQ 100 Mini ETF', en: 'Invesco NASDAQ 100 Mini ETF' },
      sleeve: 'USD',
      costBasisVnd: s(1_980_000_000),
      marketValueVnd: s(1_690_000_000),
      holdingDays: 145,
      recentPurchaseWithin30d: false,
      pairCorrelation: 0.998,
    },
    {
      id: 'lot-vgk-eu',
      ticker: 'VGK',
      name: { vi: 'Vanguard FTSE Europe UCITS', en: 'Vanguard FTSE Europe UCITS' },
      replacementTicker: 'IEUR',
      replacementName: { vi: 'iShares Core MSCI Europe ETF', en: 'iShares Core MSCI Europe ETF' },
      sleeve: 'EUR',
      costBasisVnd: s(1_680_000_000),
      marketValueVnd: s(1_475_000_000),
      holdingDays: 240,
      recentPurchaseWithin30d: false,
      pairCorrelation: 0.985,
    },
    {
      id: 'lot-vn30-wash',
      ticker: 'E1VFVN30',
      name: { vi: 'DCVFM VN30 ETF (Mới mua 12 ngày)', en: 'DCVFM VN30 ETF (Bought 12d ago)' },
      replacementTicker: 'FUESSV30',
      replacementName: { vi: 'SSIAM VN30 ETF', en: 'SSIAM VN30 ETF' },
      sleeve: 'VND',
      costBasisVnd: s(1_850_000_000),
      marketValueVnd: s(1_710_000_000),
      holdingDays: 12,
      recentPurchaseWithin30d: true,
      pairCorrelation: 0.991,
    },
    {
      id: 'lot-vgb-bond',
      ticker: 'TCBF',
      name: { vi: 'Quỹ Trái Phiếu Doanh Nghiệp VN', en: 'Vietnam Corporate Bond Fund' },
      replacementTicker: 'VGB10Y',
      replacementName: { vi: 'Trái Phiếu Chính Phủ 10Y', en: 'Vietnam 10Y Sovereign Bond' },
      sleeve: 'VND',
      costBasisVnd: s(2_200_000_000),
      marketValueVnd: s(2_410_000_000),
      holdingDays: 410,
      recentPurchaseWithin30d: false,
      pairCorrelation: 0.89,
    },
    {
      id: 'lot-sjc-gold',
      ticker: 'SJC·XAU',
      name: { vi: 'Vàng SJC & XAU Vật Chất', en: 'SJC Bullion & XAU Gold' },
      replacementTicker: 'IAU',
      replacementName: { vi: 'iShares Gold Trust', en: 'iShares Gold Trust' },
      sleeve: 'XAU_SJC',
      costBasisVnd: s(1_260_000_000),
      marketValueVnd: s(1_520_000_000),
      holdingDays: 520,
      recentPurchaseWithin30d: false,
      pairCorrelation: 0.96,
    },
  ];
}

const SWAP_EXECUTION_FRICTION_RATE = 0.0018; // 0.10% transfer tax + 0.08% spread
const DE_MINIMIS_LOSS_VND = 5_000_000;

/**
 * Automated Tax-Loss Harvesting evaluator:
 * Identifies wash-sale-safe swap candidates, blocks lots violating the 30-day
 * wash-sale window, deducts swap execution friction, and reports net after-tax
 * alpha in basis points (bps), VND, USD, and 10-year compounded reinvestment value.
 */
export function evaluateTaxLossHarvesting(params: {
  portfolioAumVnd: number;
  taxRatePct?: number;
  enabled?: boolean;
  lots?: readonly TaxLotPosition[];
}): TaxLossHarvestingResult {
  const portfolioAumVnd = Math.max(100_000_000, Math.round(params.portfolioAumVnd));
  const taxRatePct = Math.min(40, Math.max(5, params.taxRatePct ?? 20));
  const enabled = params.enabled ?? true;
  const sourceLots = params.lots ?? createDefaultTaxLots(portfolioAumVnd);
  const taxRate = taxRatePct / 100;

  let harvestedLotsCount = 0;
  let washSaleBlockedCount = 0;
  let totalHarvestableLossVnd = 0;
  let grossTaxSavingsVnd = 0;
  let totalExecutionCostVnd = 0;

  const evaluatedLots: TaxHarvestLotEvaluation[] = sourceLots.map((lot) => {
    const unrealizedPnlVnd = Math.round(lot.marketValueVnd - lot.costBasisVnd);
    const unrealizedPnlPct =
      lot.costBasisVnd > 0 ? Number(((unrealizedPnlVnd / lot.costBasisVnd) * 100).toFixed(2)) : 0;

    if (unrealizedPnlVnd >= 0) {
      return {
        lot,
        unrealizedPnlVnd,
        unrealizedPnlPct,
        eligibleForHarvest: false,
        washSaleBlocked: false,
        reasonCode: 'UNREALIZED_GAIN',
        grossTaxSavingsVnd: 0,
        executionCostVnd: 0,
        netTaxSavingsVnd: 0,
      };
    }

    const absLoss = Math.abs(unrealizedPnlVnd);
    if (absLoss < DE_MINIMIS_LOSS_VND) {
      return {
        lot,
        unrealizedPnlVnd,
        unrealizedPnlPct,
        eligibleForHarvest: false,
        washSaleBlocked: false,
        reasonCode: 'DE_MINIMIS',
        grossTaxSavingsVnd: 0,
        executionCostVnd: 0,
        netTaxSavingsVnd: 0,
      };
    }

    if (lot.recentPurchaseWithin30d) {
      washSaleBlockedCount += 1;
      return {
        lot,
        unrealizedPnlVnd,
        unrealizedPnlPct,
        eligibleForHarvest: false,
        washSaleBlocked: true,
        reasonCode: 'WASH_SALE_LOCK',
        grossTaxSavingsVnd: 0,
        executionCostVnd: 0,
        netTaxSavingsVnd: 0,
      };
    }

    const grossSave = Math.round(absLoss * taxRate);
    const execCost = Math.round(lot.marketValueVnd * SWAP_EXECUTION_FRICTION_RATE);
    const netSave = Math.max(0, grossSave - execCost);
    const eligible = netSave > 0;

    if (eligible && enabled) {
      harvestedLotsCount += 1;
      totalHarvestableLossVnd += absLoss;
      grossTaxSavingsVnd += grossSave;
      totalExecutionCostVnd += execCost;
    }

    return {
      lot,
      unrealizedPnlVnd,
      unrealizedPnlPct,
      eligibleForHarvest: eligible,
      washSaleBlocked: false,
      reasonCode: eligible ? 'HARVEST_READY' : 'DE_MINIMIS',
      grossTaxSavingsVnd: grossSave,
      executionCostVnd: execCost,
      netTaxSavingsVnd: netSave,
    };
  });

  const netTaxAlphaVnd = enabled
    ? Math.max(0, grossTaxSavingsVnd - totalExecutionCostVnd)
    : 0;
  const netTaxAlphaUsd = Number((netTaxAlphaVnd / VND_PER_USD).toFixed(0));
  const netTaxAlphaBps =
    portfolioAumVnd > 0 ? Number(((netTaxAlphaVnd / portfolioAumVnd) * 10_000).toFixed(1)) : 0;
  // Compounding harvested tax savings reinvested at 9.2% blended net return over 10 years
  const compounded10YrTaxAlphaVnd = Math.round(netTaxAlphaVnd * Math.pow(1.092, 10));

  return {
    taxRatePct,
    portfolioAumVnd,
    enabled,
    lots: evaluatedLots,
    harvestedLotsCount,
    washSaleBlockedCount,
    totalHarvestableLossVnd,
    grossTaxSavingsVnd: enabled ? grossTaxSavingsVnd : 0,
    totalExecutionCostVnd: enabled ? totalExecutionCostVnd : 0,
    netTaxAlphaVnd,
    netTaxAlphaUsd,
    netTaxAlphaBps,
    compounded10YrTaxAlphaVnd,
  };
}

/**
 * Computes the equity allocation % at retirement year `year` given a glidepath strategy.
 */
export function computeGlidepathEquityPct(
  year: number,
  totalYears: number,
  strategy: GlidepathStrategyId,
  initialEquityPct: number,
  terminalEquityPct: number,
): number {
  const initEq = Math.min(85, Math.max(20, Math.round(initialEquityPct)));
  const termEq = Math.min(85, Math.max(20, Math.round(terminalEquityPct)));
  const safeTotal = Math.max(1, totalYears);
  const progress = Math.min(1, Math.max(0, year / safeTotal));

  if (strategy === 'static-60-40') {
    return initEq;
  }

  if (strategy === 'rising-tent') {
    // Rising Equity Tent (Kitces/Pfau): glide from lower initial equity up to terminal equity over first 60% of retirement, then hold
    const rampProgress = Math.min(1, progress / 0.6);
    return Math.round(initEq + (termEq - initEq) * rampProgress);
  }

  // Descending traditional glidepath: linearly glide from initial equity down to terminal equity
  return Math.round(initEq + (termEq - initEq) * progress);
}

export function classifySurvivalGrade(survivalRatePct: number): DrawdownSurvivalGrade {
  if (survivalRatePct >= 92) return 'BULLETPROOF';
  if (survivalRatePct >= 80) return 'STRONG';
  if (survivalRatePct >= 65) return 'CAUTION';
  return 'AT_RISK';
}

/**
 * Deterministic 200-path 30-Year Glidepath Retirement Drawdown Simulator:
 * Evaluates Safe Withdrawal Rate (3.0%–5.5%) & dynamic equity-to-bond glidepath
 * survival under real inflation-adjusted withdrawals and Sequence-of-Returns Risk.
 */
export function runGlidepathDrawdownSimulation(
  rawInput: GlidepathInput,
): GlidepathSimulationResult {
  const startingCorpusVnd = Math.max(500_000_000, Math.round(rawInput.startingCorpusVnd));
  const safeWithdrawalRatePct = Math.min(5.5, Math.max(3.0, Number(rawInput.safeWithdrawalRatePct)));
  const retirementYears = Math.min(40, Math.max(15, Math.round(rawInput.retirementYears || 30)));
  const annualInflationPct = Math.min(10, Math.max(0, Number(rawInput.annualInflationPct)));
  const initialEquityPct = Math.min(85, Math.max(20, Math.round(rawInput.initialEquityPct)));
  const terminalEquityPct = Math.min(85, Math.max(20, Math.round(rawInput.terminalEquityPct)));
  const pathsCount = Math.min(500, Math.max(50, Math.round(rawInput.pathsCount ?? 200)));
  const seed = rawInput.seed ?? 20263030;

  const normalizedInput: GlidepathInput = {
    startingCorpusVnd,
    safeWithdrawalRatePct,
    retirementYears,
    annualInflationPct,
    strategy: rawInput.strategy,
    initialEquityPct,
    terminalEquityPct,
    pathsCount,
    seed,
  };

  // Real (inflation-adjusted) institutional return assumptions
  // Higher inflation subtly trims real bond yield
  const inflationDragOnRealBond = Math.max(0, (annualInflationPct - 3.8) * 0.12);
  const equityRealMu = 0.068;
  const equitySigma = 0.168;
  const bondRealMu = Math.max(0.012, 0.025 - inflationDragOnRealBond / 100);
  const bondSigma = 0.048;
  const corrEqBond = 0.12;

  const annualWithdrawalRealVnd = Math.round(startingCorpusVnd * (safeWithdrawalRatePct / 100));
  const initialMonthlyWithdrawalRealVnd = Math.round(annualWithdrawalRealVnd / 12);

  const rng = createSeededRng(seed);
  let spareGaussian: number | null = null;
  const drawGaussian = (): number => {
    if (spareGaussian !== null) {
      const v = spareGaussian;
      spareGaussian = null;
      return v;
    }
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    const r = Math.sqrt(-2.0 * Math.log(u1));
    const theta = 2.0 * Math.PI * u2;
    spareGaussian = r * Math.sin(theta);
    return r * Math.cos(theta);
  };

  // Precompute yearly equity weights along glidepath
  const yearlyEqPct: number[] = Array.from({ length: retirementYears + 1 }, (_, y) =>
    computeGlidepathEquityPct(
      y,
      retirementYears,
      rawInput.strategy,
      initialEquityPct,
      terminalEquityPct,
    ),
  );

  // Store real corpus values: buckets[year][pathIndex]
  const buckets: Float64Array[] = Array.from(
    { length: retirementYears + 1 },
    () => new Float64Array(pathsCount),
  );

  // Track cumulative first-5-year market return per path to measure Sequence-of-Returns stress survival
  const firstFiveYearCumShock: number[] = new Array<number>(pathsCount).fill(0);

  for (let p = 0; p < pathsCount; p += 1) {
    let corpus = startingCorpusVnd;
    buckets[0][p] = corpus;
    let earlyZSum = 0;

    for (let y = 1; y <= retirementYears; y += 1) {
      const wEq = yearlyEqPct[y - 1] / 100;
      const wBond = 1 - wEq;

      const muP = wEq * equityRealMu + wBond * bondRealMu;
      const varP =
        wEq * wEq * equitySigma * equitySigma +
        wBond * wBond * bondSigma * bondSigma +
        2 * wEq * wBond * corrEqBond * equitySigma * bondSigma;
      const sigmaP = Math.sqrt(Math.max(1e-6, varP));

      const z = drawGaussian();
      if (y <= 5) {
        earlyZSum += z;
      }

      if (corpus > 0) {
        // Withdraw annual real living expense at mid-year & compound remaining real corpus
        const afterHalfWithdraw = Math.max(0, corpus - annualWithdrawalRealVnd * 0.5);
        const growth = Math.exp(muP - 0.5 * sigmaP * sigmaP + sigmaP * z);
        corpus = Math.max(0, afterHalfWithdraw * growth - annualWithdrawalRealVnd * 0.5);
      }
      buckets[y][p] = corpus;
    }

    firstFiveYearCumShock[p] = earlyZSum;
  }

  let medianDepletionYear: number | null = null;
  let p10DepletionYear: number | null = null;

  const series: GlidepathYearlyPoint[] = [];
  for (let y = 0; y <= retirementYears; y += 1) {
    const arr = Array.from(buckets[y]);
    const sorted = [...arr].sort((a, b) => a - b);
    const p10 = Math.round(quantileSorted(sorted, 0.1));
    const p50 = Math.round(quantileSorted(sorted, 0.5));
    const p90 = Math.round(quantileSorted(sorted, 0.9));

    let alive = 0;
    for (let p = 0; p < pathsCount; p += 1) {
      if (buckets[y][p] > 0) alive += 1;
    }
    const survivalRateAtYear = Number(((alive / pathsCount) * 100).toFixed(1));

    if (y > 0 && p50 <= 0 && medianDepletionYear === null) {
      medianDepletionYear = y;
    }
    if (y > 0 && p10 <= 0 && p10DepletionYear === null) {
      p10DepletionYear = y;
    }

    const eqPct = yearlyEqPct[y];
    series.push({
      year: y,
      equityWeightPct: eqPct,
      bondWeightPct: 100 - eqPct,
      annualWithdrawalRealVnd,
      p10CorpusRealVnd: p10,
      p50CorpusRealVnd: p50,
      p90CorpusRealVnd: p90,
      survivalRatePct: survivalRateAtYear,
    });
  }

  const finalPt = series[series.length - 1];
  const survivalRatePct = finalPt.survivalRatePct;

  // Worst 25% Sequence-of-Returns early-bear paths survival
  const indexedEarly = firstFiveYearCumShock
    .map((score, idx) => ({ score, idx }))
    .sort((a, b) => a.score - b.score);
  const stressCount = Math.max(1, Math.floor(pathsCount * 0.25));
  let stressAlive = 0;
  for (let i = 0; i < stressCount; i += 1) {
    if (buckets[retirementYears][indexedEarly[i].idx] > 0) {
      stressAlive += 1;
    }
  }
  const sequenceShockSurvivalPct = Number(((stressAlive / stressCount) * 100).toFixed(1));

  return {
    input: normalizedInput,
    survivalRatePct,
    sequenceShockSurvivalPct,
    survivalGrade: classifySurvivalGrade(survivalRatePct),
    initialMonthlyWithdrawalRealVnd,
    medianTerminalWealthRealVnd: finalPt.p50CorpusRealVnd,
    p10TerminalWealthRealVnd: finalPt.p10CorpusRealVnd,
    p90TerminalWealthRealVnd: finalPt.p90CorpusRealVnd,
    medianDepletionYear,
    p10DepletionYear,
    series,
  };
}
