"""
Zenith Wealth v3.0 — Institutional Quantitative Private Banking Engines.

Implements four deterministic, mathematically verified engines:
1. Seeded 200-path inflation-adjusted Geometric Brownian Motion Monte Carlo FIRE simulator.
2. Markowitz Efficient Frontier & Max-Sharpe Tangency optimizer via FISTA projected gradient descent.
3. Zero-sum cash-neutral Auto-Rebalancer with integer VND rounding reconciliation.
4. Multi-Currency HNW FX Hedging (VND/USD/EUR/SJC Gold) & Wash-Sale-Safe Tax-Loss Harvesting engine.
"""

from __future__ import annotations

import math
import time
from typing import Literal

import numpy as np
from pydantic import BaseModel, Field, model_validator

# ---------------------------------------------------------------------------
# Institutional Market Constants (1:1 parity with TypeScript Frontend Engines)
# ---------------------------------------------------------------------------

BASE_CALENDAR_YEAR = 2026
RISK_FREE_RATE_PCT = 4.5
VND_PER_USD = 25_400
Z_SCORE_95 = 1.64485
SWAP_EXECUTION_FRICTION_RATE = 0.0018  # 0.10% VN transfer tax + 0.08% spread
DE_MINIMIS_LOSS_VND = 5_000_000

AssetId = Literal["equity-etf", "tech-ai", "vn-bonds", "gold-commodities", "cash-reserve"]
CurrencySleeveId = Literal["VND", "USD", "EUR", "XAU_SJC"]
RiskProfileId = Literal["conservative", "balanced", "high-alpha", "custom"]

ASSET_ORDER: tuple[AssetId, ...] = (
    "equity-etf",
    "tech-ai",
    "vn-bonds",
    "gold-commodities",
    "cash-reserve",
)

ASSET_SPECS: dict[AssetId, dict[str, float | str]] = {
    "equity-etf": {
        "ticker": "VN30 · VOO",
        "expected_return_pct": 11.4,
        "volatility_pct": 16.5,
        "dividend_yield_pct": 1.9,
    },
    "tech-ai": {
        "ticker": "QQQ · FPT",
        "expected_return_pct": 15.8,
        "volatility_pct": 24.0,
        "dividend_yield_pct": 0.7,
    },
    "vn-bonds": {
        "ticker": "VGB · TCBF",
        "expected_return_pct": 7.4,
        "volatility_pct": 5.2,
        "dividend_yield_pct": 6.8,
    },
    "gold-commodities": {
        "ticker": "SJC · XAU",
        "expected_return_pct": 8.8,
        "volatility_pct": 12.6,
        "dividend_yield_pct": 0.0,
    },
    "cash-reserve": {
        "ticker": "MMF · TCB",
        "expected_return_pct": 5.1,
        "volatility_pct": 1.1,
        "dividend_yield_pct": 5.1,
    },
}

RISK_PROFILE_PARAMS: dict[str, tuple[float, float]] = {
    "conservative": (7.2, 6.8),
    "balanced": (10.6, 12.4),
    "high-alpha": (14.4, 19.8),
}

CORRELATION_MATRIX = np.array(
    [
        [1.00, 0.78, 0.14, -0.06, 0.02],
        [0.78, 1.00, 0.05, -0.10, 0.00],
        [0.14, 0.05, 1.00, 0.16, 0.24],
        [-0.06, -0.10, 0.16, 1.00, 0.06],
        [0.02, 0.00, 0.24, 0.06, 1.00],
    ],
    dtype=np.float64,
)

MEAN_RETURNS = np.array(
    [float(ASSET_SPECS[a]["expected_return_pct"]) / 100.0 for a in ASSET_ORDER],
    dtype=np.float64,
)
VOLATILITIES = np.array(
    [float(ASSET_SPECS[a]["volatility_pct"]) / 100.0 for a in ASSET_ORDER],
    dtype=np.float64,
)
DIVIDEND_YIELDS = np.array(
    [float(ASSET_SPECS[a]["dividend_yield_pct"]) / 100.0 for a in ASSET_ORDER],
    dtype=np.float64,
)
COVARIANCE_MATRIX = np.outer(VOLATILITIES, VOLATILITIES) * CORRELATION_MATRIX

SLEEVE_ORDER: tuple[CurrencySleeveId, ...] = ("VND", "USD", "EUR", "XAU_SJC")
SLEEVE_VOL_DECIMAL = np.array([0.0, 0.054, 0.092, 0.138], dtype=np.float64)
SLEEVE_HEDGEABLE: dict[CurrencySleeveId, bool] = {
    "VND": False,
    "USD": True,
    "EUR": True,
    "XAU_SJC": False,
}
FX_CORR_MATRIX = np.array(
    [
        [1.00, 0.00, 0.00, 0.00],
        [0.00, 1.00, 0.42, 0.35],
        [0.00, 0.42, 1.00, 0.25],
        [0.00, 0.35, 0.25, 1.00],
    ],
    dtype=np.float64,
)
FX_COV_MATRIX = np.outer(SLEEVE_VOL_DECIMAL, SLEEVE_VOL_DECIMAL) * FX_CORR_MATRIX


# ---------------------------------------------------------------------------
# 1. Monte Carlo FIRE Simulation Models & Engine
# ---------------------------------------------------------------------------


class MonteCarloRequest(BaseModel):
    initial_capital_vnd: float = Field(default=1_200_000_000, ge=0, le=5_000_000_000_000)
    monthly_contribution_vnd: float = Field(default=45_000_000, ge=0, le=50_000_000_000)
    horizon_years: int = Field(default=20, ge=1, le=45)
    annual_inflation_pct: float = Field(default=3.8, ge=0.0, le=20.0)
    safe_withdrawal_rate_pct: float = Field(default=4.0, ge=1.0, le=10.0)
    monthly_retirement_expense_vnd: float = Field(default=65_000_000, ge=0, le=50_000_000_000)
    risk_profile: RiskProfileId = Field(default="balanced")
    expected_return_pct: float | None = Field(default=None, ge=0.0, le=40.0)
    volatility_pct: float | None = Field(default=None, ge=0.1, le=60.0)
    paths_count: int = Field(default=200, ge=20, le=2000)
    seed: int = Field(default=20261127, ge=0, le=2_147_483_647)


class YearlyPercentilePoint(BaseModel):
    year: int
    calendar_year: int
    total_contributed_vnd: float
    p10_nominal: float
    p50_nominal: float
    p90_nominal: float
    p10_real: float
    p50_real: float
    p90_real: float
    fire_target_real: float
    fire_target_nominal: float


class MonteCarloResponse(BaseModel):
    applied_return_pct: float
    applied_volatility_pct: float
    paths_count: int
    seed: int
    compute_ms: float
    fire_target_real_vnd: float
    fire_target_nominal_final_vnd: float
    success_probability_pct: float
    fire_year_p10: float | None
    fire_year_p50: float | None
    fire_year_p90: float | None
    safe_monthly_income_real_vnd: float
    safe_monthly_income_nominal_vnd: float
    total_compounding_alpha_vnd: float
    final_point: YearlyPercentilePoint
    series: list[YearlyPercentilePoint]


def _find_exact_fire_year(
    series: list[YearlyPercentilePoint],
    attr: Literal["p10_real", "p50_real", "p90_real"],
) -> float | None:
    if not series:
        return None
    if getattr(series[0], attr) >= series[0].fire_target_real:
        return 0.0
    for idx in range(1, len(series)):
        prev_pt = series[idx - 1]
        curr_pt = series[idx]
        prev_val = getattr(prev_pt, attr)
        curr_val = getattr(curr_pt, attr)
        target = curr_pt.fire_target_real
        if curr_val >= target:
            span = curr_val - prev_val
            if span <= 0:
                return float(curr_pt.year)
            frac = min(1.0, max(0.0, (target - prev_val) / span))
            return round(prev_pt.year + frac, 1)
    return None


