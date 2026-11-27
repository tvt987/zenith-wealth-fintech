# Zenith Wealth v3.0 PRO — Full-Stack Quantitative Private Banking Platform

Flagship **Full-Stack Quantitative Private Banking & Wealth Management Monorepo** combining a zero-latency **React 19 + TypeScript + Tailwind CSS v4** institutional terminal with a production **Python 3.12 FastAPI + NumPy** quantitative compute engine, multi-stage **Docker Compose** deployment, **OpenAPI 3.1** specification, and **Architecture Decision Records (ADRs)**.

- **Live Web Terminal:** https://tvt987.github.io/zenith-wealth-fintech/
- **Repository:** https://github.com/tvt987/zenith-wealth-fintech
- **Architect:** Truong Van Tinh (`tinhkun102@gmail.com`)

---

## System Architecture

```mermaid
flowchart LR
    Client["Private Client Browser<br/>(Desktop 1440px / Mobile 390px)"]
    Nginx["Nginx 1.27 Edge Gateway<br/>(CSP · Gzip · Immutable Assets · /api Proxy)"]
    Web["React 19 + TypeScript Terminal<br/>(Vite Code-Split Chunks + Deterministic Engines)"]
    API["Python 3.12 FastAPI + NumPy<br/>(/api/v1/wealth/* Quantitative Service)"]
    PG["PostgreSQL 16<br/>(Client Mandates & Audit Ledger)"]
    Redis["Redis 7<br/>(Frontier & Simulation Cache)"]

    Client --> Nginx
    Nginx --> Web
    Nginx -->|/api/v1/wealth/*| API
    API --> PG
    API --> Redis
```

### Dual-Parity Quantitative Engines (TypeScript Edge + Python 3.12 FastAPI Server)

1. **Deterministic 200-Path Monte Carlo FIRE Simulator** (`src/engines/wealthEngine.ts` · `POST /api/v1/wealth/monte-carlo`)
   - Seeded Geometric Brownian Motion (`Mulberry32` client / `PCG64` server) with monthly DCA compounding, inflation discounting (`Real` vs `Nominal`), exact `P10 / P50 / P90` monotonicity, FIRE success probability, and interpolated fractional FIRE crossing year.
2. **40-Portfolio Markowitz Efficient Frontier & Max-Sharpe Studio** (`src/engines/frontierEngine.ts` · `POST /api/v1/wealth/efficient-frontier`)
   - Exact Euclidean probability simplex projection (Duchi et al., 2008) + FISTA accelerated projected gradient descent across 5 institutional asset classes (`VN30/VOO`, `QQQ/FPT`, `VGB/TCBF`, `SJC/XAU`, `MMF/TCB`), 1-click **Max Sharpe Tangency** (`0.78`) and **Global Min Variance** adoption.
3. **Zero-Sum Auto-Rebalancer** (`src/engines/portfolio.ts` · `POST /api/v1/wealth/rebalance`)
   - Cash-neutral `BUY / SELL / HOLD` execution tickets with exact integer VND rounding reconciliation strictly guaranteeing `sum(delta_vnd) === 0` and `totalBuy === totalSell`.
4. **4-Regime Historical Crisis Stress-Test Replay** (`src/engines/stressTestEngine.ts` · lazy `CrisisReplayPanel`)
   - 36-month drawdown & recovery replay across **2008 GFC**, **2020 COVID Shock**, **2022 VN-Index Bear (-33%)**, and **+400bps Inflation/Rate Spike** with Cash Buffer Resilience scoring (`0–100`).
