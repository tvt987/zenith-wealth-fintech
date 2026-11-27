"""
Zenith Wealth v3.0 — FastAPI Integration & Quantitative Invariant Test Suite.

Verifies all 5 HTTP endpoints via FastAPI TestClient alongside core mathematical invariants:
- Deterministic seeded Monte Carlo FIRE trajectories and P10 <= P50 <= P90 monotonicity
- Markowitz Efficient Frontier convexity, simplex weight sum === 1.0, and Max Sharpe optimality
- Zero-sum Auto-Rebalancer cash neutrality (sum(delta_vnd) == 0)
- Multi-Currency FX Hedge strict volatility reduction & Wash-Sale-Safe Tax-Loss Harvesting
"""

from __future__ import annotations

import math

import numpy as np
import pytest
from fastapi.testclient import TestClient

from zenith_api.main import app
from zenith_api.quant_wealth import ASSET_ORDER, ASSET_SPECS, RISK_FREE_RATE_PCT, project_onto_simplex

client = TestClient(app)


# ---------------------------------------------------------------------------
# 1. Health & Security Headers
# ---------------------------------------------------------------------------


def test_health_endpoint_and_security_headers() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["service"] == "zenith-wealth-api"
    assert body["version"] == "4.0.0"
    assert len(body["engines"]) == 5
    assert "generational-estate-trust-simulator" in body["engines"]

    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["x-frame-options"] == "DENY"
    assert res.headers["referrer-policy"] == "strict-origin-when-cross-origin"


# ---------------------------------------------------------------------------
# 2. Monte Carlo FIRE Engine (/api/v1/wealth/monte-carlo)
# ---------------------------------------------------------------------------


def test_monte_carlo_bit_for_bit_determinism() -> None:
    payload = {
        "initial_capital_vnd": 1_500_000_000,
        "monthly_contribution_vnd": 50_000_000,
        "horizon_years": 20,
        "annual_inflation_pct": 3.8,
        "safe_withdrawal_rate_pct": 4.0,
        "monthly_retirement_expense_vnd": 65_000_000,
        "risk_profile": "balanced",
        "paths_count": 200,
        "seed": 20261127,
    }
    res_a = client.post("/api/v1/wealth/monte-carlo", json=payload)
    res_b = client.post("/api/v1/wealth/monte-carlo", json=payload)
    assert res_a.status_code == 200
    assert res_b.status_code == 200

    a, b = res_a.json(), res_b.json()
    assert a["paths_count"] == 200
    assert len(a["series"]) == 21
    assert a["final_point"] == b["final_point"]
    assert a["success_probability_pct"] == b["success_probability_pct"]
    assert a["fire_year_p50"] == b["fire_year_p50"]


