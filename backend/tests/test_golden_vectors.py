"""
Cross-language parity verification suite against shared tests/golden_vectors.json.
Verifies identical outputs across Python 3.12 FastAPI and TypeScript Vitest for:
1. FISTA Simplex Optimizer (sum(w_i) === 1.0, w_i >= 0, w_cash <= 0.15, monotonic Sharpe)
2. Zero-Sum VND Rebalance (exact 0 VND net residual & ticket-level parity)
3. GBM Monte Carlo Quantiles (0 <= P10 <= P50 <= P90 & closed-form log-normal drift)
4. Real FIRE Number (FIRE_real = (annual_expense * (1 + inflation)^years) / swr)
5. Wave 13 Canonical Replay Codec SHA-256 & SplitMix32 fingerprint
"""

from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from zenith_api.main import app
from zenith_api.quant_wealth import (
    compute_closed_form_gbm_drift,
    compute_real_fire_corpus,
    compute_splitmix_prng_fingerprint,
    project_onto_capped_cash_simplex,
    project_onto_sum_simplex,
    run_splitmix_gbm_200_quantiles,
    solve_fista_constrained_simplex,
    solve_fista_max_sharpe_simplex,
)

GOLDEN_PATH = Path(__file__).resolve().parents[2] / "tests" / "golden_vectors.json"
GOLDEN = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))
client = TestClient(app)


def test_golden_vectors_file_schema() -> None:
    assert GOLDEN["app_id"] == "zenith-wealth-fintech"
    assert len(GOLDEN["asset_order"]) == 5


def test_golden_fista_simplex_projection_and_cash_cap() -> None:
    for case in GOLDEN["fista_simplex_optimizer"]["simplex_projection_cases"]:
        std = project_onto_sum_simplex(case["input"], 1.0)
        capped = project_onto_capped_cash_simplex(case["input"], case["max_cash_weight"])

        assert math.isclose(sum(std), 1.0, abs_tol=1e-9)
        assert math.isclose(sum(capped), 1.0, abs_tol=1e-9)
        assert all(w >= 0.0 for w in std)
        assert all(w >= 0.0 for w in capped)
        assert capped[4] <= case["max_cash_weight"] + 1e-9
        assert std == pytest.approx(case["expected_standard_simplex"], abs=1e-8)
        assert capped == pytest.approx(case["expected_capped_simplex"], abs=1e-8)


def test_golden_fista_frontier_and_monotonic_max_sharpe() -> None:
    for fc in GOLDEN["fista_simplex_optimizer"]["constrained_frontier_cases"]:
        res = solve_fista_constrained_simplex(
            fc["target_return_decimal"], fc["max_cash_weight"], fc["risk_free_rate_pct"]
        )
        vec = res["vector"]
        assert isinstance(vec, list)
        assert math.isclose(sum(vec), 1.0, abs_tol=1e-9)
        assert all(w >= 0.0 for w in vec)
        assert vec[4] <= fc["max_cash_weight"] + 1e-9
        assert vec == pytest.approx(fc["expected"]["vector"], abs=1e-7)
        assert res["sharpe_ratio"] == pytest.approx(fc["expected"]["sharpe_ratio"], abs=1e-5)

    for tc in GOLDEN["fista_simplex_optimizer"]["max_sharpe_tangency_cases"]:
        res = solve_fista_max_sharpe_simplex(tc["risk_free_rate_pct"], tc["max_cash_weight"])
        vec = res["vector"]
        traj = res["trajectory_sharpes"]
        assert isinstance(vec, list) and isinstance(traj, list)
        assert math.isclose(sum(vec), 1.0, abs_tol=1e-9)
        assert vec[4] <= tc["max_cash_weight"] + 1e-9
        assert res["trajectory_monotonic"] is True
        for k in range(1, len(traj)):
            assert traj[k] >= traj[k - 1] - 1e-12
        assert vec == pytest.approx(tc["expected"]["vector"], abs=1e-6)
        assert res["sharpe_ratio"] == pytest.approx(tc["expected"]["sharpe_ratio"], abs=1e-5)