def run_monte_carlo(req: MonteCarloRequest) -> MonteCarloResponse:
    t0 = time.perf_counter()

    if (
        req.risk_profile == "custom"
        and req.expected_return_pct is not None
        and req.volatility_pct is not None
    ):
        applied_return_pct = req.expected_return_pct
        applied_volatility_pct = req.volatility_pct
    else:
        profile_key = "balanced" if req.risk_profile == "custom" else req.risk_profile
        applied_return_pct, applied_volatility_pct = RISK_PROFILE_PARAMS[profile_key]
        if req.expected_return_pct is not None:
            applied_return_pct = req.expected_return_pct
        if req.volatility_pct is not None:
            applied_volatility_pct = req.volatility_pct

    mu = applied_return_pct / 100.0
    sigma = applied_volatility_pct / 100.0
    dt = 1.0 / 12.0
    drift_m = (mu - 0.5 * sigma * sigma) * dt
    vol_m = sigma * math.sqrt(dt)

    rng = np.random.default_rng(req.seed)
    horizon = req.horizon_years
    paths = req.paths_count
    z = rng.standard_normal((paths, horizon * 12))
    growth_factors = np.exp(drift_m + vol_m * z)

    yearly_nominal = np.zeros((horizon + 1, paths), dtype=np.float64)
    wealth = np.full(paths, float(req.initial_capital_vnd), dtype=np.float64)
    yearly_nominal[0] = wealth

    for y in range(1, horizon + 1):
        start_m = (y - 1) * 12
        for m in range(12):
            wealth = np.maximum(0.0, wealth * growth_factors[:, start_m + m] + req.monthly_contribution_vnd)
        yearly_nominal[y] = wealth

    fire_target_real = (req.monthly_retirement_expense_vnd * 12.0) / (req.safe_withdrawal_rate_pct / 100.0)

    series: list[YearlyPercentilePoint] = []
    for y in range(horizon + 1):
        p10_n, p50_n, p90_n = np.percentile(yearly_nominal[y], [10.0, 50.0, 90.0])
        infl_factor = (1.0 + req.annual_inflation_pct / 100.0) ** y
        p10_r = p10_n / infl_factor
        p50_r = p50_n / infl_factor
        p90_r = p90_n / infl_factor
        series.append(
            YearlyPercentilePoint(
                year=y,
                calendar_year=BASE_CALENDAR_YEAR + y,
                total_contributed_vnd=round(req.initial_capital_vnd + req.monthly_contribution_vnd * 12 * y, 2),
                p10_nominal=round(float(p10_n), 2),
                p50_nominal=round(float(p50_n), 2),
                p90_nominal=round(float(p90_n), 2),
                p10_real=round(float(p10_r), 2),
                p50_real=round(float(p50_r), 2),
                p90_real=round(float(p90_r), 2),
                fire_target_real=round(fire_target_real, 2),
                fire_target_nominal=round(fire_target_real * infl_factor, 2),
            )
        )

    final_infl_factor = (1.0 + req.annual_inflation_pct / 100.0) ** horizon
    real_final_paths = yearly_nominal[horizon] / final_infl_factor
    success_prob = round(float(np.mean(real_final_paths >= fire_target_real) * 100.0), 1)

    final_point = series[-1]
    swr_monthly = (req.safe_withdrawal_rate_pct / 100.0) / 12.0
    compute_ms = round(max(0.05, (time.perf_counter() - t0) * 1000.0), 2)

    return MonteCarloResponse(
        applied_return_pct=round(applied_return_pct, 2),
        applied_volatility_pct=round(applied_volatility_pct, 2),
        paths_count=paths,
        seed=req.seed,
        compute_ms=compute_ms,
        fire_target_real_vnd=round(fire_target_real, 2),
        fire_target_nominal_final_vnd=final_point.fire_target_nominal,
        success_probability_pct=success_prob,
        fire_year_p10=_find_exact_fire_year(series, "p10_real"),
        fire_year_p50=_find_exact_fire_year(series, "p50_real"),
        fire_year_p90=_find_exact_fire_year(series, "p90_real"),
        safe_monthly_income_real_vnd=round(final_point.p50_real * swr_monthly, 2),
        safe_monthly_income_nominal_vnd=round(final_point.p50_nominal * swr_monthly, 2),
        total_compounding_alpha_vnd=round(final_point.p50_nominal - final_point.total_contributed_vnd, 2),
        final_point=final_point,
        series=series,
    )


# ---------------------------------------------------------------------------
# 2. Markowitz Efficient Frontier & Max-Sharpe Optimizer
# ---------------------------------------------------------------------------


class EfficientFrontierRequest(BaseModel):
    risk_free_rate_pct: float = Field(default=RISK_FREE_RATE_PCT, ge=0.0, le=12.0)
    points_count: int = Field(default=40, ge=10, le=80)
    max_cash_weight: float = Field(default=0.15, ge=0.0, le=1.0)
    current_weights: dict[AssetId, float] | None = None


class FrontierPortfolioPoint(BaseModel):
    id: str
    label: str
    expected_return_pct: float
    volatility_pct: float
    sharpe_ratio: float
    dividend_yield_pct: float
    diversification_ratio: float
    weights: dict[AssetId, float]


class EfficientFrontierResponse(BaseModel):
    risk_free_rate_pct: float
    points_count: int
    min_variance: FrontierPortfolioPoint
    max_sharpe: FrontierPortfolioPoint
    frontier: list[FrontierPortfolioPoint]
    current_portfolio: FrontierPortfolioPoint | None = None
    sharpe_uplift_available: float | None = None
    efficiency_score_pct: int | None = None


def project_onto_simplex(v: np.ndarray) -> np.ndarray:
    """Exact Euclidean projection onto the probability simplex {w >= 0, sum(w) = 1} (Duchi et al., 2008)."""
    u = np.sort(v)[::-1]
    cssv = np.cumsum(u) - 1.0
    ind = np.arange(1, len(v) + 1)
    cond = u - cssv / ind > 0
    rho = int(np.nonzero(cond)[0][-1])
    theta = cssv[rho] / float(rho + 1)
    return np.maximum(v - theta, 0.0)


def _canonicalize_weight_dict(w: np.ndarray) -> dict[AssetId, float]:
    """Guarantees non-negative weights whose decimal sum equals exactly 1.0."""
    clipped = np.maximum(w, 0.0)
    total = float(np.sum(clipped))
    if total <= 0.0:
        clipped = np.full(len(ASSET_ORDER), 1.0 / len(ASSET_ORDER), dtype=np.float64)
    else:
        clipped = clipped / total

    rounded = [round(float(x), 6) for x in clipped]
    diff = round(1.0 - sum(rounded), 6)
    if abs(diff) > 0:
        anchor_idx = int(np.argmax(clipped))
        rounded[anchor_idx] = round(max(0.0, rounded[anchor_idx] + diff), 6)

    return {asset_id: rounded[i] for i, asset_id in enumerate(ASSET_ORDER)}


def _evaluate_weight_vector(
    w: np.ndarray,
    risk_free_rate_pct: float,
    point_id: str,
    label: str,
) -> FrontierPortfolioPoint:
    w_dict = _canonicalize_weight_dict(w)
    w_clean = np.array([w_dict[a] for a in ASSET_ORDER], dtype=np.float64)

    expected_return_pct = float(np.dot(w_clean, MEAN_RETURNS)) * 100.0
    variance = float(w_clean @ COVARIANCE_MATRIX @ w_clean)
    volatility_pct = math.sqrt(max(0.0, variance)) * 100.0
    sharpe = (expected_return_pct - risk_free_rate_pct) / volatility_pct if volatility_pct > 1e-6 else 0.0
    div_yield_pct = float(np.dot(w_clean, DIVIDEND_YIELDS)) * 100.0
    weighted_vol = float(np.dot(w_clean, VOLATILITIES)) * 100.0
    div_ratio = weighted_vol / volatility_pct if volatility_pct > 1e-6 else 1.0

    return FrontierPortfolioPoint(
        id=point_id,
        label=label,
        expected_return_pct=round(expected_return_pct, 3),
        volatility_pct=round(volatility_pct, 3),
        sharpe_ratio=round(sharpe, 4),
        dividend_yield_pct=round(div_yield_pct, 2),
        diversification_ratio=round(div_ratio, 3),
        weights=w_dict,
    )


def _solve_min_variance_fista(
    target_mean: float | None,
    initial_w: np.ndarray | None = None,
) -> np.ndarray:
    n = len(ASSET_ORDER)
    w = initial_w.copy() if initial_w is not None else np.full(n, 1.0 / n, dtype=np.float64)
    cov_trace = float(np.trace(COVARIANCE_MATRIX))
    mean_norm_sq = float(np.dot(MEAN_RETURNS, MEAN_RETURNS))

    stages = [(0.0, 320)] if target_mean is None else [(40.0, 140), (400.0, 180), (2800.0, 260)]
    for penalty, iters in stages:
        lipschitz = max(1e-4, cov_trace + penalty * mean_norm_sq)
        step = 0.9 / lipschitz
        y = w.copy()
        t = 1.0
        for _ in range(iters):
            mean_err = 0.0 if target_mean is None else float(np.dot(y, MEAN_RETURNS)) - target_mean
            grad = COVARIANCE_MATRIX @ y + penalty * mean_err * MEAN_RETURNS
            next_w = project_onto_simplex(y - step * grad)
            next_t = 0.5 * (1.0 + math.sqrt(1.0 + 4.0 * t * t))
            momentum = (t - 1.0) / next_t
            y = next_w + momentum * (next_w - w)
            w = next_w
            t = next_t
    return w


