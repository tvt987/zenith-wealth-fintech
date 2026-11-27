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
  maxSharpe: FrontierPoint;
  minVolatility: FrontierPoint;
  assetPoints: Array<{
    id: AssetClassId;
    ticker: string;
    shortName: LocalizedText;
    volatilityPct: number;
    expectedReturnPct: number;
    color: string;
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
  savedAtIso: string;
  simulationInput: WealthSimulationInput;
  targetWeights: WeightMap;
  currentHoldings: HoldingsMap;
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
