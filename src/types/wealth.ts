export type Locale = 'vi' | 'en';
export type Currency = 'VND' | 'USD';
export type Theme = 'dark' | 'light';

export type RiskProfileId = 'conservative' | 'balanced' | 'high-alpha' | 'portfolio';

export type AssetClassId =
  | 'equity-etf'
  | 'tech-ai'
  | 'vn-bonds'
  | 'gold-commodities'
  | 'cash-reserve';

export interface LocalizedText {
  vi: string;
  en: string;
}

export interface RiskProfileSpec {
  id: Exclude<RiskProfileId, 'portfolio'>;
  name: LocalizedText;
  subtitle: LocalizedText;
  expectedReturnPct: number;
  volatilityPct: number;
  tag: string;
}

export interface WealthSimulationInput {
  initialCapitalVnd: number;
  monthlyContributionVnd: number;
  horizonYears: number;
  annualInflationPct: number;
  safeWithdrawalRatePct: number;
  monthlyRetirementExpenseVnd: number;
  riskProfile: RiskProfileId;
  customExpectedReturnPct?: number;
  customVolatilityPct?: number;
  pathsCount?: number;
  seed?: number;
}

export interface YearlyPercentilePoint {
  year: number;
  calendarYear: number;
  totalContributedVnd: number;
  p10Nominal: number;
  p50Nominal: number;
  p90Nominal: number;
  p10Real: number;
  p50Real: number;
  p90Real: number;
  fireTargetReal: number;
  fireTargetNominal: number;
}

export interface WealthSimulationResult {
  input: WealthSimulationInput;
  appliedReturnPct: number;
  appliedVolatilityPct: number;
  pathsCount: number;
  seed: number;
  computeMs: number;
  fireTargetRealVnd: number;
  fireTargetNominalFinalVnd: number;
  successProbabilityPct: number;
  fireYearP50: number | null;
  fireYearP10: number | null;
  fireYearP90: number | null;
  finalPoint: YearlyPercentilePoint;
  safeMonthlyIncomeRealVnd: number;
  safeMonthlyIncomeNominalVnd: number;
  totalCompoundingAlphaVnd: number;
  series: YearlyPercentilePoint[];
  samplePathsNominal: number[][];
  samplePathsReal: number[][];
}

export interface AssetClassSpec {
  id: AssetClassId;
  ticker: string;
  name: LocalizedText;
  shortName: LocalizedText;
  benchmark: string;
  expectedReturnPct: number;
  volatilityPct: number;
  dividendYieldPct: number;
  color: string;
  defaultWeightPct: number;
  defaultHoldingVnd: number;
}

export type WeightMap = Record<AssetClassId, number>;
export type HoldingsMap = Record<AssetClassId, number>;

export interface PortfolioMetrics {
  expectedReturnPct: number;
  volatilityPct: number;
  sharpeRatio: number;
  dividendYieldPct: number;
  estimatedMaxDrawdownPct: number;
  diversificationRatio: number;
  riskFreeRatePct: number;
}

export interface FrontierPoint {
  id: string;
  label?: string;
  volatilityPct: number;
  expectedReturnPct: number;
  sharpeRatio: number;
  weights: WeightMap;
  isFrontier: boolean;
}

export interface EfficientFrontierData {
  cloud: FrontierPoint[];
  frontierCurve: FrontierPoint[];
  frontierPortfolios: FrontierPoint[];
  maxSharpe: FrontierPoint;
  minVolatility: FrontierPoint;
  minVariance: FrontierPoint;
  riskFreeRatePct: number;
  assetPoints: Array<{
    id: AssetClassId;
    ticker: string;
    shortName: LocalizedText;
    volatilityPct: number;
    expectedReturnPct: number;
    color: string;
  }>;
}

export interface FrontierEfficiencyGap {
  sharpeGain: number;
  returnGainAtSameVolPct: number;
  efficiencyScorePct: number;
  nearestFrontierPoint: FrontierPoint;
  isOptimalSharpe: boolean;
}

export type CrisisRegimeId = 'gfc-2008' | 'covid-2020' | 'vn-bear-2022' | 'rate-spike-400bps';

export type ResilienceGrade = 'FORTRESS' | 'RESILIENT' | 'MODERATE' | 'FRAGILE';

export interface CrisisRegimeSpec {
  id: CrisisRegimeId;
  code: string;
  period: string;
  name: LocalizedText;
  summary: LocalizedText;
  troughMonth: number;
  recoveryVelocityMultiplier: number;
  shocks: Record<AssetClassId, number>;
}