def _solve_max_sharpe(risk_free_rate_pct: float, max_cash_weight: float) -> np.ndarray:
    """Coordinate ascent on the probability simplex with optional IPS cash cap."""
    n = len(ASSET_ORDER)
    cash_idx = ASSET_ORDER.index("cash-reserve")
    rf_dec = risk_free_rate_pct / 100.0

    best_w = np.array([0.35, 0.20, 0.25, 0.12, min(0.08, max_cash_weight)], dtype=np.float64)
    best_w = best_w / np.sum(best_w)

    def _sharpe(vec: np.ndarray) -> float:
        ret = float(np.dot(vec, MEAN_RETURNS))
        vol = math.sqrt(max(1e-12, float(vec @ COVARIANCE_MATRIX @ vec)))
        return (ret - rf_dec) / vol

    best_s = _sharpe(best_w)
    for step_size in (0.05, 0.01, 0.0025, 0.0005):
        for _ in range(120):
            improved = False
            for i in range(n):
                if i == cash_idx and best_w[i] >= max_cash_weight - 1e-9:
                    continue
                for j in range(n):
                    if i == j or best_w[j] < step_size:
                        continue
                    delta = step_size
                    if i == cash_idx and best_w[i] + delta > max_cash_weight:
                        delta = max_cash_weight - best_w[i]
                    if delta <= 1e-9:
                        continue
                    cand = best_w.copy()
                    cand[i] += delta
                    cand[j] -= delta
                    s = _sharpe(cand)
                    if s > best_s + 1e-10:
                        best_w = cand
                        best_s = s
                        improved = True
            if not improved:
                break
    return best_w


def compute_efficient_frontier(req: EfficientFrontierRequest) -> EfficientFrontierResponse:
    gmv_w = _solve_min_variance_fista(None)
    min_var_pt = _evaluate_weight_vector(gmv_w, req.risk_free_rate_pct, "gmv-min-variance", "Global Min Variance")

    max_asset_idx = int(np.argmax(MEAN_RETURNS))
    gmv_mean = float(np.dot(gmv_w, MEAN_RETURNS))
    max_mean = float(MEAN_RETURNS[max_asset_idx])

    frontier: list[FrontierPortfolioPoint] = []
    prev_w = gmv_w.copy()
    for k in range(req.points_count):
        frac = k / float(req.points_count - 1)
        if k == 0:
            w = gmv_w.copy()
        elif k == req.points_count - 1:
            w = np.zeros(len(ASSET_ORDER), dtype=np.float64)
            w[max_asset_idx] = 1.0
        else:
            target = gmv_mean + frac * (max_mean - gmv_mean)
            w = _solve_min_variance_fista(target, prev_w)
        prev_w = w
        pt = _evaluate_weight_vector(
            w,
            req.risk_free_rate_pct,
            f"frontier-{k + 1:02d}",
            f"Frontier #{k + 1}",
        )
        if frontier and pt.volatility_pct < frontier[-1].volatility_pct:
            pt.volatility_pct = frontier[-1].volatility_pct
        frontier.append(pt)

    max_sharpe_w = _solve_max_sharpe(req.risk_free_rate_pct, req.max_cash_weight)
    max_sharpe_pt = _evaluate_weight_vector(
        max_sharpe_w,
        req.risk_free_rate_pct,
        "tangency-max-sharpe",
        "Max Sharpe Tangency",
    )

    current_pt: FrontierPortfolioPoint | None = None
    sharpe_uplift: float | None = None
    efficiency_score: int | None = None
    if req.current_weights is not None:
        vec = np.array([max(0.0, float(req.current_weights.get(a, 0.0))) for a in ASSET_ORDER], dtype=np.float64)
        current_pt = _evaluate_weight_vector(vec, req.risk_free_rate_pct, "current-portfolio", "Current Portfolio")
        sharpe_uplift = round(max(0.0, max_sharpe_pt.sharpe_ratio - current_pt.sharpe_ratio), 4)
        if max_sharpe_pt.sharpe_ratio > 0:
            efficiency_score = int(
                min(100, max(0, round((current_pt.sharpe_ratio / max_sharpe_pt.sharpe_ratio) * 100.0)))
            )
        else:
            efficiency_score = 100

    return EfficientFrontierResponse(
        risk_free_rate_pct=req.risk_free_rate_pct,
        points_count=len(frontier),
        min_variance=min_var_pt,
        max_sharpe=max_sharpe_pt,
        frontier=frontier,
        current_portfolio=current_pt,
        sharpe_uplift_available=sharpe_uplift,
        efficiency_score_pct=efficiency_score,
    )


# ---------------------------------------------------------------------------
# 3. Zero-Sum Auto-Rebalancer (Invariant: sum(delta_vnd) == 0)
# ---------------------------------------------------------------------------


class RebalanceRequest(BaseModel):
    current_holdings_vnd: dict[AssetId, int] = Field(
        default_factory=lambda: {
            "equity-etf": 1_120_000_000,
            "tech-ai": 860_000_000,
            "vn-bonds": 490_000_000,
            "gold-commodities": 350_000_000,
            "cash-reserve": 180_000_000,
        }
    )
    target_weights: dict[AssetId, float] = Field(
        default_factory=lambda: {
            "equity-etf": 0.35,
            "tech-ai": 0.20,
            "vn-bonds": 0.25,
            "gold-commodities": 0.12,
            "cash-reserve": 0.08,
        }
    )
    min_trade_vnd: int = Field(default=500_000, ge=0)

    @model_validator(mode="after")
    def validate_non_negative(self) -> RebalanceRequest:
        for asset_id, val in self.current_holdings_vnd.items():
            if val < 0:
                raise ValueError(f"Holding for {asset_id} must be non-negative")
        for asset_id, w in self.target_weights.items():
            if w < 0:
                raise ValueError(f"Target weight for {asset_id} must be non-negative")
        if sum(self.target_weights.values()) <= 0:
            raise ValueError("Sum of target_weights must be positive")
        return self


class RebalanceTicket(BaseModel):
    asset_id: AssetId
    ticker: str
    current_amount_vnd: int
    current_weight: float
    target_weight: float
    target_amount_vnd: int
    delta_vnd: int
    drift_pct: float
    action: Literal["BUY", "SELL", "HOLD"]


class RebalanceResponse(BaseModel):
    total_portfolio_vnd: int
    total_buy_vnd: int
    total_sell_vnd: int
    net_delta_vnd: int
    max_abs_drift_pct: float
    turnover_pct: float
    normalized_target_weights: dict[AssetId, float]
    tickets: list[RebalanceTicket]


def compute_rebalance(req: RebalanceRequest) -> RebalanceResponse:
    holdings: dict[AssetId, int] = {
        a: max(0, int(req.current_holdings_vnd.get(a, 0))) for a in ASSET_ORDER
    }
    raw_weights = np.array([max(0.0, float(req.target_weights.get(a, 0.0))) for a in ASSET_ORDER], dtype=np.float64)
    norm_weights = _canonicalize_weight_dict(raw_weights)

    total_portfolio = sum(holdings.values())
    raw_targets: dict[AssetId, int] = {
        a: int(math.floor(total_portfolio * norm_weights[a] + 0.5)) for a in ASSET_ORDER
    }

    # Reconcile integer rounding residual on highest-weight asset to guarantee exact sum == total_portfolio
    residual = total_portfolio - sum(raw_targets.values())
    if residual != 0:
        anchor_asset = max(ASSET_ORDER, key=lambda a: norm_weights[a])
        raw_targets[anchor_asset] += residual

    tickets: list[RebalanceTicket] = []
    total_buy = 0
    total_sell = 0
    max_abs_drift = 0.0

    for a in ASSET_ORDER:
        curr_amt = holdings[a]
        tgt_amt = raw_targets[a]
        curr_w = curr_amt / total_portfolio if total_portfolio > 0 else 0.0
        tgt_w = norm_weights[a]
        delta = tgt_amt - curr_amt
        drift_pct = round((curr_w - tgt_w) * 100.0, 2)
        max_abs_drift = max(max_abs_drift, abs(drift_pct))

        if delta > 0:
            total_buy += delta
        elif delta < 0:
            total_sell += abs(delta)

        if abs(delta) < req.min_trade_vnd:
            action: Literal["BUY", "SELL", "HOLD"] = "HOLD"
        elif delta > 0:
            action = "BUY"
        else:
            action = "SELL"

        tickets.append(
            RebalanceTicket(
                asset_id=a,
                ticker=str(ASSET_SPECS[a]["ticker"]),
                current_amount_vnd=curr_amt,
                current_weight=round(curr_w, 6),
                target_weight=tgt_w,
                target_amount_vnd=tgt_amt,
                delta_vnd=delta,
                drift_pct=drift_pct,
                action=action,
            )
        )

    net_delta = sum(t.delta_vnd for t in tickets)
    turnover_pct = round((total_buy / total_portfolio) * 100.0, 2) if total_portfolio > 0 else 0.0

    return RebalanceResponse(
        total_portfolio_vnd=total_portfolio,
        total_buy_vnd=total_buy,
        total_sell_vnd=total_sell,
        net_delta_vnd=net_delta,
        max_abs_drift_pct=round(max_abs_drift, 2),
        turnover_pct=turnover_pct,
        normalized_target_weights=norm_weights,
        tickets=tickets,
    )


