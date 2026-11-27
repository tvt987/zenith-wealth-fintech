import type { SavedWealthPlan } from '../types/wealth';
import { DEFAULT_SIMULATION_INPUT } from './wealthEngine';
import { createDefaultHoldings, createDefaultWeights } from './portfolio';
import { DEFAULT_VIETNAM_TAX_CONFIG, createDefaultLifeGoals } from './taxGoalsEngine';

export const SAVED_PLANS_STORAGE_KEY = 'zenith_wealth_client_profiles_v2';
const LEGACY_PLANS_STORAGE_KEY = 'zenith_wealth_saved_plans_v1';

export function getSeededPlans(): SavedWealthPlan[] {
  return [
    {
      id: 'plan-saigon-fire-2046',
      name: 'Saigon Executive FIRE 2046',
      clientTier: 'PRIVATE VIP PRO',
      savedAtIso: '2026-11-24T09:30:00.000Z',
      simulationInput: {
        ...DEFAULT_SIMULATION_INPUT,
        initialCapitalVnd: 1_200_000_000,
        monthlyContributionVnd: 45_000_000,
        horizonYears: 20,
        annualInflationPct: 3.8,
        safeWithdrawalRatePct: 4.0,
        monthlyRetirementExpenseVnd: 65_000_000,
        riskProfile: 'balanced',
      },
      targetWeights: createDefaultWeights(),
      currentHoldings: createDefaultHoldings(),
      taxConfig: { ...DEFAULT_VIETNAM_TAX_CONFIG },
      lifeGoals: createDefaultLifeGoals(19_500_000_000),
      summaryP50RealVnd: 20_800_000_000,
      summarySuccessPct: 68.5,
      summarySharpe: 0.57,
    },
    {
      id: 'plan-global-tech-alpha',
      name: 'Global Tech Sovereign Vault',
      clientTier: 'SOVEREIGN DESK',
      savedAtIso: '2026-11-26T14:15:00.000Z',
      simulationInput: {
        ...DEFAULT_SIMULATION_INPUT,
        initialCapitalVnd: 2_500_000_000,
        monthlyContributionVnd: 70_000_000,
        horizonYears: 18,
        annualInflationPct: 3.5,
        safeWithdrawalRatePct: 3.8,
        monthlyRetirementExpenseVnd: 95_000_000,
        riskProfile: 'high-alpha',
      },
      targetWeights: {
        'equity-etf': 32,
        'tech-ai': 40,
        'vn-bonds': 14,
        'gold-commodities': 10,
        'cash-reserve': 4,
      },
      currentHoldings: {
        'equity-etf': 950_000_000,
        'tech-ai': 1_250_000_000,
        'vn-bonds': 220_000_000,
        'gold-commodities': 180_000_000,
        'cash-reserve': 100_000_000,
      },
      taxConfig: {
        ...DEFAULT_VIETNAM_TAX_CONFIG,
        horizonYears: 18,
        annualTurnoverPct: 45,
        fundTerPct: 1.85,
      },
      lifeGoals: createDefaultLifeGoals(30_000_000_000),
      summaryP50RealVnd: 42_600_000_000,
      summarySuccessPct: 81.0,
      summarySharpe: 0.55,
    },
    {
      id: 'plan-family-tuition-estate',
      name: 'Family Office · Tuition & Estate Shield',
      clientTier: 'FAMILY OFFICE',
      savedAtIso: '2026-11-27T08:00:00.000Z',
      simulationInput: {
        ...DEFAULT_SIMULATION_INPUT,
        initialCapitalVnd: 4_800_000_000,
        monthlyContributionVnd: 90_000_000,
        horizonYears: 22,
        annualInflationPct: 3.8,
        safeWithdrawalRatePct: 3.6,
        monthlyRetirementExpenseVnd: 110_000_000,
        riskProfile: 'portfolio',
      },
      targetWeights: {
        'equity-etf': 24,
        'tech-ai': 14,
        'vn-bonds': 34,
        'gold-commodities': 18,
        'cash-reserve': 10,
      },
      currentHoldings: {
        'equity-etf': 1_250_000_000,
        'tech-ai': 780_000_000,
        'vn-bonds': 1_520_000_000,
        'gold-commodities': 800_000_000,
        'cash-reserve': 450_000_000,
      },
      taxConfig: {
        ...DEFAULT_VIETNAM_TAX_CONFIG,
        horizonYears: 22,
        annualTurnoverPct: 25,
        fundTerPct: 1.45,
      },
      lifeGoals: [
        {
          id: 'goal-real-estate',
          category: 'real-estate',
          title: { vi: 'Biệt Thự Thủ Thiêm / Villa Biển', en: 'Thu Thiem / Coastal Villa' },
          targetYearOffset: 5,
          targetAmountRealVnd: 8_000_000_000,
          goalInflationPct: 4.5,
          enabled: true,
        },
        {
          id: 'goal-overseas-tuition',
          category: 'tuition',
          title: { vi: 'Du Học Ivy League / Oxford (4 Năm)', en: 'Ivy League / Oxford Tuition (4 Yrs)' },
          targetYearOffset: 9,
          targetAmountRealVnd: 6_000_000_000,
          goalInflationPct: 5.5,
          enabled: true,
        },
        {
          id: 'goal-retirement',
          category: 'retirement',
          title: { vi: 'Quỹ Hưu Trí Gia Tộc Vĩnh Viễn', en: 'Perpetual Family Retirement Corpus' },
          targetYearOffset: 22,
          targetAmountRealVnd: 36_600_000_000,
          goalInflationPct: 3.8,
          enabled: true,
        },
      ],
      summaryP50RealVnd: 51_400_000_000,
      summarySuccessPct: 86.5,
      summarySharpe: 0.62,
    },
  ];
}

export function loadSavedPlans(): SavedWealthPlan[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return getSeededPlans();
  }
  try {
    const raw =
      window.localStorage.getItem(SAVED_PLANS_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_PLANS_STORAGE_KEY);
    if (!raw) {
      return getSeededPlans();
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return getSeededPlans();
    }
    return parsed as SavedWealthPlan[];
  } catch {
    return getSeededPlans();
  }
}

export function persistSavedPlans(plans: SavedWealthPlan[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(SAVED_PLANS_STORAGE_KEY, JSON.stringify(plans));
  } catch {
    // Gracefully ignore quota / private mode storage restrictions
  }
}
