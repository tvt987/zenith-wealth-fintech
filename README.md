# Zenith Wealth v4.0 — Swiss Private Banking Editorial & Full-Stack Quantitative Estate Monorepo

Flagship **Swiss Private Banking Editorial & Full-Stack Quantitative Wealth Monorepo** uniting a luminous **Swiss Alabaster Daylight** (`#F7F5F0` / `#0B3D2E` Forest Emerald / `#A67C2E` Burnished Gold) + optional **Dark Sovereign Vault** React 19 + TypeScript + Tailwind CSS v4 client portal with a production **Python 3.12 FastAPI + NumPy** quantitative engine, multi-stage **Docker Compose** stack, **OpenAPI 3.1** specification, and **Architecture Decision Records (ADRs)**.

- **Live Web Portal:** https://tvt987.github.io/zenith-wealth-fintech/
- **Repository:** https://github.com/tvt987/zenith-wealth-fintech
- **Architect:** Truong Van Tinh (`tinhkun102@gmail.com`)

---

## System Architecture

```mermaid
flowchart LR
    Client["Private Client Browser<br/>(Swiss Alabaster Daylight / Dark Vault · 1440px & 390px)"]
    Nginx["Nginx 1.27 Edge Gateway<br/>(Strict CSP · Gzip · Immutable Assets · /api Proxy)"]
    Web["React 19 + TypeScript Editorial Portal<br/>(Vite Code-Split Chunks + Deterministic Quant Engines)"]
    API["Python 3.12 FastAPI + NumPy<br/>(/api/v1/wealth/* 5-Engine Quantitative Service)"]
    PG["PostgreSQL 16<br/>(Client Mandates & Audit Ledger)"]
    Redis["Redis 7<br/>(Frontier & Estate Simulation Cache)"]

    Client --> Nginx
    Nginx --> Web
    Nginx -->|/api/v1/wealth/*| API
    API --> PG
    API --> Redis
```

### Dual-Parity Quantitative Engines (TypeScript Edge + Python 3.12 FastAPI Server)

1. **Swiss Private Banking Editorial Daylight Design System (`v4.0`)** (`src/index.css` · `Header.tsx` · `FireSimulatorSection.tsx`)
   - Default **Swiss Alabaster Paper** (`#F7F5F0`) with crisp `#FFFFFF` architectural cards, `#E5E0D5` hairline borders, Deep Private-Bank Forest Emerald (`#0B3D2E`) primary sovereign accent, Burnished Champagne Gold (`#A67C2E`) highlights, `Cormorant Garamond` editorial serif headlines, `Plus Jakarta Sans` UI, and `JetBrains Mono` tabular figures — paired with an instant **Dark Sovereign Vault** (`#080C0B`) navbar toggle.
2. **Generational Wealth Transfer, Family Trust & Estate Liquidity Studio (`v4.0`)** (`src/engines/estateTransferEngine.ts` · lazy `EstateTransferStudio.tsx` · `POST /api/v1/wealth/estate-transfer`)
   - Models multi-generational family wealth distribution across **2–4 heirs + 0–20% Philanthropic Endowment** (strict 100% integer normalization & wealth conservation), contrasting **Direct Liquidation** (transfer fees + illiquid forced-sale market impact) against a **Structured Family Holding / Trust Vehicle** over **10–30 years** with real inflation erosion, tax-deferred dividend reinvestment, and **Estate Liquidity Coverage Ratio (`SOVEREIGN` / `ADEQUATE` / `TIGHT` / `ILLIQUID_RISK`)**.
   - Includes an interactive **SVG Multi-Heir Allocation Ring + 25-Year Real Purchasing Power Waterfall** and **1-Click Private Mandate Summary (`.md` UTF-8 BOM + A4 Print Dossier)**.
3. **Deterministic 200-Path Monte Carlo FIRE Simulator** (`src/engines/wealthEngine.ts` · `POST /api/v1/wealth/monte-carlo`)
   - Seeded Geometric Brownian Motion (`Mulberry32` client / `PCG64` server) with monthly DCA compounding, real/nominal inflation discounting, strict `P10 <= P50 <= P90` monotonicity, FIRE probability, and fractional FIRE crossing year.