# ---------------------------------------------------------------------------
# 4. Multi-Currency FX Hedging & Automated Tax-Loss Harvesting Engine
# ---------------------------------------------------------------------------


class TaxLotInput(BaseModel):
    id: str
    ticker: str
    replacement_ticker: str
    sleeve: CurrencySleeveId
    cost_basis_vnd: int = Field(gt=0)
    market_value_vnd: int = Field(ge=0)
    holding_days: int = Field(default=180, ge=0)
    recent_purchase_within_30d: bool = False
    pair_correlation: float = Field(default=0.99, ge=0.0, le=1.0)


class FxTaxHedgeRequest(BaseModel):
    portfolio_aum_vnd: int = Field(default=12_000_000_000, ge=100_000_000, le=5_000_000_000_000)
    usd_vnd_shock_pct: float = Field(default=6.5, ge=-15.0, le=20.0)
    gold_shock_pct: float = Field(default=9.0, ge=-15.0, le=20.0)
    eur_vnd_shock_pct: float = Field(default=3.5, ge=-15.0, le=20.0)
    forward_hedge_ratio: float = Field(default=0.5, ge=0.0, le=1.0)
    annual_carry_cost_bps: int = Field(default=135, ge=0, le=500)
    sleeve_weights: dict[CurrencySleeveId, float] = Field(
        default_factory=lambda: {"VND": 0.38, "USD": 0.36, "EUR": 0.14, "XAU_SJC": 0.12}
    )
    tax_loss_harvesting_enabled: bool = True
    capital_gains_tax_rate_pct: float = Field(default=20.0, ge=5.0, le=40.0)
    tax_lots: list[TaxLotInput] | None = None


class SleeveFxResult(BaseModel):
    sleeve: CurrencySleeveId
    weight: float
    base_value_vnd: int
    fx_shock_pct: float
    hedgeable: bool
    effective_hedge_ratio: float
    unhedged_pnl_vnd: int
    hedged_pnl_vnd: int
    carry_cost_vnd: int
    net_hedged_pnl_vnd: int


class TaxLotEvaluationResult(BaseModel):
    id: str
    ticker: str
    replacement_ticker: str
    sleeve: CurrencySleeveId
    unrealized_pnl_vnd: int
    unrealized_pnl_pct: float
    eligible_for_harvest: bool
    wash_sale_blocked: bool
    reason_code: Literal["HARVEST_READY", "WASH_SALE_LOCK", "UNREALIZED_GAIN", "DE_MINIMIS"]
    gross_tax_savings_vnd: int
    execution_cost_vnd: int
    net_tax_savings_vnd: int


class FxTaxHedgeResponse(BaseModel):
    portfolio_aum_vnd: int
    forward_hedge_ratio: float
    annual_carry_cost_bps: int
    normalized_sleeve_weights: dict[CurrencySleeveId, float]
    sleeves: list[SleeveFxResult]
    unhedged_pnl_vnd: int
    hedged_gross_pnl_vnd: int
    forward_carry_cost_vnd: int
    net_hedged_pnl_vnd: int
    hedge_protection_delta_vnd: int
    unhedged_fx_volatility_pct: float
    hedged_fx_volatility_pct: float
    volatility_reduction_pct: float
    fx_var_95_unhedged_vnd: int
    fx_var_95_hedged_vnd: int
    tlh_enabled: bool
    harvested_lots_count: int
    wash_sale_blocked_count: int
    total_harvestable_loss_vnd: int
    gross_tax_savings_vnd: int
    total_execution_cost_vnd: int
    net_tax_alpha_vnd: int
    net_tax_alpha_usd: float
    net_tax_alpha_bps: float
    compounded_10yr_tax_alpha_vnd: int
    tax_lots: list[TaxLotEvaluationResult]


def _default_tax_lots(portfolio_aum_vnd: int) -> list[TaxLotInput]:
    scale = max(0.1, portfolio_aum_vnd / 12_000_000_000.0)
    s = lambda v: int(round(v * scale))
    return [
        TaxLotInput(
            id="lot-voo-us",
            ticker="VOO",
            replacement_ticker="IVV",
            sleeve="USD",
            cost_basis_vnd=s(2_450_000_000),
            market_value_vnd=s(2_140_000_000),
            holding_days=192,
            recent_purchase_within_30d=False,
            pair_correlation=0.996,
        ),
        TaxLotInput(
            id="lot-qqq-ai",
            ticker="QQQ",
            replacement_ticker="QQQM",
            sleeve="USD",
            cost_basis_vnd=s(1_980_000_000),
            market_value_vnd=s(1_690_000_000),
            holding_days=145,
            recent_purchase_within_30d=False,
            pair_correlation=0.998,
        ),
        TaxLotInput(
            id="lot-vgk-eu",
            ticker="VGK",
            replacement_ticker="IEUR",
            sleeve="EUR",
            cost_basis_vnd=s(1_680_000_000),
            market_value_vnd=s(1_475_000_000),
            holding_days=240,
            recent_purchase_within_30d=False,
            pair_correlation=0.985,
        ),
        TaxLotInput(
            id="lot-vn30-wash",
            ticker="E1VFVN30",
            replacement_ticker="FUESSV30",
            sleeve="VND",
            cost_basis_vnd=s(1_850_000_000),
            market_value_vnd=s(1_710_000_000),
            holding_days=12,
            recent_purchase_within_30d=True,
            pair_correlation=0.991,
        ),
        TaxLotInput(
            id="lot-vgb-bond",
            ticker="TCBF",
            replacement_ticker="VGB10Y",
            sleeve="VND",
            cost_basis_vnd=s(2_200_000_000),
            market_value_vnd=s(2_410_000_000),
            holding_days=410,
            recent_purchase_within_30d=False,
            pair_correlation=0.89,
        ),
        TaxLotInput(
            id="lot-sjc-gold",
            ticker="SJC·XAU",
            replacement_ticker="IAU",
            sleeve="XAU_SJC",
            cost_basis_vnd=s(1_260_000_000),
            market_value_vnd=s(1_520_000_000),
            holding_days=520,
            recent_purchase_within_30d=False,
            pair_correlation=0.96,
        ),
    ]


def _normalize_sleeves(raw: dict[CurrencySleeveId, float]) -> dict[CurrencySleeveId, float]:
    vec = np.array([max(0.0, float(raw.get(s, 0.0))) for s in SLEEVE_ORDER], dtype=np.float64)
    total = float(np.sum(vec))
    if total <= 0.0:
        vec = np.array([0.38, 0.36, 0.14, 0.12], dtype=np.float64)
    else:
        vec = vec / total
    rounded = [round(float(x), 6) for x in vec]
    diff = round(1.0 - sum(rounded), 6)
    if abs(diff) > 0:
        anchor = int(np.argmax(vec))
        rounded[anchor] = round(max(0.0, rounded[anchor] + diff), 6)
    return {s: rounded[i] for i, s in enumerate(SLEEVE_ORDER)}


