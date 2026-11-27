import type {
  LifeGoal,
  LifeGoalEvaluation,
  MultiGoalPlanResult,
  PortfolioMetrics,
  TaxDragYearlyPoint,
  VietnamTaxConfig,
  VietnamTaxDragResult,
  WealthSimulationResult,
  WeightMap,
} from '../types/wealth';
import { BASE_CALENDAR_YEAR } from './wealthEngine';
import { normalizeWeights } from './portfolio';

export const VIETNAM_TRANSFER_TAX_PCT = 0.1;
export const VIETNAM_DIVIDEND_WITHHOLDING_PCT = 5.0;

export const DEFAULT_VIETNAM_TAX_CONFIG: VietnamTaxConfig = {
  horizonYears: 20,
  annualTurnoverPct: 35,
  securitiesTransferTaxPct: VIETNAM_TRANSFER_TAX_PCT,
  dividendWithholdingTaxPct: VIETNAM_DIVIDEND_WITHHOLDING_PCT,
  fundTerPct: 1.65,
  optimizedTerPct: 0.3,
};

export function createDefaultLifeGoals(fireTargetRealVnd: number = 19_500_000_000): LifeGoal[] {
  return [
    {
      id: 'goal-real-estate',
      category: 'real-estate',
      title: {
        vi: 'Bất Động Sản Cao Cấp / Second Home',
        en: 'Prime Real Estate / Second Home',
      },
      targetYearOffset: 6,
      targetAmountRealVnd: 5_500_000_000,
      goalInflationPct: 4.5,
      enabled: true,
    },
    {
      id: 'goal-overseas-tuition',
      category: 'tuition',
      title: {
        vi: 'Quỹ Du Học Quốc Tế (Mỹ / Anh / Úc)',
        en: 'Overseas Tuition (US / UK / AU)',
      },
      targetYearOffset: 10,
      targetAmountRealVnd: 4_200_000_000,
      goalInflationPct: 5.5,
      enabled: true,
    },
    {
      id: 'goal-retirement',
      category: 'retirement',
      title: {
        vi: 'Quỹ Hưu Trí Sớm Private FIRE',
        en: 'Private Banking Early Retirement (FIRE)',
      },
      targetYearOffset: 20,
      targetAmountRealVnd: Math.max(5_000_000_000, Math.round(fireTargetRealVnd)),
      goalInflationPct: 3.8,
      enabled: true,
    },
  ];
}

/**
 * Models exact Vietnam securities tax & fund TER compounding drag over 10-30 years:
 * - 0.1% Securities Transfer Tax on gross sell proceeds (Circular 111/2013/TT-BTC)
 * - 5.0% Dividend & Corporate Coupon Withholding Tax (PIT)
 * - Annual Fund TER drag (retail active mutual fund vs Zenith low-cost ETF architecture)
 */