export interface CrisisReplayPoint {
  month: number;
  portfolioIndex: number;
  benchmarkIndex: number;
  maxSharpeIndex: number;
  portfolioDrawdownPct: number;
}

export interface AssetShockAttribution {
  assetId: AssetClassId;
  ticker: string;
  name: LocalizedText;
  color: string;
  weightPct: number;
  regimeShockPct: number;
  contributionPct: number;
  contributionVnd: number;
}

export interface CrisisSimulationResult {
  regime: CrisisRegimeSpec;
  portfolioImpactPct: number;
  maxDrawdownPct: number;
  benchmarkDrawdownPct: number;
  maxSharpeDrawdownPct: number;
  drawdownProtectedPct: number;
  estimatedLossVnd: number;
  troughValueVnd: number;
  recoveryMonths: number;
  benchmarkRecoveryMonths: number;
  defensiveBufferVnd: number;
  defensiveBufferWeightPct: number;
  expenseRunwayMonths: number;
  cashBufferResilienceScore: number;
  resilienceGrade: ResilienceGrade;
  monthlyPath: CrisisReplayPoint[];
  assetAttribution: AssetShockAttribution[];
}

export interface StressTestSuiteResult {
  regimes: CrisisSimulationResult[];
  averageResilienceScore: number;
  overallGrade: ResilienceGrade;
  worstRegimeId: CrisisRegimeId;
  bestProtectedRegimeId: CrisisRegimeId;
}

export interface VietnamTaxConfig {
  horizonYears: number;
  annualTurnoverPct: number;
  securitiesTransferTaxPct: number;
  dividendWithholdingTaxPct: number;
  fundTerPct: number;
  optimizedTerPct: number;
}

export interface TaxDragYearlyPoint {
  year: number;
  calendarYear: number;
  grossWealthVnd: number;
  netWealthVnd: number;
  optimizedWealthVnd: number;
  cumulativeTransferTaxVnd: number;
  cumulativeDividendTaxVnd: number;
  cumulativeTerFeeVnd: number;
  totalDragVnd: number;
}

export interface VietnamTaxDragResult {
  config: VietnamTaxConfig;
  appliedReturnPct: number;
  appliedDividendYieldPct: number;
  finalGrossWealthVnd: number;
  finalNetWealthVnd: number;
  finalOptimizedWealthVnd: number;
  cumulativeTransferTaxVnd: number;
  cumulativeDividendTaxVnd: number;
  cumulativeTerFeeVnd: number;
  directFeeAndTaxPaidVnd: number;
  compoundingOpportunityLossVnd: number;
  totalWealthDragVnd: number;
  wealthDragPct: number;
  zenithTaxAlphaSavedVnd: number;
  currentAnnualDragBps: number;
  optimizedAnnualDragBps: number;
  series: TaxDragYearlyPoint[];
}

export type LifeGoalCategory = 'retirement' | 'tuition' | 'real-estate';

export interface LifeGoal {
  id: string;
  category: LifeGoalCategory;
  title: LocalizedText;
  targetYearOffset: number;
  targetAmountRealVnd: number;
  goalInflationPct: number;
  enabled: boolean;
}

export interface LifeGoalEvaluation {
  goal: LifeGoal;
  targetCalendarYear: number;
  futureCostNominalVnd: number;
  availableCorpusP50RealVnd: number;
  availableCorpusP10RealVnd: number;
  fundedRatioPct: number;
  shortfallRealVnd: number;
  requiredMonthlyDcaVnd: number;
  status: 'FULLY_FUNDED' | 'ON_TRACK' | 'GAP';
}

export interface MultiGoalPlanResult {
  evaluations: LifeGoalEvaluation[];
  totalGoalsRealVnd: number;
  totalGoalsNominalVnd: number;
  overallFundingRatioPct: number;
  fullyFundedCount: number;
  totalEnabledCount: number;
  residualWealthRealVnd: number;
  waterfallYears: Array<{
    year: number;
    calendarYear: number;
    baselineP50RealVnd: number;
    postGoalsP50RealVnd: number;
    milestoneWithdrawalRealVnd: number;
  }>;
}

export interface RebalanceTicket {
  assetId: AssetClassId;
  ticker: string;
  name: LocalizedText;
  color: string;
  currentAmountVnd: number;
  currentWeightPct: number;
  targetWeightPct: number;
  targetAmountVnd: number;
  deltaVnd: number;
  driftPct: number;
  action: 'BUY' | 'SELL' | 'HOLD';
}

export interface RebalanceSummary {
  totalPortfolioVnd: number;
  totalBuyVnd: number;
  totalSellVnd: number;
  netDeltaVnd: number;
  maxAbsDriftPct: number;
  turnoverPct: number;
  tickets: RebalanceTicket[];
}