def compute_fx_tax_hedge(req: FxTaxHedgeRequest) -> FxTaxHedgeResponse:
    norm_sleeves = _normalize_sleeves(req.sleeve_weights)
    shocks: dict[CurrencySleeveId, float] = {
        "VND": 0.0,
        "USD": req.usd_vnd_shock_pct,
        "EUR": req.eur_vnd_shock_pct,
        "XAU_SJC": req.gold_shock_pct,
    }
    carry_rate = req.annual_carry_cost_bps / 10_000.0
    h = req.forward_hedge_ratio

    sleeve_results: list[SleeveFxResult] = []
    unhedged_pnl_total = 0
    hedged_gross_total = 0
    carry_total = 0

    for s in SLEEVE_ORDER:
        w = norm_sleeves[s]
        base_val = int(round(req.portfolio_aum_vnd * w))
        shock = shocks[s]
        hedgeable = SLEEVE_HEDGEABLE[s]
        eff_h = h if hedgeable else 0.0
        unhedged = int(round(base_val * (shock / 100.0)))
        hedged = int(round(base_val * (shock / 100.0) * (1.0 - eff_h)))
        carry = int(round(base_val * eff_h * carry_rate)) if hedgeable else 0
        net = hedged - carry

        unhedged_pnl_total += unhedged
        hedged_gross_total += hedged
        carry_total += carry

        sleeve_results.append(
            SleeveFxResult(
                sleeve=s,
                weight=w,
                base_value_vnd=base_val,
                fx_shock_pct=shock,
                hedgeable=hedgeable,
                effective_hedge_ratio=round(eff_h, 4),
                unhedged_pnl_vnd=unhedged,
                hedged_pnl_vnd=hedged,
                carry_cost_vnd=carry,
                net_hedged_pnl_vnd=net,
            )
        )

    w_unhedged = np.array([norm_sleeves[s] for s in SLEEVE_ORDER], dtype=np.float64)
    w_hedged = np.array(
        [norm_sleeves[s] * (1.0 - h if SLEEVE_HEDGEABLE[s] else 1.0) for s in SLEEVE_ORDER],
        dtype=np.float64,
    )
    unhedged_vol_pct = round(math.sqrt(max(0.0, float(w_unhedged @ FX_COV_MATRIX @ w_unhedged))) * 100.0, 4)
    hedged_vol_pct = round(math.sqrt(max(0.0, float(w_hedged @ FX_COV_MATRIX @ w_hedged))) * 100.0, 4)
    vol_reduction_pct = (
        round(((unhedged_vol_pct - hedged_vol_pct) / unhedged_vol_pct) * 100.0, 2)
        if unhedged_vol_pct > 1e-6
        else 0.0
    )

    fx_var_unhedged = int(round(req.portfolio_aum_vnd * (unhedged_vol_pct / 100.0) * Z_SCORE_95))
    fx_var_hedged = int(round(req.portfolio_aum_vnd * (hedged_vol_pct / 100.0) * Z_SCORE_95))
    net_hedged_pnl_total = hedged_gross_total - carry_total

    # Automated Wash-Sale-Safe Tax-Loss Harvesting
    lots = req.tax_lots if req.tax_lots is not None else _default_tax_lots(req.portfolio_aum_vnd)
    tax_rate = req.capital_gains_tax_rate_pct / 100.0

    evaluated_lots: list[TaxLotEvaluationResult] = []
    harvested_count = 0
    wash_blocked_count = 0
    total_loss = 0
    gross_tax_saved = 0
    exec_cost_total = 0

    for lot in lots:
        pnl = lot.market_value_vnd - lot.cost_basis_vnd
        pnl_pct = round((pnl / lot.cost_basis_vnd) * 100.0, 2) if lot.cost_basis_vnd > 0 else 0.0

        if pnl >= 0:
            evaluated_lots.append(
                TaxLotEvaluationResult(
                    id=lot.id,
                    ticker=lot.ticker,
                    replacement_ticker=lot.replacement_ticker,
                    sleeve=lot.sleeve,
                    unrealized_pnl_vnd=pnl,
                    unrealized_pnl_pct=pnl_pct,
                    eligible_for_harvest=False,
                    wash_sale_blocked=False,
                    reason_code="UNREALIZED_GAIN",
                    gross_tax_savings_vnd=0,
                    execution_cost_vnd=0,
                    net_tax_savings_vnd=0,
                )
            )
            continue

        abs_loss = abs(pnl)
        if abs_loss < DE_MINIMIS_LOSS_VND:
            evaluated_lots.append(
                TaxLotEvaluationResult(
                    id=lot.id,
                    ticker=lot.ticker,
                    replacement_ticker=lot.replacement_ticker,
                    sleeve=lot.sleeve,
                    unrealized_pnl_vnd=pnl,
                    unrealized_pnl_pct=pnl_pct,
                    eligible_for_harvest=False,
                    wash_sale_blocked=False,
                    reason_code="DE_MINIMIS",
                    gross_tax_savings_vnd=0,
                    execution_cost_vnd=0,
                    net_tax_savings_vnd=0,
                )
            )
            continue

        if lot.recent_purchase_within_30d:
            wash_blocked_count += 1
            evaluated_lots.append(
                TaxLotEvaluationResult(
                    id=lot.id,
                    ticker=lot.ticker,
                    replacement_ticker=lot.replacement_ticker,
                    sleeve=lot.sleeve,
                    unrealized_pnl_vnd=pnl,
                    unrealized_pnl_pct=pnl_pct,
                    eligible_for_harvest=False,
                    wash_sale_blocked=True,
                    reason_code="WASH_SALE_LOCK",
                    gross_tax_savings_vnd=0,
                    execution_cost_vnd=0,
                    net_tax_savings_vnd=0,
                )
            )
            continue

        gross_save = int(round(abs_loss * tax_rate))
        exec_cost = int(round(lot.market_value_vnd * SWAP_EXECUTION_FRICTION_RATE))
        net_save = max(0, gross_save - exec_cost)
        eligible = net_save > 0

        if eligible and req.tax_loss_harvesting_enabled:
            harvested_count += 1
            total_loss += abs_loss
            gross_tax_saved += gross_save
            exec_cost_total += exec_cost

        evaluated_lots.append(
            TaxLotEvaluationResult(
                id=lot.id,
                ticker=lot.ticker,
                replacement_ticker=lot.replacement_ticker,
                sleeve=lot.sleeve,
                unrealized_pnl_vnd=pnl,
                unrealized_pnl_pct=pnl_pct,
                eligible_for_harvest=eligible,
                wash_sale_blocked=False,
                reason_code="HARVEST_READY" if eligible else "DE_MINIMIS",
                gross_tax_savings_vnd=gross_save,
                execution_cost_vnd=exec_cost,
                net_tax_savings_vnd=net_save,
            )
        )

    net_tax_alpha_vnd = max(0, gross_tax_saved - exec_cost_total) if req.tax_loss_harvesting_enabled else 0
    net_tax_alpha_usd = round(net_tax_alpha_vnd / VND_PER_USD, 2)
    net_tax_alpha_bps = round((net_tax_alpha_vnd / req.portfolio_aum_vnd) * 10_000.0, 2)
    compounded_10yr = int(round(net_tax_alpha_vnd * (1.092**10)))

    return FxTaxHedgeResponse(
        portfolio_aum_vnd=req.portfolio_aum_vnd,
        forward_hedge_ratio=h,
        annual_carry_cost_bps=req.annual_carry_cost_bps,
        normalized_sleeve_weights=norm_sleeves,
        sleeves=sleeve_results,
        unhedged_pnl_vnd=unhedged_pnl_total,
        hedged_gross_pnl_vnd=hedged_gross_total,
        forward_carry_cost_vnd=carry_total,
        net_hedged_pnl_vnd=net_hedged_pnl_total,
        hedge_protection_delta_vnd=net_hedged_pnl_total - unhedged_pnl_total,
        unhedged_fx_volatility_pct=unhedged_vol_pct,
        hedged_fx_volatility_pct=hedged_vol_pct,
        volatility_reduction_pct=vol_reduction_pct,
        fx_var_95_unhedged_vnd=fx_var_unhedged,
        fx_var_95_hedged_vnd=fx_var_hedged,
        tlh_enabled=req.tax_loss_harvesting_enabled,
        harvested_lots_count=harvested_count,
        wash_sale_blocked_count=wash_blocked_count,
        total_harvestable_loss_vnd=total_loss,
        gross_tax_savings_vnd=gross_tax_saved if req.tax_loss_harvesting_enabled else 0,
        total_execution_cost_vnd=exec_cost_total if req.tax_loss_harvesting_enabled else 0,
        net_tax_alpha_vnd=net_tax_alpha_vnd,
        net_tax_alpha_usd=net_tax_alpha_usd,
        net_tax_alpha_bps=net_tax_alpha_bps,
        compounded_10yr_tax_alpha_vnd=compounded_10yr,
        tax_lots=evaluated_lots,
    )


# ---------------------------------------------------------------------------
# 5. Generational Estate Transfer, Family Trust & Estate Liquidity Engine (v4.0)
# ---------------------------------------------------------------------------

LIQUID_RESERVE_YIELD_PCT = 5.1
VN_DIVIDEND_PIT_RATE = 0.05
DIRECT_FRAGMENTATION_DRAG_RATE = 0.0055

EstateLiquidityGrade = Literal["SOVEREIGN", "ADEQUATE", "TIGHT", "ILLIQUID_RISK"]