export function calculateVietnamTaxFeeDrag(params: {
  initialCapitalVnd: number;
  monthlyContributionVnd: number;
  metrics: PortfolioMetrics;
  weights: WeightMap;
  config: VietnamTaxConfig;
}): VietnamTaxDragResult {
  const { metrics, config } = params;
  const weights = normalizeWeights(params.weights);
  const initialCapitalVnd = Math.max(0, Math.round(params.initialCapitalVnd));
  const annualContributionVnd = Math.max(0, Math.round(params.monthlyContributionVnd)) * 12;

  const horizonYears = Math.min(30, Math.max(10, Math.round(config.horizonYears)));
  const annualTurnoverPct = Math.min(150, Math.max(0, config.annualTurnoverPct));
  const transferTaxPct = Math.max(0, config.securitiesTransferTaxPct);
  const dividendTaxPct = Math.max(0, config.dividendWithholdingTaxPct);
  const fundTerPct = Math.min(3.5, Math.max(0, config.fundTerPct));
  const optimizedTerPct = Math.min(fundTerPct, Math.max(0.05, config.optimizedTerPct));

  const normalizedConfig: VietnamTaxConfig = {
    horizonYears,
    annualTurnoverPct,
    securitiesTransferTaxPct: transferTaxPct,
    dividendWithholdingTaxPct: dividendTaxPct,
    fundTerPct,
    optimizedTerPct,
  };

  // Share of portfolio in listed securities subject to Vietnam 0.1% transfer tax on sells
  const taxableSecuritiesShare =
    (weights['equity-etf'] + weights['tech-ai'] + weights['vn-bonds']) / 100;

  const r = metrics.expectedReturnPct / 100;
  const divYield = metrics.dividendYieldPct / 100;

  // Annual drag rates
  const transferDragRate = (annualTurnoverPct / 100) * taxableSecuritiesShare * (transferTaxPct / 100);
  const dividendDragRate = divYield * (dividendTaxPct / 100);
  const terDragRate = fundTerPct / 100;
  const currentAnnualDragRate = transferDragRate + dividendDragRate + terDragRate;

  // Zenith Tax-Optimized structure:
  // 1) Cashflow-directed rebalancing cuts taxable sell turnover by 75% (floor 5%)
  // 2) Accumulating ETF share classes reduce taxable cash-dividend leakage by 65%
  // 3) Institutional low-cost ETF TER (default 0.30%)
  const optTurnoverPct = Math.max(5, annualTurnoverPct * 0.25);
  const optTransferDragRate =
    (optTurnoverPct / 100) * taxableSecuritiesShare * (transferTaxPct / 100);
  const optDividendDragRate = divYield * 0.35 * (dividendTaxPct / 100);
  const optTerDragRate = optimizedTerPct / 100;
  const optimizedAnnualDragRate = optTransferDragRate + optDividendDragRate + optTerDragRate;

  let grossWealth = initialCapitalVnd;
  let netWealth = initialCapitalVnd;
  let optWealth = initialCapitalVnd;

  let cumTransferTax = 0;
  let cumDividendTax = 0;
  let cumTerFee = 0;

  const series: TaxDragYearlyPoint[] = [
    {
      year: 0,
      calendarYear: BASE_CALENDAR_YEAR,
      grossWealthVnd: initialCapitalVnd,
      netWealthVnd: initialCapitalVnd,
      optimizedWealthVnd: initialCapitalVnd,
      cumulativeTransferTaxVnd: 0,
      cumulativeDividendTaxVnd: 0,
      cumulativeTerFeeVnd: 0,
      totalDragVnd: 0,
    },
  ];

  for (let y = 1; y <= horizonYears; y += 1) {
    // Mid-year cashflow approximation for annual DCA compounding
    const grossBase = grossWealth + annualContributionVnd * 0.5;
    grossWealth = Math.max(0, grossWealth + annualContributionVnd + grossBase * r);

    const netBase = netWealth + annualContributionVnd * 0.5;
    const yearTransferTax = netBase * transferDragRate;
    const yearDividendTax = netBase * dividendDragRate;
    const yearTerFee = netBase * terDragRate;
    const yearGrossReturn = netBase * r;

    cumTransferTax += yearTransferTax;
    cumDividendTax += yearDividendTax;
    cumTerFee += yearTerFee;

    netWealth = Math.max(
      0,
      netWealth + annualContributionVnd + yearGrossReturn - yearTransferTax - yearDividendTax - yearTerFee,
    );

    const optBase = optWealth + annualContributionVnd * 0.5;
    optWealth = Math.max(
      0,
      optWealth + annualContributionVnd + optBase * (r - optimizedAnnualDragRate),
    );

    series.push({
      year: y,
      calendarYear: BASE_CALENDAR_YEAR + y,
      grossWealthVnd: Math.round(grossWealth),
      netWealthVnd: Math.round(netWealth),
      optimizedWealthVnd: Math.round(optWealth),
      cumulativeTransferTaxVnd: Math.round(cumTransferTax),
      cumulativeDividendTaxVnd: Math.round(cumDividendTax),
      cumulativeTerFeeVnd: Math.round(cumTerFee),
      totalDragVnd: Math.max(0, Math.round(grossWealth - netWealth)),
    });
  }

  const finalGrossWealthVnd = Math.round(grossWealth);
  const finalNetWealthVnd = Math.round(netWealth);
  const finalOptimizedWealthVnd = Math.round(optWealth);
  const cumulativeTransferTaxVnd = Math.round(cumTransferTax);
  const cumulativeDividendTaxVnd = Math.round(cumDividendTax);
  const cumulativeTerFeeVnd = Math.round(cumTerFee);
  const directFeeAndTaxPaidVnd =
    cumulativeTransferTaxVnd + cumulativeDividendTaxVnd + cumulativeTerFeeVnd;
  const totalWealthDragVnd = Math.max(0, finalGrossWealthVnd - finalNetWealthVnd);
  const compoundingOpportunityLossVnd = Math.max(0, totalWealthDragVnd - directFeeAndTaxPaidVnd);
  const wealthDragPct =
    finalGrossWealthVnd > 0
      ? Number(((totalWealthDragVnd / finalGrossWealthVnd) * 100).toFixed(1))
      : 0;
  const zenithTaxAlphaSavedVnd = Math.max(0, finalOptimizedWealthVnd - finalNetWealthVnd);

  return {
    config: normalizedConfig,
    appliedReturnPct: metrics.expectedReturnPct,
    appliedDividendYieldPct: metrics.dividendYieldPct,
    finalGrossWealthVnd,
    finalNetWealthVnd,
    finalOptimizedWealthVnd,
    cumulativeTransferTaxVnd,
    cumulativeDividendTaxVnd,
    cumulativeTerFeeVnd,
    directFeeAndTaxPaidVnd,
    compoundingOpportunityLossVnd,
    totalWealthDragVnd,
    wealthDragPct,
    zenithTaxAlphaSavedVnd,
    currentAnnualDragBps: Math.round(currentAnnualDragRate * 10_000),
    optimizedAnnualDragBps: Math.round(optimizedAnnualDragRate * 10_000),
    series,
  };
}