5. **Multi-Currency FX Hedging & Automated Tax-Loss Harvesting Lab (`v3.0`)** (`src/engines/taxFxEngine.ts` · lazy `TaxFxHedgingPanel` · `POST /api/v1/wealth/fx-tax-hedge`)
   - Models Vietnam + Global HNW portfolios across **`VND`**, **`USD`**, **`EUR`**, and **`SJC/XAU Gold`** with interactive `-15%` to `+20%` FX/Gold shock sliders, **Forward Currency Hedge Ratio (`0%–100%`)** with carry cost (`bps`), covariance-based FX volatility & 95% VaR compression, and **Automated Wash-Sale-Safe Tax-Loss Harvesting** (30-day wash-sale lock enforcement, high-correlation ETF proxy swaps, net after-tax alpha in `bps` & `VND/USD`).
6. **30-Year Glidepath Retirement Drawdown Simulator (`v3.0`)** (`src/engines/taxFxEngine.ts` · lazy `TaxFxHedgingPanel`)
   - Models **Safe Withdrawal Rate (`3.0%–5.5%`)** across **Rising Equity Tent (`40% -> 70%`)**, **Descending Glidepath (`65% -> 30%`)**, and **Static 60/40** with a 30-year Sequence-of-Returns survival gauge and dual-layer corpus/glidepath SVG visualization.
7. **Vietnam Statutory Tax/Fee Drag Optimizer, Multi-Goal Waterfall & MBBank VietQR**
   - Circular `111/2013/TT-BTC` (`0.1%` securities transfer tax + `5.0%` dividend withholding PIT + TER compounding drag), chronological life-goal waterfall, lazy-loaded **A4 Private Wealth Mandate Preview (`BlueprintPrintModal`)**, and lazy-loaded **EMVCo NAPAS 247 MBBank VietQR Checkout (`VietQrCheckoutModal`)**.

---

## Project Layout

```text
zenith-wealth-fintech/
├── src/
│   ├── components/
│   │   ├── FireSimulatorSection.tsx      # Hero KPIs + 200-path Monte Carlo Fan-Chart
│   │   ├── PortfolioOptimizerSection.tsx # 40-pt Markowitz Frontier + Auto-Rebalancer
│   │   ├── TaxAndGoalsSection.tsx        # Vietnam Tax/TER Drag + Multi-Goal Waterfall
│   │   ├── TaxFxHedgingPanel.tsx         # [Lazy] Multi-Currency FX, TLH & 30Y Glidepath
│   │   ├── CrisisReplayPanel.tsx         # [Lazy] 4-Regime Historical Crisis Replay
│   │   ├── BlueprintPrintModal.tsx       # [Lazy] A4 Private Wealth Mandate Preview & Print
│   │   └── VietQrCheckoutModal.tsx       # [Lazy] EMVCo MBBank VietQR Onboarding (isolates qrcode)
│   └── engines/
│       ├── wealthEngine.ts               # Deterministic Mulberry32 GBM Monte Carlo
│       ├── frontierEngine.ts             # FISTA Markowitz Efficient Frontier Solver
│       ├── portfolio.ts                  # MPT Analytics & Zero-Sum Auto-Rebalancer
│       ├── stressTestEngine.ts           # 4-Regime Crisis Drawdown & Liquidity Runway
│       ├── taxGoalsEngine.ts             # Vietnam Statutory Tax Drag & Life Goals
│       ├── taxFxEngine.ts                # Multi-Currency FX Hedge, TLH & 30Y Glidepath
│       ├── wealth.test.ts                # 45 core quantitative Vitest tests
│       └── taxFxEngine.test.ts           # 20 FX, TLH & Glidepath Vitest tests
├── backend/
│   ├── zenith_api/
│   │   ├── main.py                       # FastAPI v3.0 app + security headers + CORS
│   │   └── quant_wealth.py               # NumPy Monte Carlo, FISTA MPT, Rebalance & FX/TLH
│   ├── tests/test_wealth_api.py          # 21 Pytest + FastAPI TestClient invariant tests
│   ├── Dockerfile                        # Hardened Python 3.12 non-root runtime
│   └── requirements.txt
├── docs/
│   ├── openapi.yaml                      # OpenAPI 3.1.0 Contract matching FastAPI routes
│   ├── ADR-001-Deterministic-MonteCarlo-MPT-Engine.md
│   └── ADR-002-Vietnam-Tax-FX-Hedging-Model.md
├── Dockerfile                            # Multi-stage Node 22 -> Nginx 1.27 frontend build
├── nginx.conf                            # Strict CSP, Gzip, immutable caching & /api proxy
├── docker-compose.yml                    # Full stack: web + api + postgres:16 + redis:7
└── pyproject.toml                        # Pytest configuration
```

