# ADR-001: Deterministic Seeded Monte Carlo, Markowitz FISTA Simplex Solver & Zero-Sum Rebalancing

- **Status:** Accepted (Implemented in Zenith Wealth v3.0)
- **Date:** 2026-11-28
- **Author:** Truong Van Tinh (Principal Solution Architect)
- **Applies To:** `src/engines/{wealthEngine,frontierEngine,portfolio}.ts` & `backend/zenith_api/quant_wealth.py`

---

## 1. Context & Problem Statement

High-net-worth private banking clients and wealth committees require three non-negotiable guarantees when reviewing quantitative wealth plans:

1. **Reproducibility & Auditability:** Re-opening a saved Private Wealth Mandate or printing an A4 Investment Policy Statement (IPS) must reproduce the exact P10/P50/P90 trajectories, FIRE crossing year, and Sharpe metrics rather than drifting randomly on every render.
2. **Mathematical Validity on the Probability Simplex:** Markowitz portfolio allocations must strictly satisfy $w_i \ge 0$ and $\sum_{i=1}^{N} w_i = 1.0$, never produce negative short weights or floating-point rounding leakage, and align precisely with interactive UI allocation sliders.
3. **Accounting Integrity on Trade Tickets:** Auto-rebalance execution orders must be strictly cash-neutral ($\sum \Delta_i = 0$, $\text{Total Buy} = \text{Total Sell}$) down to the exact single Vietnamese Dong (`1 VND`), even when portfolio AUM is an arbitrary prime integer.

Additionally, Zenith Wealth v3.0 operates in a **Dual-Parity Full-Stack Topology**:
- **Browser Edge (TypeScript):** Zero-latency (<5 ms) interactive scrubbing on GitHub Pages & Nginx static edge without requiring backend round-trips per slider tick.
- **Authoritative Server (Python 3.12 FastAPI + NumPy):** RESTful quantitative engine behind `/api/v1/wealth/*` suitable for enterprise multi-tenant persistence, batch mandate reporting, and external core-banking integration.

---

## 2. Architecture Decisions

### Decision 1: Seeded Geometric Brownian Motion (GBM) Monte Carlo with Exact Inflation Discounting

We simulate $P = 200$ monthly compounding paths over horizon $T \in [1, 45]$ years using log-normal GBM step updates:

$$W_{t+\Delta t} = \max\left(0,\; W_t \cdot \exp\left(\left(\mu - \tfrac{1}{2}\sigma^2\right)\Delta t + \sigma\sqrt{\Delta t}\,Z_t\right) + C_{\text{monthly}}\right), \quad \Delta t = \frac{1}{12}$$

- **Frontend Engine (`wealthEngine.ts`):** Uses a pure 32-bit **Mulberry32** seeded PRNG paired with **Box-Muller** Gaussian transform (caching the spare normal variate). Runs 200 paths × 240 months in `< 4 ms` inside standard JS engines.
- **Backend Engine (`quant_wealth.py`):** Uses NumPy's seeded **`PCG64` (`np.random.default_rng(seed)`)** with vectorized `(paths, months)` matrix sampling, executing 200 paths in `< 1.5 ms`.
- **Inflation Discounting:** Nominal terminal and intermediate trajectories are discounted continuously by $(1 + \pi)^y$ to report real purchasing power alongside the invariant FIRE threshold $\text{FIRE}_{\text{real}} = \frac{12 \cdot E_{\text{monthly}}}{\text{SWR}}$.
- **Strict Invariant:** At every year $y \in [0, T]$, sorted quantile interpolation guarantees $0 \le P_{10}(y) \le P_{50}(y) \le P_{90}(y)$ in both nominal and real terms.

### Decision 2: FISTA Accelerated Projected Gradient Descent onto the Probability Simplex

Rather than approximating the Markowitz Efficient Frontier via random Dirichlet sampling alone (which visibly underestimates the concave Pareto envelope at extreme return targets), both TypeScript and Python engines solve the constrained quadratic program directly across 40 evenly-spaced return targets $\mu_k \in [\mu_{\text{GMV}}, \mu_{\max}]$:

$$\min_{w \in \Delta^N} \; \frac{1}{2} w^\top \Sigma w + \frac{\lambda}{2}\left(w^\top \mu - \mu_k\right)^2, \quad \Delta^N = \{w \in \mathbb{R}^N : w_i \ge 0,\; \mathbf{1}^\top w = 1\}$$

- **Simplex Projection:** Exact $O(N \log N)$ Euclidean projection onto $\Delta^N$ per Duchi et al. (2008).
- **Continuation Schedule:** Warm-started 3-stage penalty continuation ($\lambda \in \{40, 400, 2800\}$) with Nesterov FISTA momentum guarantees rapid, deterministic convergence to the smooth efficient envelope.
- **IPS Tangency Cash Cap (`max_cash_weight = 0.15`):** Because ultra-low-volatility VND money-market funds (5.1% return, 1.1% vol vs 4.5% risk-free rate) can mathematically distort unconstrained tangency weights toward excess cash, we enforce an institutional Private Banking IPS cap of $\le 15\%$ cash inside the Max-Sharpe Tangency portfolio, ensuring genuine diversified risk-adjusted alpha.
- **Canonical Weight Reconciliation:** Decimal weights (backend) and integer percent weights (frontend) reconcile any floating-point or rounding residual onto the largest active asset weight so $\sum w_i = 1.000000$ (backend) and $\sum w_i = 100\%$ (frontend) without exception.

### Decision 3: Zero-Sum Auto-Rebalance Rounding Reconciliation

For arbitrary integer VND holdings $H_i$ summing to $V = \sum H_i$:
1. Compute exact rounded target amounts $\hat{T}_i = \text{round}(V \cdot w_i)$.
2. Compute rounding residual $r = V - \sum \hat{T}_i$ (typically $\in [-2, +2]$ VND).
3. Apply $r$ to the highest-target-weight asset anchor index $i^*$.
4. Compute ticket deltas $\Delta_i = T_i - H_i$.

This algebraically guarantees:

$$\sum_{i=1}^5 \Delta_i = \sum_{i=1}^5 T_i - \sum_{i=1}^5 H_i = V - V = 0 \implies \text{TotalBuyVnd} \equiv \text{TotalSellVnd}$$

---

## 3. Consequences & Trade-Offs

- **Positive:**
  - Instant (<5 ms) slider feedback in the browser AND institutional FastAPI REST endpoints for server-side auditing, batch reporting, and multi-system orchestration.
  - Zero-drift unit testability across 65 Vitest tests (frontend) and 21 Pytest tests (backend).
  - Eliminates non-deterministic UI flicker during live client presentations and A4 PDF printing.
- **Trade-Offs / Known Limitations:**
  - Constant covariance matrix $\Sigma$ assumes stationary correlations in baseline MPT; tail-correlation breakdown during market crashes is explicitly addressed via our separate 4-regime Historical Crisis Stress-Test Engine (`stressTestEngine.ts`).
  - Frontend Mulberry32 and Backend PCG64 produce identical statistical distributions and identical mathematical invariants, though individual sample draws differ by PRNG algorithm; future v4.0 may expose an optional WASM-compiled shared core if bit-identical cross-runtime draw replay is required.