def test_monte_carlo_strict_percentile_monotonicity_all_years() -> None:
    res = client.post(
        "/api/v1/wealth/monte-carlo",
        json={
            "horizon_years": 30,
            "risk_profile": "high-alpha",
            "paths_count": 200,
            "seed": 424242,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert len(data["series"]) == 31

    # Year 0 must equal exact initial capital across all percentiles
    y0 = data["series"][0]
    assert y0["p10_nominal"] == y0["p50_nominal"] == y0["p90_nominal"] == 1_200_000_000

    for pt in data["series"]:
        assert pt["p10_nominal"] <= pt["p50_nominal"] <= pt["p90_nominal"]
        assert pt["p10_real"] <= pt["p50_real"] <= pt["p90_real"]
        assert pt["p10_real"] >= 0


def test_monte_carlo_inflation_discounting_exactness() -> None:
    zero_inf = client.post(
        "/api/v1/wealth/monte-carlo",
        json={"annual_inflation_pct": 0.0, "horizon_years": 15, "seed": 999},
    ).json()
    for pt in zero_inf["series"]:
        assert pt["p50_real"] == pytest.approx(pt["p50_nominal"], rel=1e-6)
        assert pt["fire_target_real"] == pytest.approx(pt["fire_target_nominal"], rel=1e-6)

    with_inf = client.post(
        "/api/v1/wealth/monte-carlo",
        json={"annual_inflation_pct": 4.5, "horizon_years": 15, "seed": 999},
    ).json()
    final_pt = with_inf["final_point"]
    expected_real = final_pt["p50_nominal"] / (1.045**15)
    assert final_pt["p50_real"] == pytest.approx(expected_real, rel=1e-4)
    assert final_pt["p50_real"] < final_pt["p50_nominal"]


def test_monte_carlo_higher_dca_improves_median_and_success_rate() -> None:
    low = client.post(
        "/api/v1/wealth/monte-carlo",
        json={"monthly_contribution_vnd": 20_000_000, "seed": 777},
    ).json()
    high = client.post(
        "/api/v1/wealth/monte-carlo",
        json={"monthly_contribution_vnd": 85_000_000, "seed": 777},
    ).json()
    assert high["final_point"]["p50_real"] > low["final_point"]["p50_real"]
    assert high["success_probability_pct"] >= low["success_probability_pct"]


def test_monte_carlo_fire_boundary_cases_immediate_and_unreachable() -> None:
    immediate = client.post(
        "/api/v1/wealth/monte-carlo",
        json={
            "initial_capital_vnd": 25_000_000_000,
            "monthly_retirement_expense_vnd": 50_000_000,
            "safe_withdrawal_rate_pct": 4.0,
        },
    ).json()
    assert immediate["fire_year_p50"] == 0.0
    assert immediate["fire_year_p10"] == 0.0

    unreachable = client.post(
        "/api/v1/wealth/monte-carlo",
        json={
            "initial_capital_vnd": 50_000_000,
            "monthly_contribution_vnd": 5_000_000,
            "horizon_years": 5,
            "monthly_retirement_expense_vnd": 200_000_000,
            "safe_withdrawal_rate_pct": 3.5,
            "risk_profile": "conservative",
        },
    ).json()
    assert unreachable["fire_year_p50"] is None
    assert unreachable["success_probability_pct"] == 0.0


def test_monte_carlo_rejects_invalid_payload_with_422() -> None:
    res = client.post(
        "/api/v1/wealth/monte-carlo",
        json={"horizon_years": 0, "initial_capital_vnd": -100},
    )
    assert res.status_code == 422


# ---------------------------------------------------------------------------
# 3. Markowitz Efficient Frontier & Max Sharpe (/api/v1/wealth/efficient-frontier)
# ---------------------------------------------------------------------------


def test_simplex_projection_unit_invariant() -> None:
    vec = np.array([-0.4, 1.5, 0.25, -0.1, 0.9], dtype=np.float64)
    proj = project_onto_simplex(vec)
    assert math.isclose(float(np.sum(proj)), 1.0, abs_tol=1e-9)
    assert np.all(proj >= 0.0)


def test_efficient_frontier_40_points_monotonic_and_weights_sum_to_one() -> None:
    res = client.post("/api/v1/wealth/efficient-frontier", json={"points_count": 40})
    assert res.status_code == 200
    data = res.json()

    assert data["points_count"] == 40
    assert len(data["frontier"]) == 40

    for idx, pt in enumerate(data["frontier"]):
        weights = pt["weights"]
        assert set(weights.keys()) == set(ASSET_ORDER)
        assert sum(weights.values()) == pytest.approx(1.0, abs=1e-6)
        assert all(w >= 0.0 for w in weights.values())
        if idx > 0:
            prev = data["frontier"][idx - 1]
            assert pt["volatility_pct"] >= prev["volatility_pct"]
            assert pt["expected_return_pct"] >= prev["expected_return_pct"] - 1e-3

    assert sum(data["max_sharpe"]["weights"].values()) == pytest.approx(1.0, abs=1e-6)
    assert sum(data["min_variance"]["weights"].values()) == pytest.approx(1.0, abs=1e-6)


def test_efficient_frontier_max_sharpe_beats_all_single_assets() -> None:
    data = client.post("/api/v1/wealth/efficient-frontier", json={}).json()
    max_sharpe = data["max_sharpe"]
    assert max_sharpe["sharpe_ratio"] > 0.65
    assert max_sharpe["weights"]["cash-reserve"] <= 0.15 + 1e-6

    for asset_id in ASSET_ORDER:
        spec = ASSET_SPECS[asset_id]
        single_sharpe = (float(spec["expected_return_pct"]) - RISK_FREE_RATE_PCT) / float(spec["volatility_pct"])
        assert max_sharpe["sharpe_ratio"] >= single_sharpe


def test_efficient_frontier_min_variance_beats_minimum_single_asset_volatility() -> None:
    data = client.post("/api/v1/wealth/efficient-frontier", json={}).json()
    min_asset_vol = min(float(ASSET_SPECS[a]["volatility_pct"]) for a in ASSET_ORDER)
    assert data["min_variance"]["volatility_pct"] <= min_asset_vol + 1e-3


def test_efficient_frontier_evaluates_current_portfolio_efficiency_gap() -> None:
    res = client.post(
        "/api/v1/wealth/efficient-frontier",
        json={
            "current_weights": {
                "equity-etf": 0.0,
                "tech-ai": 1.0,
                "vn-bonds": 0.0,
                "gold-commodities": 0.0,
                "cash-reserve": 0.0,
            }
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["current_portfolio"] is not None
    assert data["sharpe_uplift_available"] > 0.15
    assert data["efficiency_score_pct"] < 90


# ---------------------------------------------------------------------------
# 4. Zero-Sum Auto-Rebalancer (/api/v1/wealth/rebalance)
# ---------------------------------------------------------------------------


def test_rebalance_zero_sum_invariant_with_odd_prime_holdings() -> None:
    res = client.post(
        "/api/v1/wealth/rebalance",
        json={
            "current_holdings_vnd": {
                "equity-etf": 1_234_567_891,
                "tech-ai": 876_543_217,
                "vn-bonds": 412_345_679,
                "gold-commodities": 298_765_433,
                "cash-reserve": 177_777_783,
            },
            "target_weights": {
                "equity-etf": 0.31,
                "tech-ai": 0.23,
                "vn-bonds": 0.27,
                "gold-commodities": 0.13,
                "cash-reserve": 0.06,
            },
        },
    )
    assert res.status_code == 200
    data = res.json()

    deltas = [t["delta_vnd"] for t in data["tickets"]]
    assert sum(deltas) == 0
    assert data["net_delta_vnd"] == 0
    assert data["total_buy_vnd"] == data["total_sell_vnd"]
    assert sum(t["target_amount_vnd"] for t in data["tickets"]) == data["total_portfolio_vnd"]
    assert sum(data["normalized_target_weights"].values()) == pytest.approx(1.0, abs=1e-6)
    assert any(t["action"] == "BUY" for t in data["tickets"])
    assert any(t["action"] == "SELL" for t in data["tickets"])


def test_rebalance_already_balanced_portfolio_produces_all_hold_zero_turnover() -> None:
    res = client.post(
        "/api/v1/wealth/rebalance",
        json={
            "current_holdings_vnd": {
                "equity-etf": 350_000_000,
                "tech-ai": 200_000_000,
                "vn-bonds": 250_000_000,
                "gold-commodities": 120_000_000,
                "cash-reserve": 80_000_000,
            },
            "target_weights": {
                "equity-etf": 35,
                "tech-ai": 20,
                "vn-bonds": 25,
                "gold-commodities": 12,
                "cash-reserve": 8,
            },
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["net_delta_vnd"] == 0
    assert data["total_buy_vnd"] == 0
    assert data["total_sell_vnd"] == 0
    assert data["turnover_pct"] == 0.0
    assert all(t["action"] == "HOLD" for t in data["tickets"])


def test_rebalance_rejects_negative_holdings_or_zero_weights() -> None:
    bad_holdings = client.post(
        "/api/v1/wealth/rebalance",
        json={
            "current_holdings_vnd": {
                "equity-etf": -100,
                "tech-ai": 0,
                "vn-bonds": 0,
                "gold-commodities": 0,
                "cash-reserve": 0,
            }
        },
    )
    assert bad_holdings.status_code == 422

    zero_weights = client.post(
        "/api/v1/wealth/rebalance",
        json={
            "target_weights": {
                "equity-etf": 0,
                "tech-ai": 0,
                "vn-bonds": 0,
                "gold-commodities": 0,
                "cash-reserve": 0,
            }
        },
    )
    assert zero_weights.status_code == 422


# ---------------------------------------------------------------------------
# 5. Multi-Currency FX Hedging & Tax-Loss Harvesting (/api/v1/wealth/fx-tax-hedge)
# ---------------------------------------------------------------------------


def test_fx_hedge_strictly_reduces_fx_volatility_and_var_monotonically() -> None:
    h0 = client.post("/api/v1/wealth/fx-tax-hedge", json={"forward_hedge_ratio": 0.0}).json()
    h50 = client.post("/api/v1/wealth/fx-tax-hedge", json={"forward_hedge_ratio": 0.5}).json()
    h100 = client.post("/api/v1/wealth/fx-tax-hedge", json={"forward_hedge_ratio": 1.0}).json()

    assert h0["hedged_fx_volatility_pct"] == pytest.approx(h0["unhedged_fx_volatility_pct"], abs=1e-6)
    assert h50["hedged_fx_volatility_pct"] < h0["hedged_fx_volatility_pct"]
    assert h100["hedged_fx_volatility_pct"] < h50["hedged_fx_volatility_pct"]
    assert h100["volatility_reduction_pct"] > h50["volatility_reduction_pct"] > 0
    assert h100["fx_var_95_hedged_vnd"] < h50["fx_var_95_hedged_vnd"] < h0["fx_var_95_unhedged_vnd"]


def test_fx_hedge_full_coverage_neutralizes_usd_eur_drawdown_while_keeping_gold_upside() -> None:
    res = client.post(
        "/api/v1/wealth/fx-tax-hedge",
        json={
            "portfolio_aum_vnd": 15_000_000_000,
            "usd_vnd_shock_pct": -12.0,
            "eur_vnd_shock_pct": -10.0,
            "gold_shock_pct": 14.0,
            "forward_hedge_ratio": 1.0,
            "annual_carry_cost_bps": 120,
        },
    )
    assert res.status_code == 200
    data = res.json()

    assert sum(data["normalized_sleeve_weights"].values()) == pytest.approx(1.0, abs=1e-6)
    sleeves = {s["sleeve"]: s for s in data["sleeves"]}
    assert sleeves["USD"]["hedged_pnl_vnd"] == 0
    assert sleeves["EUR"]["hedged_pnl_vnd"] == 0
    assert sleeves["XAU_SJC"]["hedged_pnl_vnd"] == sleeves["XAU_SJC"]["unhedged_pnl_vnd"] > 0
    assert data["net_hedged_pnl_vnd"] > data["unhedged_pnl_vnd"]
    assert data["hedge_protection_delta_vnd"] > 0


def test_fx_hedge_zero_ratio_has_zero_carry_and_equals_unhedged() -> None:
    data = client.post(
        "/api/v1/wealth/fx-tax-hedge",
        json={"forward_hedge_ratio": 0.0, "usd_vnd_shock_pct": 8.0, "gold_shock_pct": 5.0},
    ).json()
    assert data["forward_carry_cost_vnd"] == 0
    assert data["net_hedged_pnl_vnd"] == data["unhedged_pnl_vnd"]
    assert data["hedge_protection_delta_vnd"] == 0


def test_tax_loss_harvesting_blocks_wash_sale_lots_and_generates_positive_net_alpha() -> None:
    res = client.post(
        "/api/v1/wealth/fx-tax-hedge",
        json={
            "portfolio_aum_vnd": 12_000_000_000,
            "tax_loss_harvesting_enabled": True,
            "capital_gains_tax_rate_pct": 20.0,
        },
    )
    assert res.status_code == 200
    data = res.json()

    assert data["harvested_lots_count"] == 3
    assert data["wash_sale_blocked_count"] == 1
    assert data["net_tax_alpha_vnd"] == data["gross_tax_savings_vnd"] - data["total_execution_cost_vnd"]
    assert data["net_tax_alpha_vnd"] > 0
    assert data["net_tax_alpha_usd"] > 0
    assert data["net_tax_alpha_bps"] > 100.0
    assert data["compounded_10yr_tax_alpha_vnd"] > data["net_tax_alpha_vnd"] * 2

    wash_locked = [lot for lot in data["tax_lots"] if lot["reason_code"] == "WASH_SALE_LOCK"]
    assert len(wash_locked) == 1
    assert wash_locked[0]["wash_sale_blocked"] is True
    assert wash_locked[0]["net_tax_savings_vnd"] == 0


def test_tax_loss_harvesting_toggle_off_produces_zero_harvested_alpha() -> None:
    data = client.post(
        "/api/v1/wealth/fx-tax-hedge",
        json={"tax_loss_harvesting_enabled": False},
    ).json()
    assert data["tlh_enabled"] is False
    assert data["harvested_lots_count"] == 0
    assert data["net_tax_alpha_vnd"] == 0
    assert data["net_tax_alpha_bps"] == 0.0
    assert data["compounded_10yr_tax_alpha_vnd"] == 0


def test_tax_loss_harvesting_custom_lots_and_validation() -> None:
    custom = client.post(
        "/api/v1/wealth/fx-tax-hedge",
        json={
            "portfolio_aum_vnd": 10_000_000_000,
            "capital_gains_tax_rate_pct": 25.0,
            "tax_lots": [
                {
                    "id": "custom-loss",
                    "ticker": "VTI",
                    "replacement_ticker": "ITOT",
                    "sleeve": "USD",
                    "cost_basis_vnd": 3_000_000_000,
                    "market_value_vnd": 2_500_000_000,
                    "holding_days": 120,
                    "recent_purchase_within_30d": False,
                    "pair_correlation": 0.995,
                },
                {
                    "id": "custom-wash",
                    "ticker": "QQQ",
                    "replacement_ticker": "QQQM",
                    "sleeve": "USD",
                    "cost_basis_vnd": 2_000_000_000,
                    "market_value_vnd": 1_700_000_000,
                    "holding_days": 10,
                    "recent_purchase_within_30d": True,
                    "pair_correlation": 0.998,
                },
            ],
        },
    )
    assert custom.status_code == 200
    body = custom.json()
    assert body["harvested_lots_count"] == 1
    assert body["wash_sale_blocked_count"] == 1
    # 500M loss * 25% = 125M gross - (2.5B * 0.0018 = 4.5M) = 120.5M net
    assert body["net_tax_alpha_vnd"] == 120_500_000

    out_of_bounds = client.post(
        "/api/v1/wealth/fx-tax-hedge",
        json={"usd_vnd_shock_pct": 35.0, "forward_hedge_ratio": 1.5},
    )
    assert out_of_bounds.status_code == 422


# ---------------------------------------------------------------------------
# 6. Generational Estate Transfer & Family Trust (/api/v1/wealth/estate-transfer)
# ---------------------------------------------------------------------------


def test_estate_transfer_default_21_4b_mandate_and_sum_to_100_invariant() -> None:
    res = client.post("/api/v1/wealth/estate-transfer", json={})
    assert res.status_code == 200
    data = res.json()

    assert data["estate_aum_vnd"] == 21_400_000_000
    assert data["heirs_count"] == 3
    assert data["horizon_years"] == 25
    assert len(data["heirs"]) == 3
    assert len(data["series"]) == 26
    total_share = sum(data["normalized_heir_shares_pct"]) + data["normalized_philanthropy_pct"]
    assert total_share == pytest.approx(100.0, abs=1e-6)
    assert data["final_trust_real_vnd"] > data["final_direct_real_vnd"]
    assert data["net_real_wealth_preserved_vnd"] > 3_000_000_000


def test_estate_transfer_supports_2_3_and_4_heirs_with_custom_weights() -> None:
    for count, raw_weights in (
        (2, [60.0, 40.0]),
        (3, [50.0, 30.0, 20.0]),
        (4, [40.0, 30.0, 20.0, 10.0]),
    ):
        res = client.post(
            "/api/v1/wealth/estate-transfer",
            json={
                "heirs_count": count,
                "heir_shares_pct": raw_weights,
                "philanthropy_pct": 12.0,
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert len(body["heirs"]) == count
        assert sum(body["normalized_heir_shares_pct"]) == pytest.approx(88.0, abs=1e-6)
        assert body["normalized_philanthropy_pct"] == pytest.approx(12.0, abs=1e-6)


def test_estate_transfer_philanthropy_boundary_zero_and_twenty_percent() -> None:
    zero = client.post(
        "/api/v1/wealth/estate-transfer",
        json={"heirs_count": 2, "philanthropy_pct": 0.0},
    ).json()
    assert zero["philanthropy"]["share_pct"] == 0.0
    assert zero["philanthropy"]["trust_final_real_vnd"] == 0
    assert sum(h["share_pct"] for h in zero["heirs"]) == pytest.approx(100.0, abs=1e-6)

    max_phil = client.post(
        "/api/v1/wealth/estate-transfer",
        json={"heirs_count": 4, "philanthropy_pct": 20.0},
    ).json()
    assert max_phil["philanthropy"]["share_pct"] == 20.0
    assert max_phil["philanthropy"]["trust_final_real_vnd"] > 0
    assert max_phil["philanthropy"]["annual_real_grant_vnd"] > 0
    assert sum(h["share_pct"] for h in max_phil["heirs"]) == pytest.approx(80.0, abs=1e-6)


def test_estate_transfer_exact_upfront_friction_and_trust_fee_savings() -> None:
    res = client.post(
        "/api/v1/wealth/estate-transfer",
        json={
            "estate_aum_vnd": 30_000_000_000,
            "liquidity_reserve_pct": 20.0,
            "direct_transfer_fee_pct": 7.0,
            "market_impact_slippage_pct": 4.0,
            "trust_setup_fee_pct": 1.0,
        },
    )
    assert res.status_code == 200
    data = res.json()

    assert data["direct_transfer_fee_vnd"] == 2_100_000_000
    # 30B * 80% illiquid * 4% impact = 960M
    assert data["direct_market_impact_vnd"] == 960_000_000
    assert data["direct_upfront_friction_vnd"] == 3_060_000_000
    assert data["trust_setup_fee_vnd"] == 300_000_000
    assert data["upfront_fee_savings_vnd"] == 2_760_000_000
    assert data["trust_start_corpus_vnd"] == 29_700_000_000
    assert data["direct_start_corpus_vnd"] == 26_940_000_000


def test_estate_transfer_liquidity_reserve_reduces_slippage_and_improves_lcr() -> None:
    low = client.post(
        "/api/v1/wealth/estate-transfer",
        json={"liquidity_reserve_pct": 5.0},
    ).json()
    mid = client.post(
        "/api/v1/wealth/estate-transfer",
        json={"liquidity_reserve_pct": 15.0},
    ).json()
    high = client.post(
        "/api/v1/wealth/estate-transfer",
        json={"liquidity_reserve_pct": 30.0},
    ).json()

    assert high["direct_market_impact_vnd"] < mid["direct_market_impact_vnd"] < low["direct_market_impact_vnd"]
    assert high["liquidity_coverage_ratio"] > mid["liquidity_coverage_ratio"] > low["liquidity_coverage_ratio"]
    assert low["liquidity_grade"] == "ILLIQUID_RISK"
    assert high["liquidity_grade"] == "SOVEREIGN"


def test_estate_transfer_inflation_discounting_and_erosion_exactness() -> None:
    zero_inf = client.post(
        "/api/v1/wealth/estate-transfer",
        json={"annual_inflation_pct": 0.0, "horizon_years": 20},
    ).json()
    for pt in zero_inf["series"]:
        assert pt["trust_real_vnd"] == pt["trust_nominal_vnd"]
        assert pt["direct_real_vnd"] == pt["direct_nominal_vnd"]
        assert pt["inflation_erosion_vnd"] == 0

    with_inf = client.post(
        "/api/v1/wealth/estate-transfer",
        json={"annual_inflation_pct": 4.2, "horizon_years": 20},
    ).json()
    expected_real = with_inf["final_trust_nominal_vnd"] / (1.042**20)
    assert with_inf["final_trust_real_vnd"] == pytest.approx(expected_real, rel=1e-4)
    assert with_inf["total_inflation_erosion_vnd"] == (
        with_inf["final_trust_nominal_vnd"] - with_inf["final_trust_real_vnd"]
    )
    assert with_inf["total_inflation_erosion_vnd"] > 0


def test_estate_transfer_exact_integer_wealth_conservation_across_heirs_and_endowment() -> None:
    res = client.post(
        "/api/v1/wealth/estate-transfer",
        json={
            "estate_aum_vnd": 27_345_678_901,
            "heirs_count": 4,
            "heir_shares_pct": [33.0, 27.0, 21.0, 19.0],
            "philanthropy_pct": 13.5,
            "horizon_years": 25,
        },
    )
    assert res.status_code == 200
    data = res.json()

    sum_trust = sum(h["trust_final_real_vnd"] for h in data["heirs"]) + data["philanthropy"]["trust_final_real_vnd"]
    sum_direct = sum(h["direct_final_real_vnd"] for h in data["heirs"]) + data["philanthropy"]["direct_final_real_vnd"]
    sum_init = sum(h["initial_allocation_vnd"] for h in data["heirs"]) + data["philanthropy"]["initial_allocation_vnd"]

    assert sum_trust == data["final_trust_real_vnd"]
    assert sum_direct == data["final_direct_real_vnd"]
    assert sum_init == data["estate_aum_vnd"]


def test_estate_transfer_horizon_sensitivity_10y_vs_25y_vs_30y() -> None:
    h10 = client.post("/api/v1/wealth/estate-transfer", json={"horizon_years": 10}).json()
    h25 = client.post("/api/v1/wealth/estate-transfer", json={"horizon_years": 25}).json()
    h30 = client.post("/api/v1/wealth/estate-transfer", json={"horizon_years": 30}).json()

    assert len(h10["series"]) == 11
    assert len(h25["series"]) == 26
    assert len(h30["series"]) == 31
    assert h30["final_trust_real_vnd"] > h25["final_trust_real_vnd"] > h10["final_trust_real_vnd"]
    assert h30["net_real_wealth_preserved_vnd"] > h25["net_real_wealth_preserved_vnd"] > h10["net_real_wealth_preserved_vnd"]


def test_estate_transfer_dividend_tax_deferral_expands_trust_advantage() -> None:
    low_div = client.post(
        "/api/v1/wealth/estate-transfer",
        json={"dividend_yield_pct": 0.5},
    ).json()
    high_div = client.post(
        "/api/v1/wealth/estate-transfer",
        json={"dividend_yield_pct": 5.5},
    ).json()
    assert high_div["net_real_wealth_preserved_vnd"] > low_div["net_real_wealth_preserved_vnd"]
    assert (high_div["trust_net_nominal_return_pct"] - high_div["direct_net_nominal_return_pct"]) > (
        low_div["trust_net_nominal_return_pct"] - low_div["direct_net_nominal_return_pct"]
    )


def test_estate_transfer_honest_breakeven_when_trust_admin_fee_is_excessive() -> None:
    res = client.post(
        "/api/v1/wealth/estate-transfer",
        json={
            "horizon_years": 30,
            "direct_transfer_fee_pct": 0.5,
            "market_impact_slippage_pct": 0.0,
            "trust_setup_fee_pct": 3.0,
            "trust_annual_admin_bps": 190,
            "dividend_yield_pct": 0.0,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["trust_net_nominal_return_pct"] < data["direct_net_nominal_return_pct"]
    assert data["net_real_wealth_preserved_vnd"] < 0


def test_estate_transfer_is_deterministic_and_scales_with_aum() -> None:
    run_a = client.post("/api/v1/wealth/estate-transfer", json={"estate_aum_vnd": 20_000_000_000}).json()
    run_b = client.post("/api/v1/wealth/estate-transfer", json={"estate_aum_vnd": 20_000_000_000}).json()
    doubled = client.post("/api/v1/wealth/estate-transfer", json={"estate_aum_vnd": 40_000_000_000}).json()

    assert run_a == run_b
    assert doubled["final_trust_real_vnd"] == pytest.approx(run_a["final_trust_real_vnd"] * 2, rel=1e-5)
    assert doubled["liquidity_coverage_ratio"] == run_a["liquidity_coverage_ratio"]


def test_estate_transfer_rejects_invalid_bounds_and_mismatched_heir_weights_with_422() -> None:
    bad_heirs = client.post("/api/v1/wealth/estate-transfer", json={"heirs_count": 5})
    assert bad_heirs.status_code == 422

    bad_phil = client.post("/api/v1/wealth/estate-transfer", json={"philanthropy_pct": 25.0})
    assert bad_phil.status_code == 422

    bad_horizon = client.post("/api/v1/wealth/estate-transfer", json={"horizon_years": 5})
    assert bad_horizon.status_code == 422

    mismatched_len = client.post(
        "/api/v1/wealth/estate-transfer",
        json={"heirs_count": 3, "heir_shares_pct": [50.0, 50.0]},
    )
    assert mismatched_len.status_code == 422