---

## Quick Start

### 1. Run Full Stack with Docker Compose

```bash
docker compose up --build -d
# Web Terminal + Reverse Proxy: http://localhost:8080
# FastAPI Swagger UI:           http://localhost:8000/docs
# FastAPI Health Check:         http://localhost:8000/health
```

### 2. Local Development (Frontend + Python FastAPI Backend)

```bash
# Frontend (Node 22+)
npm ci
npm test                 # 65 Vitest unit tests
npm run dev              # http://localhost:5173
npm run build            # Type-check & code-split Vite production bundle

# Backend (Python 3.12+)
pip install -r backend/requirements.txt
python -m pytest backend/tests   # 21 Pytest + FastAPI TestClient tests
uvicorn zenith_api.main:app --app-dir backend --reload --port 8000
```

### 3. Sample API Calls

```bash
curl -s http://localhost:8000/health

curl -s -X POST http://localhost:8000/api/v1/wealth/monte-carlo \
  -H "Content-Type: application/json" \
  -d '{"initial_capital_vnd":1500000000,"monthly_contribution_vnd":50000000,"horizon_years":20,"seed":20261127}'

curl -s -X POST http://localhost:8000/api/v1/wealth/fx-tax-hedge \
  -H "Content-Type: application/json" \
  -d '{"portfolio_aum_vnd":12000000000,"usd_vnd_shock_pct":-10,"gold_shock_pct":15,"forward_hedge_ratio":1.0}'
```

---

## Verification & Bundle Split Benchmarks

| Quality Gate | Metric / Result | Status |
| :--- | :--- | :---: |
| **Frontend Unit Tests (Vitest)** | **65 / 65 passed** (`wealth.test.ts`: 45 + `taxFxEngine.test.ts`: 20) | PASS |
| **Backend Integration Tests (Pytest)** | **21 / 21 passed** (`FastAPI TestClient` across all 5 endpoints + math invariants) | PASS |
| **TypeScript + Vite Production Build** | `0` errors · `index` entry `123.16 kB` (`30.46 kB` gzip) · `react` `223.16 kB` · `engines` `42.68 kB` | PASS |
| **Lazy Code-Split Chunks** | `BlueprintPrintModal` `12.08 kB` · `CrisisReplayPanel` `18.44 kB` · `TaxFxHedgingPanel` `33.27 kB` · `VietQrCheckoutModal` `35.05 kB` | PASS |
| **Playwright E2E (`1440x900`)** | `0` console errors · `0` page errors · `0` failed requests · `0px` horizontal overflow | PASS |
| **Playwright E2E (`390x844`)** | `0` console errors · `0` page errors · `0` failed requests · `0px` horizontal overflow | PASS |
| **Security & Hygiene Audit** | Strict CSP + `Referrer-Policy` intact · `0` `dangerouslySetInnerHTML`/`innerHTML`/`eval` · `0` UI emojis · `0` custom cursors | PASS |

---

## Architecture Decision Records & API Spec

- [OpenAPI 3.1 Specification](docs/openapi.yaml)
- [ADR-001: Deterministic Seeded Monte Carlo, Markowitz FISTA Simplex Solver & Zero-Sum Rebalancing](docs/ADR-001-Deterministic-MonteCarlo-MPT-Engine.md)
- [ADR-002: Vietnam Statutory Tax Drag, Multi-Currency FX Hedging & 30-Year Glidepath Drawdown Model](docs/ADR-002-Vietnam-Tax-FX-Hedging-Model.md)