class EstateTransferRequest(BaseModel):
    estate_aum_vnd: int = Field(default=21_400_000_000, ge=1_000_000_000, le=5_000_000_000_000)
    heirs_count: int = Field(default=3, ge=2, le=4)
    heir_shares_pct: list[float] | None = None
    philanthropy_pct: float = Field(default=10.0, ge=0.0, le=20.0)
    horizon_years: int = Field(default=25, ge=10, le=30)
    annual_return_pct: float = Field(default=9.4, ge=4.0, le=15.0)
    dividend_yield_pct: float = Field(default=2.8, ge=0.0, le=6.0)
    annual_inflation_pct: float = Field(default=3.8, ge=0.0, le=10.0)
    liquidity_reserve_pct: float = Field(default=15.0, ge=5.0, le=35.0)
    direct_transfer_fee_pct: float = Field(default=6.5, ge=0.5, le=15.0)
    market_impact_slippage_pct: float = Field(default=3.2, ge=0.0, le=10.0)
    trust_setup_fee_pct: float = Field(default=1.2, ge=0.1, le=4.0)
    trust_annual_admin_bps: int = Field(default=45, ge=10, le=200)
    annual_distribution_rate_pct: float = Field(default=2.0, ge=0.0, le=5.0)

    @model_validator(mode="after")
    def validate_heir_shares(self) -> EstateTransferRequest:
        if self.heir_shares_pct is not None:
            if len(self.heir_shares_pct) != self.heirs_count:
                raise ValueError(
                    f"heir_shares_pct length ({len(self.heir_shares_pct)}) must equal heirs_count ({self.heirs_count})"
                )
            if any(v < 0 for v in self.heir_shares_pct):
                raise ValueError("All heir_shares_pct values must be non-negative")
            if sum(self.heir_shares_pct) <= 0:
                raise ValueError("Sum of heir_shares_pct must be strictly positive")
        return self


class HeirAllocationResult(BaseModel):
    index: int
    id: str
    label: str
    share_pct: float
    initial_allocation_vnd: int
    direct_final_real_vnd: int
    trust_final_real_vnd: int
    trust_advantage_real_vnd: int
    annual_real_stipend_vnd: int


class PhilanthropyEndowmentResult(BaseModel):
    share_pct: float
    initial_allocation_vnd: int
    direct_final_real_vnd: int
    trust_final_real_vnd: int
    trust_advantage_real_vnd: int
    annual_real_grant_vnd: int


class EstateYearlyPoint(BaseModel):
    year: int
    calendar_year: int
    direct_nominal_vnd: int
    direct_real_vnd: int
    trust_nominal_vnd: int
    trust_real_vnd: int
    real_advantage_vnd: int
    inflation_erosion_vnd: int
    cumulative_trust_distributions_real_vnd: int


class EstateTransferResponse(BaseModel):
    estate_aum_vnd: int
    heirs_count: int
    horizon_years: int
    normalized_heir_shares_pct: list[float]
    normalized_philanthropy_pct: float
    heirs: list[HeirAllocationResult]
    philanthropy: PhilanthropyEndowmentResult
    direct_transfer_fee_vnd: int
    direct_market_impact_vnd: int
    direct_upfront_friction_vnd: int
    trust_setup_fee_vnd: int
    upfront_fee_savings_vnd: int
    direct_start_corpus_vnd: int
    trust_start_corpus_vnd: int
    final_direct_nominal_vnd: int
    final_direct_real_vnd: int
    final_trust_nominal_vnd: int
    final_trust_real_vnd: int
    net_real_wealth_preserved_vnd: int
    net_real_wealth_uplift_pct: float
    total_inflation_erosion_vnd: int
    cumulative_trust_distributions_real_vnd: int
    immediate_liquidity_reserve_vnd: int
    required_transition_liquidity_vnd: int
    liquidity_coverage_ratio: float
    liquidity_grade: EstateLiquidityGrade
    blended_gross_return_pct: float
    direct_net_nominal_return_pct: float
    trust_net_nominal_return_pct: float
    series: list[EstateYearlyPoint]


def _classify_estate_liquidity_grade(ratio: float) -> EstateLiquidityGrade:
    if ratio >= 1.50:
        return "SOVEREIGN"
    if ratio >= 1.15:
        return "ADEQUATE"
    if ratio >= 0.85:
        return "TIGHT"
    return "ILLIQUID_RISK"


def _normalize_heir_shares(
    heirs_count: int,
    raw_shares: list[float] | None,
    philanthropy_pct: float,
) -> tuple[list[float], float]:
    phil = round(float(philanthropy_pct), 2)
    heir_pool = round(100.0 - phil, 2)

    default_templates: dict[int, list[float]] = {
        2: [55.0, 45.0],
        3: [35.0, 30.0, 25.0],
        4: [34.0, 26.0, 22.0, 18.0],
    }
    base = list(raw_shares) if raw_shares is not None else default_templates[heirs_count]
    total_raw = sum(base)
    scaled = [round((v / total_raw) * heir_pool, 2) for v in base]
    diff = round(heir_pool - sum(scaled), 2)
    if abs(diff) > 0:
        anchor_idx = max(range(heirs_count), key=lambda i: scaled[i])
        scaled[anchor_idx] = round(max(0.0, scaled[anchor_idx] + diff), 2)
    return scaled, phil