export interface AdvisoryTier {
  id: string;
  code: string;
  badge: LocalizedText;
  name: LocalizedText;
  cadence: LocalizedText;
  aumRange: LocalizedText;
  feeVnd: number;
  highlighted?: boolean;
  deliverables: LocalizedText[];
}

export interface SavedWealthPlan {
  id: string;
  name: string;
  clientTier?: string;
  savedAtIso: string;
  simulationInput: WealthSimulationInput;
  targetWeights: WeightMap;
  currentHoldings: HoldingsMap;
  taxConfig?: VietnamTaxConfig;
  lifeGoals?: LifeGoal[];
  summaryP50RealVnd: number;
  summarySuccessPct: number;
  summarySharpe: number;
}

export interface BookingConfirmation {
  referenceCode: string;
  tierId: string;
  tierName: LocalizedText;
  clientName: string;
  clientEmail: string;
  aumBracket: string;
  preferredDate: string;
  feeVnd: number;
  vietQrPayload: string;
  createdAtIso: string;
}

/* ============================================================================
 * Zenith Wealth v3.0 — Multi-Currency FX Hedging, Tax-Loss Harvesting &
 * 30-Year Sequence-of-Returns Glidepath Retirement Drawdown Types
 * ============================================================================ */

export type CurrencySleeveId = 'VND' | 'USD' | 'EUR' | 'XAU_SJC';

export interface CurrencySleeveExposure {
  id: CurrencySleeveId;
  label: LocalizedText;
  instrument: string;
  weightPct: number;
  baseValueVnd: number;
  fxShockPct: number;
  hedgeable: boolean;
  effectiveHedgePct: number;
  unhedgedPnlVnd: number;
  hedgedPnlVnd: number;
  carryCostVnd: number;
  netHedgedPnlVnd: number;
  color: string;
}

export interface FxHedgeConfig {
  portfolioAumVnd: number;
  usdVndShockPct: number; // -15% to +20%
  goldShockPct: number; // -15% to +20%
  eurVndShockPct: number; // -15% to +20%
  forwardHedgeRatioPct: number; // 0% to 100%
  annualCarryCostBps: number; // forward points / rate differential carry cost
  sleeveWeightsPct: Record<CurrencySleeveId, number>;
}

export interface FxHedgeSimulationResult {
  config: FxHedgeConfig;
  sleeves: CurrencySleeveExposure[];
  totalForeignFxExposureVnd: number;
  hedgedNotionalVnd: number;
  unhedgedPnlVnd: number;
  hedgedGrossPnlVnd: number;
  forwardCarryCostVnd: number;
  netHedgedPnlVnd: number;
  hedgeProtectionDeltaVnd: number;
  unhedgedFxVolPct: number;
  hedgedFxVolPct: number;
  volReductionPct: number;
  fxVar95UnhedgedVnd: number;
  fxVar95HedgedVnd: number;
}

export interface TaxLotPosition {
  id: string;
  ticker: string;
  name: LocalizedText;
  replacementTicker: string;
  replacementName: LocalizedText;
  sleeve: CurrencySleeveId;
  costBasisVnd: number;
  marketValueVnd: number;
  holdingDays: number;
  recentPurchaseWithin30d: boolean;
  pairCorrelation: number;
}

export interface TaxHarvestLotEvaluation {
  lot: TaxLotPosition;
  unrealizedPnlVnd: number;
  unrealizedPnlPct: number;
  eligibleForHarvest: boolean;
  washSaleBlocked: boolean;
  reasonCode: 'HARVEST_READY' | 'WASH_SALE_LOCK' | 'UNREALIZED_GAIN' | 'DE_MINIMIS';
  grossTaxSavingsVnd: number;
  executionCostVnd: number;
  netTaxSavingsVnd: number;
}

export interface TaxLossHarvestingResult {
  taxRatePct: number;
  portfolioAumVnd: number;
  enabled: boolean;
  lots: TaxHarvestLotEvaluation[];
  harvestedLotsCount: number;
  washSaleBlockedCount: number;
  totalHarvestableLossVnd: number;
  grossTaxSavingsVnd: number;
  totalExecutionCostVnd: number;
  netTaxAlphaVnd: number;
  netTaxAlphaUsd: number;
  netTaxAlphaBps: number;
  compounded10YrTaxAlphaVnd: number;
}

export type GlidepathStrategyId = 'rising-tent' | 'descending' | 'static-60-40';