4. **40-Portfolio Markowitz Efficient Frontier & Max-Sharpe Studio** (`src/engines/frontierEngine.ts` · `POST /api/v1/wealth/efficient-frontier`)
   - Exact Euclidean probability simplex projection (Duchi et al., 2008) + FISTA projected gradient descent across 5 asset classes (`VN30/VOO`, `QQQ/FPT`, `VGB/TCBF`, `SJC/XAU`, `MMF/TCB`), 1-click **Max Sharpe Tangency** (`0.78`) and **Global Min Variance** adoption.
5. **Zero-Sum Auto-Rebalancer** (`src/engines/portfolio.ts` · `POST /api/v1/wealth/rebalance`)
   - Cash-neutral `BUY / SELL / HOLD` execution tickets strictly guaranteeing `sum(delta_vnd) === 0` and `totalBuy === totalSell`.
6. **4-Regime Historical Crisis Stress-Test Replay** (`src/engines/stressTestEngine.ts` · lazy `CrisisReplayPanel.tsx`)
   - 36-month drawdown & recovery replay across **2008 GFC**, **2020 COVID Shock**, **2022 VN-Index Bear (-33%)**, and **+400bps Rate Spike** with Cash Buffer Resilience scoring (`0–100`).
7. **Multi-Currency FX Hedging, Automated Tax-Loss Harvesting & 30-Year Glidepath Lab** (`src/engines/taxFxEngine.ts` · lazy `TaxFxHedgingPanel.tsx` · `POST /api/v1/wealth/fx-tax-hedge`)
   - `VND / USD / EUR / SJC Gold` FX shock & forward hedge simulation, 30-day wash-sale-safe TLH swap engine, and 30-year Rising Tent / Descending / 60-40 retirement drawdown survival gauge.
8. **Vietnam Statutory Tax Drag Optimizer, Multi-Goal Waterfall & MBBank VietQR**
   - Circular `111/2013/TT-BTC` (`0.1%` transfer tax + `5.0%` dividend PIT + TER drag), chronological life-goal waterfall, lazy **A4 Private Mandate (`BlueprintPrintModal`)**, and lazy **EMVCo NAPAS 247 MBBank VietQR Checkout (`VietQrCheckoutModal`)**.

---

## Project Layout

```text
zenith-wealth-fintech/
├── src/
│   ├── components/
│   │   ├── Header.tsx                    # Swiss Private Bank Dual-Tier Masthead & Dark Vault Toggle
│   │   ├── FireSimulatorSection.tsx      # Editorial Hero + Consolidated AUM + Monte Carlo Fan-Chart
│   │   ├── PortfolioOptimizerSection.tsx # 40-pt Markowitz Frontier + Zero-Sum Auto-Rebalancer
│   │   ├── TaxAndGoalsSection.tsx        # Vietnam Statutory Tax Drag + Multi-Goal Waterfall
│   │   ├── EstateTransferStudio.tsx      # [Lazy] Generational Estate, Family Trust & Liquidity Studio
│   │   ├── TaxFxHedgingPanel.tsx         # [Lazy] Multi-Currency FX, TLH & 30Y Glidepath
│   │   ├── CrisisReplayPanel.tsx         # [Lazy] 4-Regime Historical Crisis Replay
│   │   ├── BlueprintPrintModal.tsx       # [Lazy] A4 Private Wealth & Family Estate Mandate Preview
│   │   └── VietQrCheckoutModal.tsx       # [Lazy] EMVCo MBBank VietQR Onboarding (isolates qrcode)
│   └── engines/
│       ├── wealthEngine.ts               # Deterministic Mulberry32 GBM Monte Carlo
│       ├── frontierEngine.ts             # FISTA Markowitz Efficient Frontier Solver
│       ├── portfolio.ts                  # MPT Analytics & Zero-Sum Auto-Rebalancer
│       ├── stressTestEngine.ts           # 4-Regime Crisis Drawdown & Liquidity Runway
│       ├── taxGoalsEngine.ts             # Vietnam Statutory Tax Drag & Life Goals
│       ├── taxFxEngine.ts                # Multi-Currency FX Hedge, TLH & 30Y Glidepath
│       ├── estateTransferEngine.ts       # Generational Estate Transfer, Family Trust & Mandate Export
│       ├── wealth.test.ts                # 45 core quantitative Vitest tests
│       ├── taxFxEngine.test.ts           # 20 FX, TLH & Glidepath Vitest tests
│       └── estateTransferEngine.test.ts  # 24 Estate Transfer & Trust Vitest tests
├── backend/
│   ├── zenith_api/
│   │   ├── main.py                       # FastAPI v4.0 app + security headers + CORS
│   │   └── quant_wealth.py               # 5 Quantitative Engines (Monte Carlo, MPT, Rebalance, FX/TLH, Estate Trust)
│   ├── tests/test_wealth_api.py          # 33 Pytest + FastAPI TestClient invariant tests
│   ├── Dockerfile                        # Hardened Python 3.12 non-root runtime
│   └── requirements.txt
├── docs/
│   ├── openapi.yaml                      # OpenAPI 3.1.0 Contract matching all 6 FastAPI endpoints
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
# Web Portal + Reverse Proxy: http://localhost:8080
# FastAPI Swagger UI:         http://localhost:8000/docs
# FastAPI Health Check:       http://localhost:8000/health
```