def test_golden_zero_sum_vnd_rebalance_via_fastapi() -> None:
    for rc in GOLDEN["zero_sum_vnd_rebalance"]:
        resp = client.post(
            "/api/v1/wealth/rebalance",
            json={
                "current_holdings_vnd": rc["holdings_vnd"],
                "target_weights": rc["target_weights"],
                "min_trade_vnd": rc["min_trade_vnd"],
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["net_delta_vnd"] == 0
        assert body["total_buy_vnd"] == body["total_sell_vnd"]
        assert sum(t["delta_vnd"] for t in body["tickets"]) == 0
        assert body["total_portfolio_vnd"] == rc["expected"]["total_portfolio_vnd"]
        assert body["total_buy_vnd"] == rc["expected"]["total_buy_vnd"]
        assert body["total_sell_vnd"] == rc["expected"]["total_sell_vnd"]

        for actual_t, exp_t in zip(body["tickets"], rc["expected"]["tickets"], strict=True):
            assert actual_t["asset_id"] == exp_t["asset_id"]
            assert actual_t["target_amount_vnd"] == exp_t["target_amount_vnd"]
            assert actual_t["delta_vnd"] == exp_t["delta_vnd"]
            assert actual_t["action"] == exp_t["action"]


def test_golden_gbm_closed_form_drift_and_200_path_quantiles() -> None:
    for gc in GOLDEN["gbm_monte_carlo_quantiles"]["closed_form_drift_cases"]:
        res = compute_closed_form_gbm_drift(
            gc["initial_capital_vnd"],
            gc["expected_return_pct"],
            gc["volatility_pct"],
            gc["years"],
        )
        assert res["log_drift_factor"] == pytest.approx(gc["expected"]["log_drift_factor"], abs=1e-8)
        assert res["closed_form_median_vnd"] == pytest.approx(gc["expected"]["closed_form_median_vnd"], abs=1e-1)
        assert res["closed_form_mean_vnd"] == pytest.approx(gc["expected"]["closed_form_mean_vnd"], abs=1e-1)

    mc_spec = GOLDEN["gbm_monte_carlo_quantiles"]["seeded_200_path_case"]
    mc = run_splitmix_gbm_200_quantiles(**mc_spec["input"])
    quantiles = mc["quantiles"]
    assert isinstance(quantiles, list) and len(quantiles) == 21
    for q in quantiles:
        assert 0.0 <= q["p10_nominal"] <= q["p50_nominal"] <= q["p90_nominal"]
        assert 0.0 <= q["p10_real"] <= q["p50_real"] <= q["p90_real"]

    for cp in mc_spec["checkpoints"]:
        actual = quantiles[cp["year"]]
        assert actual["p10_nominal"] == pytest.approx(cp["p10_nominal"], abs=0.5)
        assert actual["p50_nominal"] == pytest.approx(cp["p50_nominal"], abs=0.5)
        assert actual["p90_nominal"] == pytest.approx(cp["p90_nominal"], abs=0.5)
        assert actual["p50_real"] == pytest.approx(cp["p50_real"], abs=0.5)


def test_golden_real_fire_number_and_fastapi_monte_carlo_parity() -> None:
    for fc in GOLDEN["real_fire_number"]:
        res = compute_real_fire_corpus(
            fc["annual_expense_vnd"],
            fc["annual_inflation_pct"],
            fc["horizon_years"],
            fc["safe_withdrawal_rate_pct"],
        )
        assert res["fire_base_real_vnd"] == pytest.approx(fc["expected"]["fire_base_real_vnd"], abs=1e-2)
        assert res["fire_inflation_adjusted_vnd"] == pytest.approx(
            fc["expected"]["fire_inflation_adjusted_vnd"], abs=1e-2
        )

        # Also verify live /api/v1/wealth/monte-carlo returns exact fire_target_real & nominal_final
        api_resp = client.post(
            "/api/v1/wealth/monte-carlo",
            json={
                "monthly_retirement_expense_vnd": fc["annual_expense_vnd"] / 12.0,
                "annual_inflation_pct": fc["annual_inflation_pct"],
                "horizon_years": fc["horizon_years"],
                "safe_withdrawal_rate_pct": fc["safe_withdrawal_rate_pct"],
            },
        )
        assert api_resp.status_code == 200
        api_body = api_resp.json()
        assert api_body["fire_target_real_vnd"] == pytest.approx(fc["expected"]["fire_base_real_vnd"], abs=1.0)
        assert api_body["fire_target_nominal_final_vnd"] == pytest.approx(
            fc["expected"]["fire_inflation_adjusted_vnd"], abs=1.0
        )


def test_golden_wave13_replay_codec_sha256_vector() -> None:
    rv = GOLDEN["replay_codec_vector"]
    assert compute_splitmix_prng_fingerprint(rv["seed"], 16) == rv["prng_check"]
    digest = hashlib.sha256(("TVT-REPLAY-V1\n" + rv["canonical_json"]).encode("utf-8")).hexdigest()
    assert digest == rv["sha256_digest_hex"]