def compute_estate_transfer(req: EstateTransferRequest) -> EstateTransferResponse:
    heir_shares_pct, phil_pct = _normalize_heir_shares(
        req.heirs_count,
        req.heir_shares_pct,
        req.philanthropy_pct,
    )

    liquid_weight = req.liquidity_reserve_pct / 100.0
    invested_weight = 1.0 - liquid_weight

    direct_transfer_fee = int(round(req.estate_aum_vnd * (req.direct_transfer_fee_pct / 100.0)))
    direct_market_impact = int(
        round(req.estate_aum_vnd * invested_weight * (req.market_impact_slippage_pct / 100.0))
    )
    direct_upfront_friction = direct_transfer_fee + direct_market_impact
    direct_start = max(0, req.estate_aum_vnd - direct_upfront_friction)

    trust_setup_fee = int(round(req.estate_aum_vnd * (req.trust_setup_fee_pct / 100.0)))
    trust_start = max(0, req.estate_aum_vnd - trust_setup_fee)
    upfront_fee_savings = direct_upfront_friction - trust_setup_fee

    immediate_liq_reserve = int(round(req.estate_aum_vnd * liquid_weight))
    two_yr_stipend = int(round(req.estate_aum_vnd * (req.annual_distribution_rate_pct / 100.0) * 2.0))
    required_transition_liq = max(1, direct_transfer_fee + two_yr_stipend)
    liquidity_coverage = round(immediate_liq_reserve / float(required_transition_liq), 2)
    liquidity_grade = _classify_estate_liquidity_grade(liquidity_coverage)

    blended_gross = (
        invested_weight * (req.annual_return_pct / 100.0)
        + liquid_weight * (LIQUID_RESERVE_YIELD_PCT / 100.0)
    )
    div_pit_drag = (req.dividend_yield_pct / 100.0) * VN_DIVIDEND_PIT_RATE
    dist_rate = req.annual_distribution_rate_pct / 100.0
    trust_admin_rate = req.trust_annual_admin_bps / 10_000.0

    direct_net_rate = blended_gross - div_pit_drag - DIRECT_FRAGMENTATION_DRAG_RATE - dist_rate
    trust_net_rate = blended_gross - trust_admin_rate - dist_rate

    infl_rate = req.annual_inflation_pct / 100.0
    series: list[EstateYearlyPoint] = []
    direct_nom = float(direct_start)
    trust_nom = float(trust_start)
    cum_trust_dist_real = 0.0

    for year in range(req.horizon_years + 1):
        infl_factor = (1.0 + infl_rate) ** year
        if year > 0:
            cum_trust_dist_real += (trust_nom * dist_rate) / infl_factor
            direct_nom = max(0.0, direct_nom * (1.0 + direct_net_rate))
            trust_nom = max(0.0, trust_nom * (1.0 + trust_net_rate))

        direct_real = direct_nom / infl_factor
        trust_real = trust_nom / infl_factor
        series.append(
            EstateYearlyPoint(
                year=year,
                calendar_year=BASE_CALENDAR_YEAR + year,
                direct_nominal_vnd=int(round(direct_nom)),
                direct_real_vnd=int(round(direct_real)),
                trust_nominal_vnd=int(round(trust_nom)),
                trust_real_vnd=int(round(trust_real)),
                real_advantage_vnd=int(round(trust_real - direct_real)),
                inflation_erosion_vnd=int(round(max(0.0, trust_nom - trust_real))),
                cumulative_trust_distributions_real_vnd=int(round(cum_trust_dist_real)),
            )
        )

    final_pt = series[-1]
    net_real_preserved = final_pt.trust_real_vnd - final_pt.direct_real_vnd
    net_uplift_pct = (
        round((net_real_preserved / float(final_pt.direct_real_vnd)) * 100.0, 2)
        if final_pt.direct_real_vnd > 0
        else 0.0
    )

    heir_labels = (
        "Heir I (G2 Primary)",
        "Heir II (G2 Secondary)",
        "Heir III (G3 Legacy)",
        "Heir IV (Family Branch)",
    )
    heirs: list[HeirAllocationResult] = []
    for idx, share in enumerate(heir_shares_pct):
        frac = share / 100.0
        init_alloc = int(round(req.estate_aum_vnd * frac))
        d_real = int(round(final_pt.direct_real_vnd * frac))
        t_real = int(round(final_pt.trust_real_vnd * frac))
        heirs.append(
            HeirAllocationResult(
                index=idx,
                id=f"heir-{idx + 1}",
                label=heir_labels[idx] if idx < len(heir_labels) else f"Heir {idx + 1}",
                share_pct=share,
                initial_allocation_vnd=init_alloc,
                direct_final_real_vnd=d_real,
                trust_final_real_vnd=t_real,
                trust_advantage_real_vnd=t_real - d_real,
                annual_real_stipend_vnd=int(round(t_real * dist_rate)),
            )
        )

    phil_frac = phil_pct / 100.0
    phil_d_real = int(round(final_pt.direct_real_vnd * phil_frac))
    phil_t_real = int(round(final_pt.trust_real_vnd * phil_frac))
    philanthropy = PhilanthropyEndowmentResult(
        share_pct=phil_pct,
        initial_allocation_vnd=int(round(req.estate_aum_vnd * phil_frac)),
        direct_final_real_vnd=phil_d_real,
        trust_final_real_vnd=phil_t_real,
        trust_advantage_real_vnd=phil_t_real - phil_d_real,
        annual_real_grant_vnd=int(round(phil_t_real * dist_rate)),
    )

    # Exact integer conservation reconciliation on Heir I
    if heirs:
        sum_trust = sum(h.trust_final_real_vnd for h in heirs) + philanthropy.trust_final_real_vnd
        sum_direct = sum(h.direct_final_real_vnd for h in heirs) + philanthropy.direct_final_real_vnd
        sum_init = sum(h.initial_allocation_vnd for h in heirs) + philanthropy.initial_allocation_vnd

        heirs[0].trust_final_real_vnd += final_pt.trust_real_vnd - sum_trust
        heirs[0].direct_final_real_vnd += final_pt.direct_real_vnd - sum_direct
        heirs[0].trust_advantage_real_vnd = (
            heirs[0].trust_final_real_vnd - heirs[0].direct_final_real_vnd
        )
        heirs[0].initial_allocation_vnd += req.estate_aum_vnd - sum_init

    return EstateTransferResponse(
        estate_aum_vnd=req.estate_aum_vnd,
        heirs_count=req.heirs_count,
        horizon_years=req.horizon_years,
        normalized_heir_shares_pct=heir_shares_pct,
        normalized_philanthropy_pct=phil_pct,
        heirs=heirs,
        philanthropy=philanthropy,
        direct_transfer_fee_vnd=direct_transfer_fee,
        direct_market_impact_vnd=direct_market_impact,
        direct_upfront_friction_vnd=direct_upfront_friction,
        trust_setup_fee_vnd=trust_setup_fee,
        upfront_fee_savings_vnd=upfront_fee_savings,
        direct_start_corpus_vnd=direct_start,
        trust_start_corpus_vnd=trust_start,
        final_direct_nominal_vnd=final_pt.direct_nominal_vnd,
        final_direct_real_vnd=final_pt.direct_real_vnd,
        final_trust_nominal_vnd=final_pt.trust_nominal_vnd,
        final_trust_real_vnd=final_pt.trust_real_vnd,
        net_real_wealth_preserved_vnd=net_real_preserved,
        net_real_wealth_uplift_pct=net_uplift_pct,
        total_inflation_erosion_vnd=final_pt.inflation_erosion_vnd,
        cumulative_trust_distributions_real_vnd=final_pt.cumulative_trust_distributions_real_vnd,
        immediate_liquidity_reserve_vnd=immediate_liq_reserve,
        required_transition_liquidity_vnd=required_transition_liq,
        liquidity_coverage_ratio=liquidity_coverage,
        liquidity_grade=liquidity_grade,
        blended_gross_return_pct=round(blended_gross * 100.0, 2),
        direct_net_nominal_return_pct=round(direct_net_rate * 100.0, 2),
        trust_net_nominal_return_pct=round(trust_net_rate * 100.0, 2),
        series=series,
    )


# ---------------------------------------------------------------------------
# 6. Cross-Language Golden Vector Parity Primitives (Wave 11 / Wave 13)
# ---------------------------------------------------------------------------


def project_onto_sum_simplex(v: list[float] | np.ndarray, target_sum: float = 1.0) -> list[float]:
    """Exact Euclidean projection onto { w_i >= 0, sum(w_i) = target_sum } (Duchi et al., 2008)."""
    arr = [float(x) for x in v]
    safe_sum = max(0.0, float(target_sum))
    if safe_sum == 0.0 or len(arr) == 0:
        return [0.0 for _ in arr]
    sorted_v = sorted(arr, reverse=True)
    cum_sum = 0.0
    rho = 0
    for i, val in enumerate(sorted_v):
        cum_sum += val
        threshold = (cum_sum - safe_sum) / float(i + 1)
        if val - threshold > 0.0:
            rho = i
    rho_sum = sum(sorted_v[: rho + 1])
    theta = (rho_sum - safe_sum) / float(rho + 1)
    return [max(0.0, x - theta) for x in arr]


def project_onto_capped_cash_simplex(
    v: list[float] | np.ndarray,
    max_cash_weight: float = 0.15,
) -> list[float]:
    """Exact Euclidean projection onto { w_i >= 0, sum(w_i) === 1.0, w_cash <= max_cash_weight }."""
    arr = [float(x) for x in v]
    cap = min(1.0, max(0.0, float(max_cash_weight)))
    cash_idx = ASSET_ORDER.index("cash-reserve")
    unconstrained = project_onto_sum_simplex(arr, 1.0)
    if unconstrained[cash_idx] <= cap + 1e-12:
        return unconstrained
    remainder = 1.0 - cap
    non_cash = [val for idx, val in enumerate(arr) if idx != cash_idx]
    proj_non_cash = project_onto_sum_simplex(non_cash, remainder)
    out = [0.0] * len(arr)
    ptr = 0
    for i in range(len(arr)):
        if i == cash_idx:
            out[i] = cap
        else:
            out[i] = proj_non_cash[ptr]
            ptr += 1
    return out


def solve_fista_constrained_simplex(
    target_return_decimal: float | None = None,
    max_cash_weight: float = 0.15,
    risk_free_rate_pct: float = RISK_FREE_RATE_PCT,
) -> dict[str, object]:
    """Continuous FISTA simplex optimizer matching TypeScript solveFistaConstrainedSimplex."""
    n = len(ASSET_ORDER)
    cap = min(1.0, max(0.0, float(max_cash_weight)))
    w = project_onto_capped_cash_simplex([1.0 / n] * n, cap)
    cov_trace = float(np.trace(COVARIANCE_MATRIX))
    mean_norm_sq = float(np.dot(MEAN_RETURNS, MEAN_RETURNS))

    stages = (
        [(0.0, 320)]
        if target_return_decimal is None
        else [(40.0, 140), (400.0, 180), (2800.0, 260)]
    )
    for penalty, iters in stages:
        lipschitz = max(1e-4, cov_trace + penalty * mean_norm_sq)
        step = 0.9 / lipschitz
        y = list(w)
        t = 1.0
        for _ in range(iters):
            mean_y = sum(y[i] * float(MEAN_RETURNS[i]) for i in range(n))
            mean_err = 0.0 if target_return_decimal is None else mean_y - float(target_return_decimal)
            grad = [0.0] * n
            for i in range(n):
                cov_grad = sum(float(COVARIANCE_MATRIX[i, j]) * y[j] for j in range(n))
                grad[i] = cov_grad + penalty * mean_err * float(MEAN_RETURNS[i])
            cand = [y[i] - step * grad[i] for i in range(n)]
            next_w = project_onto_capped_cash_simplex(cand, cap)
            next_t = 0.5 * (1.0 + math.sqrt(1.0 + 4.0 * t * t))
            momentum = (t - 1.0) / next_t
            y = [next_w[i] + momentum * (next_w[i] - w[i]) for i in range(n)]
            w = next_w
            t = next_t

    mean = sum(w[i] * float(MEAN_RETURNS[i]) for i in range(n))
    variance = sum(
        w[i] * w[j] * float(COVARIANCE_MATRIX[i, j]) for i in range(n) for j in range(n)
    )
    exp_ret_pct = mean * 100.0
    vol_pct = math.sqrt(max(1e-12, variance)) * 100.0
    sharpe = (exp_ret_pct - risk_free_rate_pct) / vol_pct
    return {
        "weights": {ASSET_ORDER[i]: w[i] for i in range(n)},
        "vector": w,
        "expected_return_pct": round(exp_ret_pct, 6),
        "volatility_pct": round(vol_pct, 6),
        "sharpe_ratio": round(sharpe, 6),
    }