export interface GlidepathInput {
  startingCorpusVnd: number;
  safeWithdrawalRatePct: number; // 3.0% to 5.5%
  retirementYears: number; // default 30
  annualInflationPct: number;
  strategy: GlidepathStrategyId;
  initialEquityPct: number; // 30% to 80%
  terminalEquityPct: number; // 20% to 80%
  pathsCount?: number;
  seed?: number;
}

export interface GlidepathYearlyPoint {
  year: number;
  equityWeightPct: number;
  bondWeightPct: number;
  annualWithdrawalRealVnd: number;
  p10CorpusRealVnd: number;
  p50CorpusRealVnd: number;
  p90CorpusRealVnd: number;
  survivalRatePct: number;
}

export type DrawdownSurvivalGrade = 'BULLETPROOF' | 'STRONG' | 'CAUTION' | 'AT_RISK';

export interface GlidepathSimulationResult {
  input: GlidepathInput;
  survivalRatePct: number;
  sequenceShockSurvivalPct: number;
  survivalGrade: DrawdownSurvivalGrade;
  initialMonthlyWithdrawalRealVnd: number;
  medianTerminalWealthRealVnd: number;
  p10TerminalWealthRealVnd: number;
  p90TerminalWealthRealVnd: number;
  medianDepletionYear: number | null;
  p10DepletionYear: number | null;
  series: GlidepathYearlyPoint[];
}

/* ============================================================================
 * Zenith Wealth v4.0 — Generational Wealth Transfer, Family Trust &
 * Estate Liquidity Simulator Types
 * ============================================================================ */

export type EstateHeirCount = 2 | 3 | 4;

export type EstateLiquidityGrade = 'SOVEREIGN' | 'ADEQUATE' | 'TIGHT' | 'ILLIQUID_RISK';

export interface EstateTransferInput {
  estateAumVnd: number;
  heirsCount: EstateHeirCount;
  heirSharesPct: number[];
  philanthropyPct: number; // 0% to 20%
  horizonYears: number; // 10 to 30
  annualReturnPct: number; // 4% to 15%
  dividendYieldPct: number; // 0% to 6%
  annualInflationPct: number; // 1.5% to 8%
  liquidityReservePct: number; // 5% to 35%
  directTransferFeePct: number; // 1% to 15%
  marketImpactSlippagePct: number; // 0.5% to 10%
  trustSetupFeePct: number; // 0.2% to 3%
  trustAnnualAdminBps: number; // 15 to 150 bps
  annualDistributionRatePct: number; // 0% to 5%
}

export interface EstateHeirAllocation {
  index: number;
  id: string;
  label: LocalizedText;
  sharePct: number;
  color: string;
  initialAllocationVnd: number;
  directFinalRealVnd: number;
  trustFinalRealVnd: number;
  trustAdvantageRealVnd: number;
  annualRealStipendVnd: number;
}

export interface PhilanthropyEndowmentResult {
  sharePct: number;
  color: string;
  initialAllocationVnd: number;
  directFinalRealVnd: number;
  trustFinalRealVnd: number;
  trustAdvantageRealVnd: number;
  annualRealGrantVnd: number;
}

export interface EstateYearlyPoint {
  year: number;
  calendarYear: number;
  directNominalVnd: number;
  directRealVnd: number;
  trustNominalVnd: number;
  trustRealVnd: number;
  realAdvantageVnd: number;
  inflationErosionVnd: number;
  cumulativeTrustDistributionsRealVnd: number;
}

export interface EstateTransferResult {
  input: EstateTransferInput;
  normalizedHeirSharesPct: number[];
  normalizedPhilanthropyPct: number;
  heirs: EstateHeirAllocation[];
  philanthropy: PhilanthropyEndowmentResult;
  directTransferFeeVnd: number;
  directMarketImpactVnd: number;
  directUpfrontFrictionVnd: number;
  trustSetupFeeVnd: number;
  upfrontFeeSavingsVnd: number;
  directStartCorpusVnd: number;
  trustStartCorpusVnd: number;
  finalDirectNominalVnd: number;
  finalDirectRealVnd: number;
  finalTrustNominalVnd: number;
  finalTrustRealVnd: number;
  netRealWealthPreservedVnd: number;
  netRealWealthUpliftPct: number;
  totalInflationErosionVnd: number;
  cumulativeTrustDistributionsRealVnd: number;
  immediateLiquidityReserveVnd: number;
  requiredTransitionLiquidityVnd: number;
  liquidityCoverageRatio: number;
  liquidityGrade: EstateLiquidityGrade;
  blendedGrossReturnPct: number;
  directNetNominalReturnPct: number;
  trustNetNominalReturnPct: number;
  series: EstateYearlyPoint[];
}