/**
 * Sinking-fund PMT: required monthly real contribution to accumulate targetAmountRealVnd
 * over `years` at `realAnnualReturnPct`.
 */
export function computeRequiredMonthlySinkingDca(
  targetAmountRealVnd: number,
  years: number,
  realAnnualReturnPct: number,
): number {
  const safeTarget = Math.max(0, targetAmountRealVnd);
  const months = Math.max(12, Math.round(years) * 12);
  const rMonthly = realAnnualReturnPct / 100 / 12;

  if (Math.abs(rMonthly) < 1e-6) {
    return Math.round(safeTarget / months);
  }
  const fvFactor = (Math.pow(1 + rMonthly, months) - 1) / rMonthly;
  return Math.round(safeTarget / Math.max(1, fvFactor));
}

/**
 * Evaluates Multi-Milestone Life Goals (Retirement, Overseas Tuition, Real Estate)
 * chronologically via a sequential real-wealth waterfall against the live Monte Carlo simulation.
 */
export function evaluateMultiGoalPlan(
  goals: readonly LifeGoal[],
  simulation: WealthSimulationResult,
  expectedReturnPct: number,
): MultiGoalPlanResult {
  const series = simulation.series;
  const maxYear = series.length - 1;
  const cpiInflationPct = simulation.input.annualInflationPct;
  const realReturnPct = Math.max(1.0, expectedReturnPct - cpiInflationPct);

  const sortedGoals = [...goals].sort((a, b) => a.targetYearOffset - b.targetYearOffset);

  // Track cumulative real withdrawals from earlier enabled milestones
  let cumulativeWithdrawnRealVnd = 0;
  let totalGoalsRealVnd = 0;
  let totalGoalsNominalVnd = 0;
  let fullyFundedCount = 0;
  let totalEnabledCount = 0;

  const evaluations: LifeGoalEvaluation[] = sortedGoals.map((goal) => {
    const clampedYear = Math.min(maxYear, Math.max(1, Math.round(goal.targetYearOffset)));
    const targetCalendarYear = BASE_CALENDAR_YEAR + Math.round(goal.targetYearOffset);
    const futureCostNominalVnd = Math.round(
      goal.targetAmountRealVnd * Math.pow(1 + goal.goalInflationPct / 100, goal.targetYearOffset),
    );

    const refPoint = series[clampedYear] ?? series[series.length - 1];
    // Extrapolate gently if goal targetYearOffset exceeds current simulation horizon
    const extraYears = Math.max(0, goal.targetYearOffset - maxYear);
    const extraGrowth = Math.pow(1 + realReturnPct / 100, extraYears);
    const grossP50Real = refPoint.p50Real * extraGrowth;
    const grossP10Real = refPoint.p10Real * extraGrowth;

    const availableCorpusP50RealVnd = Math.max(0, Math.round(grossP50Real - cumulativeWithdrawnRealVnd));
    const availableCorpusP10RealVnd = Math.max(0, Math.round(grossP10Real - cumulativeWithdrawnRealVnd));

    const fundedRatioPct =
      goal.targetAmountRealVnd > 0
        ? Number(((availableCorpusP50RealVnd / goal.targetAmountRealVnd) * 100).toFixed(1))
        : 100;

    const shortfallRealVnd = Math.max(0, Math.round(goal.targetAmountRealVnd - availableCorpusP50RealVnd));
    const requiredMonthlyDcaVnd = computeRequiredMonthlySinkingDca(
      goal.targetAmountRealVnd,
      goal.targetYearOffset,
      realReturnPct,
    );

    const status: 'FULLY_FUNDED' | 'ON_TRACK' | 'GAP' =
      fundedRatioPct >= 100 ? 'FULLY_FUNDED' : fundedRatioPct >= 75 ? 'ON_TRACK' : 'GAP';

    if (goal.enabled) {
      totalEnabledCount += 1;
      totalGoalsRealVnd += goal.targetAmountRealVnd;
      totalGoalsNominalVnd += futureCostNominalVnd;
      if (status === 'FULLY_FUNDED') {
        fullyFundedCount += 1;
      }
      // Retirement is a perpetual corpus (SWR), whereas tuition & real estate are capital outlays
      if (goal.category !== 'retirement') {
        cumulativeWithdrawnRealVnd += Math.min(availableCorpusP50RealVnd, goal.targetAmountRealVnd);
      }
    }

    return {
      goal,
      targetCalendarYear,
      futureCostNominalVnd,
      availableCorpusP50RealVnd,
      availableCorpusP10RealVnd,
      fundedRatioPct,
      shortfallRealVnd,
      requiredMonthlyDcaVnd,
      status,
    };
  });

  // Build yearly waterfall trajectory showing non-retirement milestone capital outlays
  const outlayByYear = new Map<number, number>();
  for (const g of goals) {
    if (!g.enabled || g.category === 'retirement') continue;
    const yr = Math.min(maxYear, Math.max(1, Math.round(g.targetYearOffset)));
    outlayByYear.set(yr, (outlayByYear.get(yr) ?? 0) + g.targetAmountRealVnd);
  }

  let runningOutlays = 0;
  const waterfallYears = series.map((pt) => {
    const withdrawal = outlayByYear.get(pt.year) ?? 0;
    runningOutlays += withdrawal;
    return {
      year: pt.year,
      calendarYear: pt.calendarYear,
      baselineP50RealVnd: Math.round(pt.p50Real),
      postGoalsP50RealVnd: Math.max(0, Math.round(pt.p50Real - runningOutlays)),
      milestoneWithdrawalRealVnd: withdrawal,
    };
  });

  const finalWaterfall = waterfallYears[waterfallYears.length - 1];
  const residualWealthRealVnd = finalWaterfall ? finalWaterfall.postGoalsP50RealVnd : 0;

  const overallFundingRatioPct =
    totalGoalsRealVnd > 0
      ? Number(
          Math.min(
            200,
            (simulation.finalPoint.p50Real / totalGoalsRealVnd) * 100,
          ).toFixed(1),
        )
      : 100;

  return {
    evaluations,
    totalGoalsRealVnd,
    totalGoalsNominalVnd,
    overallFundingRatioPct,
    fullyFundedCount,
    totalEnabledCount,
    residualWealthRealVnd,
    waterfallYears,
  };
}