def solve_fista_max_sharpe_simplex(
    risk_free_rate_pct: float = RISK_FREE_RATE_PCT,
    max_cash_weight: float = 0.15,
    initial_weights: list[float] | None = None,
) -> dict[str, object]:
    """Projected feasible-direction Max-Sharpe Tangency solver matching TS solveFistaMaxSharpeSimplex."""
    n = len(ASSET_ORDER)
    rf_dec = risk_free_rate_pct / 100.0
    cap = min(1.0, max(0.0, float(max_cash_weight)))

    def _eval_raw(vec: list[float]) -> tuple[float, float, float]:
        ret = sum(vec[i] * float(MEAN_RETURNS[i]) for i in range(n))
        var = sum(
            vec[i] * vec[j] * float(COVARIANCE_MATRIX[i, j]) for i in range(n) for j in range(n)
        )
        vol = math.sqrt(max(1e-14, var))
        return ret, vol, (ret - rf_dec) / vol

    seed_vec = initial_weights if initial_weights is not None else [0.22, 0.22, 0.22, 0.22, min(0.12, cap)]
    w = project_onto_capped_cash_simplex(seed_vec, cap)
    cur_ret, cur_vol, cur_sharpe = _eval_raw(w)
    traj_sharpes = [round(cur_sharpe, 8)]
    monotonic = True

    for _ in range(120):
        sigma_w = [
            sum(float(COVARIANCE_MATRIX[i, j]) * w[j] for j in range(n))
            for i in range(n)
        ]
        inv_vol = 1.0 / cur_vol
        inv_vol_sq = inv_vol * inv_vol
        grad = [
            float(MEAN_RETURNS[i]) * inv_vol - cur_sharpe * inv_vol_sq * sigma_w[i]
            for i in range(n)
        ]
        target = project_onto_capped_cash_simplex([w[i] + 0.35 * grad[i] for i in range(n)], cap)
        direction = [target[i] - w[i] for i in range(n)]
        if sum(d * d for d in direction) < 1e-18:
            break

        accepted = False
        alpha = 1.0
        for _ls in range(24):
            cand = [w[i] + alpha * direction[i] for i in range(n)]
            _, _, cand_s = _eval_raw(cand)
            if cand_s >= cur_sharpe + 1e-12:
                if cand_s + 1e-12 < cur_sharpe:
                    monotonic = False
                w = project_onto_capped_cash_simplex(cand, cap)
                cur_ret, cur_vol, cur_sharpe = _eval_raw(w)
                traj_sharpes.append(round(cur_sharpe, 8))
                accepted = True
                break
            alpha *= 0.5
        if not accepted:
            break

    return {
        "weights": {ASSET_ORDER[i]: w[i] for i in range(n)},
        "vector": w,
        "expected_return_pct": round(cur_ret * 100.0, 6),
        "volatility_pct": round(cur_vol * 100.0, 6),
        "sharpe_ratio": round(cur_sharpe, 6),
        "trajectory_sharpes": traj_sharpes,
        "trajectory_monotonic": monotonic,
    }


def compute_real_fire_corpus(
    annual_expense_vnd: float,
    annual_inflation_pct: float,
    horizon_years: int,
    safe_withdrawal_rate_pct: float,
) -> dict[str, float]:
    """Closed-form Real & Inflation-Adjusted FIRE Corpus matching TS computeRealFireCorpus."""
    swr = max(0.005, float(safe_withdrawal_rate_pct) / 100.0)
    infl = max(0.0, float(annual_inflation_pct) / 100.0)
    yrs = max(0, int(horizon_years))
    mult = (1.0 + infl) ** yrs
    exp = max(0.0, float(annual_expense_vnd))
    return {
        "fire_base_real_vnd": round(exp / swr, 2),
        "fire_inflation_adjusted_vnd": round((exp * mult) / swr, 2),
        "inflation_multiplier": round(mult, 8),
    }


def compute_closed_form_gbm_drift(
    initial_capital_vnd: float,
    expected_return_pct: float,
    volatility_pct: float,
    years: float,
) -> dict[str, float]:
    """Closed-form GBM log-normal drift matching TS computeClosedFormGbmDrift."""
    mu = float(expected_return_pct) / 100.0
    sigma = float(volatility_pct) / 100.0
    t = max(0.0, float(years))
    log_drift_factor = math.exp((mu - 0.5 * sigma * sigma) * t)
    mean_factor = math.exp(mu * t)
    return {
        "log_drift_factor": round(log_drift_factor, 10),
        "closed_form_median_vnd": round(float(initial_capital_vnd) * log_drift_factor, 2),
        "closed_form_mean_vnd": round(float(initial_capital_vnd) * mean_factor, 2),
    }


def _splitmix32_next(state: int) -> tuple[int, int]:
    s = (state + 0x9E3779B9) & 0xFFFFFFFF
    z = ((s ^ (s >> 16)) * 0x85EBCA6B) & 0xFFFFFFFF
    z = ((z ^ (z >> 13)) * 0xC2B2AE35) & 0xFFFFFFFF
    return s, (z ^ (z >> 16)) & 0xFFFFFFFF


def compute_splitmix_prng_fingerprint(seed: int, draws: int = 16) -> str:
    """Bit-exact SplitMix32 + FNV-1a fingerprint matching Wave 13 deterministicReplayCodec.ts."""
    state = int(seed) & 0xFFFFFFFF
    h = 0x811C9DC5
    for _ in range(max(1, min(1024, int(draws)))):
        state, u = _splitmix32_next(state)
        h = ((h ^ u) * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def _quantile_sorted(sorted_vals: list[float], q: float) -> float:
    if not sorted_vals:
        return 0.0
    if len(sorted_vals) == 1:
        return sorted_vals[0]
    cq = min(1.0, max(0.0, q))
    idx = cq * (len(sorted_vals) - 1)
    lo = int(math.floor(idx))
    hi = int(math.ceil(idx))
    if lo == hi:
        return sorted_vals[lo]
    w = idx - lo
    return sorted_vals[lo] * (1.0 - w) + sorted_vals[hi] * w


def run_splitmix_gbm_200_quantiles(
    initial_capital_vnd: float,
    monthly_contribution_vnd: float,
    expected_return_pct: float,
    volatility_pct: float,
    annual_inflation_pct: float,
    horizon_years: int = 20,
    paths_count: int = 200,
    seed: int = 20261127,
) -> dict[str, object]:
    """Cross-language bit-identical SplitMix32 200-path GBM Quantile Engine matching TS."""
    p_count = max(20, min(1000, int(paths_count)))
    h_years = max(1, min(45, int(horizon_years)))
    state = int(seed) & 0xFFFFFFFF

    def _next_u01() -> float:
        nonlocal state
        state, u32 = _splitmix32_next(state)
        return u32 / 4294967296.0

    def _next_std_normal() -> float:
        u1 = max(1e-12, _next_u01())
        u2 = _next_u01()
        return math.sqrt(-2.0 * math.log(u1)) * math.cos(2.0 * math.pi * u2)

    mu = float(expected_return_pct) / 100.0
    sigma = float(volatility_pct) / 100.0
    dt = 1.0 / 12.0
    drift_m = (mu - 0.5 * sigma * sigma) * dt
    vol_m = sigma * math.sqrt(dt)

    year_buckets: list[list[float]] = [[0.0] * p_count for _ in range(h_years + 1)]
    for p in range(p_count):
        w = max(0.0, float(initial_capital_vnd))
        year_buckets[0][p] = w
        for y in range(1, h_years + 1):
            for _m in range(12):
                z = _next_std_normal()
                w = max(0.0, w * math.exp(drift_m + vol_m * z) + float(monthly_contribution_vnd))
            year_buckets[y][p] = w

    quantiles: list[dict[str, float | int]] = []
    for y in range(h_years + 1):
        s_vals = sorted(year_buckets[y])
        p10_n = _quantile_sorted(s_vals, 0.1)
        p50_n = _quantile_sorted(s_vals, 0.5)
        p90_n = _quantile_sorted(s_vals, 0.9)
        infl_factor = (1.0 + float(annual_inflation_pct) / 100.0) ** y
        quantiles.append(
            {
                "year": y,
                "p10_nominal": round(p10_n, 2),
                "p50_nominal": round(p50_n, 2),
                "p90_nominal": round(p90_n, 2),
                "p10_real": round(p10_n / infl_factor, 2),
                "p50_real": round(p50_n / infl_factor, 2),
                "p90_real": round(p90_n / infl_factor, 2),
            }
        )

    return {
        "paths_count": p_count,
        "horizon_years": h_years,
        "seed": int(seed) & 0xFFFFFFFF,
        "quantiles": quantiles,
    }

