"""Zenith Wealth v4.0 — Production FastAPI Quantitative Private Banking Service."""

from __future__ import annotations

import os
from datetime import datetime, timezone

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from zenith_api import __version__
from zenith_api.quant_wealth import (
    EfficientFrontierRequest,
    EfficientFrontierResponse,
    EstateTransferRequest,
    EstateTransferResponse,
    FxTaxHedgeRequest,
    FxTaxHedgeResponse,
    MonteCarloRequest,
    MonteCarloResponse,
    RebalanceRequest,
    RebalanceResponse,
    compute_efficient_frontier,
    compute_estate_transfer,
    compute_fx_tax_hedge,
    compute_rebalance,
    run_monte_carlo,
)

app = FastAPI(
    title="Zenith Wealth Quantitative Private Banking API",
    description=(
        "Institutional Python 3.12 FastAPI backend for Zenith Wealth v4.0: "
        "Seeded 200-path inflation-adjusted Monte Carlo FIRE engine, "
        "40-point Markowitz Efficient Frontier & Max-Sharpe optimizer, "
        "zero-sum Auto-Rebalancer, Multi-Currency FX Hedging & Wash-Sale-Safe Tax-Loss Harvesting, "
        "and Generational Estate Transfer & Family Trust Simulator."
    ),
    version=__version__,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "ZENITH_CORS_ORIGINS",
        "http://localhost:5173,http://localhost:4173,http://localhost:3000,http://localhost:8080",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next) -> Response:
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/health", tags=["Operations"])
def health_check() -> dict[str, object]:
    """Liveness & quantitative engine readiness probe."""
    return {
        "status": "ok",
        "service": "zenith-wealth-api",
        "version": __version__,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "engines": [
            "monte-carlo-fire-200p",
            "markowitz-efficient-frontier-40pt",
            "zero-sum-auto-rebalancer",
            "fx-hedge-and-tax-loss-harvesting",
            "generational-estate-trust-simulator",
        ],
    }


@app.post(
    "/api/v1/wealth/monte-carlo",
    response_model=MonteCarloResponse,
    tags=["Quantitative Wealth"],
)
def monte_carlo_endpoint(payload: MonteCarloRequest) -> MonteCarloResponse:
    """Runs deterministic inflation-adjusted GBM Monte Carlo FIRE simulation."""
    return run_monte_carlo(payload)


@app.post(
    "/api/v1/wealth/efficient-frontier",
    response_model=EfficientFrontierResponse,
    tags=["Quantitative Wealth"],
)
def efficient_frontier_endpoint(payload: EfficientFrontierRequest) -> EfficientFrontierResponse:
    """Computes Markowitz Efficient Frontier, Min-Variance, and Max-Sharpe Tangency portfolio."""
    return compute_efficient_frontier(payload)


@app.post(
    "/api/v1/wealth/rebalance",
    response_model=RebalanceResponse,
    tags=["Quantitative Wealth"],
)
def rebalance_endpoint(payload: RebalanceRequest) -> RebalanceResponse:
    """Generates exact cash-neutral BUY/SELL/HOLD trade tickets with sum(delta_vnd) == 0."""
    return compute_rebalance(payload)


@app.post(
    "/api/v1/wealth/fx-tax-hedge",
    response_model=FxTaxHedgeResponse,
    tags=["Quantitative Wealth"],
)
def fx_tax_hedge_endpoint(payload: FxTaxHedgeRequest) -> FxTaxHedgeResponse:
    """Evaluates multi-currency FX hedging (VND/USD/EUR/SJC Gold) & wash-sale-safe tax-loss harvesting."""
    return compute_fx_tax_hedge(payload)


@app.post(
    "/api/v1/wealth/estate-transfer",
    response_model=EstateTransferResponse,
    tags=["Quantitative Wealth"],
)
def estate_transfer_endpoint(payload: EstateTransferRequest) -> EstateTransferResponse:
    """Models multi-generational estate transfer, family holding/trust fee savings, real purchasing power & liquidity coverage."""
    return compute_estate_transfer(payload)
