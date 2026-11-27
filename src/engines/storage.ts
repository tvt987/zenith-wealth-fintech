import type { SavedWealthPlan } from '../types/wealth';
import { DEFAULT_SIMULATION_INPUT } from './wealthEngine';
import { createDefaultHoldings, createDefaultWeights } from './portfolio';

export const SAVED_PLANS_STORAGE_KEY = 'zenith_wealth_saved_plans_v1';

export function getSeededPlans(): SavedWealthPlan[] {
  return [
    {
      id: 'plan-saigon-fire-2046',
      name: 'Saigon Executive FIRE 2046',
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
      summaryP50RealVnd: 20_800_000_000,
      summarySuccessPct: 68.5,
      summarySharpe: 0.57,
    },
    {
      id: 'plan-global-tech-alpha',
      name: 'Global Tech Sovereign Vault',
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
      summaryP50RealVnd: 42_600_000_000,
      summarySuccessPct: 81.0,
      summarySharpe: 0.55,
    },
  ];
}

export function loadSavedPlans(): SavedWealthPlan[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return getSeededPlans();
  }
  try {
    const raw = window.localStorage.getItem(SAVED_PLANS_STORAGE_KEY);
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