### 2. Local Development (Frontend + Python FastAPI Backend)

```bash
# Frontend (Node 22+)
npm ci
npm test                 # 89 Vitest unit tests
npm run dev              # http://localhost:5173
npm run build            # Type-check & code-split Vite production bundle

# Backend (Python 3.12+)
pip install -r backend/requirements.txt
python -m pytest backend/tests   # 33 Pytest + FastAPI TestClient tests
uvicorn zenith_api.main:app --app-dir backend --reload --port 8000
```

### 3. Sample API Calls

```bash
curl -s http://localhost:8000/health

curl -s -X POST http://localhost:8000/api/v1/wealth/estate-transfer \
  -H "Content-Type: application/json" \
  -d '{"estate_aum_vnd":21400000000,"heirs_count":3,"philanthropy_pct":10,"horizon_years":25,"liquidity_reserve_pct":15}'

curl -s -X POST http://localhost:8000/api/v1/wealth/monte-carlo \
  -H "Content-Type: application/json" \
  -d '{"initial_capital_vnd":1500000000,"monthly_contribution_vnd":50000000,"horizon_years":20,"seed":20261127}'

curl -s -X POST http://localhost:8000/api/v1/wealth/fx-tax-hedge \
  -H "Content-Type: application/json" \
  -d '{"portfolio_aum_vnd":12000000000,"usd_vnd_shock_pct":-10,"gold_shock_pct":15,"forward_hedge_ratio":1.0}'
```

---

## Verification & Bundle Split Benchmarks (v4.0)

| Quality Gate | Metric / Result | Status |
| :--- | :--- | :---: |
| **Frontend Unit Tests (Vitest)** | **89 / 89 passed** (`wealth.test.ts`: 45 + `taxFxEngine.test.ts`: 20 + `estateTransferEngine.test.ts`: 24) | PASS |
| **Backend Integration Tests (Pytest)** | **33 / 33 passed** (`FastAPI TestClient` across all 6 endpoints + mathematical invariants) | PASS |
| **TypeScript + Vite Production Build** | `0` errors · `index` entry `110.52 kB` (`24.42 kB` gzip, `< 125 kB`) · `react` `223.16 kB` · `engines` `55.29 kB` · `i18n` `18.98 kB` | PASS |
| **Lazy Code-Split Chunks** | `BlueprintPrintModal` `13.96 kB` · `CrisisReplayPanel` `18.57 kB` · `TaxFxHedgingPanel` `33.41 kB` · `VietQrCheckoutModal` `35.11 kB` · `EstateTransferStudio` `35.45 kB` | PASS |
| **Playwright E2E (`1440x900`)** | `0` console errors · `0` page errors · `0` failed requests · `0px` overflow · `#F7F5F0` Swiss Alabaster default & Dark Vault roundtrip verified | PASS |
| **Playwright E2E (`390x844`)** | `0` console errors · `0` page errors · `0` failed requests · `0px` horizontal overflow | PASS |
| **Security & Hygiene Audit** | Strict CSP + `Referrer-Policy` intact · `0` `dangerouslySetInnerHTML`/`innerHTML`/`eval` · `0` UI emojis · `0` custom cursors | PASS |

---

## Architecture Decision Records & API Spec

- [OpenAPI 3.1 Specification](docs/openapi.yaml)
- [ADR-001: Deterministic Seeded Monte Carlo, Markowitz FISTA Simplex Solver & Zero-Sum Rebalancing](docs/ADR-001-Deterministic-MonteCarlo-MPT-Engine.md)
- [ADR-002: Vietnam Statutory Tax Drag, Multi-Currency FX Hedging & 30-Year Glidepath Drawdown Model](docs/ADR-002-Vietnam-Tax-FX-Hedging-Model.md)
