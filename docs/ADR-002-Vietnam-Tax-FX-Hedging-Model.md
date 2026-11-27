# ADR-002: Vietnam Statutory Tax Drag, Multi-Currency FX Hedging & 30-Year Glidepath Drawdown Model

- **Status:** Accepted (Implemented in Zenith Wealth v3.0)
- **Date:** 2026-11-28
- **Author:** Truong Van Tinh (Principal Solution Architect)
- **Applies To:** `src/engines/{taxGoalsEngine,taxFxEngine}.ts`, `src/components/TaxFxHedgingPanel.tsx`, `backend/zenith_api/quant_wealth.py`

---

## 1. Context & Problem Statement

Vietnamese High-Net-Worth (HNW) and Ultra-High-Net-Worth (UHNW) families face a structurally distinct wealth preservation problem compared to single-currency US retail investors:

1. **Domestic Statutory Tax Friction:** Under **Circular 111/2013/TT-BTC**, Vietnam applies a **0.1% securities transfer tax on gross sale proceeds** (even when selling at a loss) and a **5.0% personal income tax (PIT) withholding on cash dividends and corporate coupons**. Combined with active domestic mutual fund expense ratios (1.5%–2.0% TER), compounding leakage over 20–30 years can destroy 20%–35% of terminal wealth.
2. **Multi-Currency Exposure & Gold Store-of-Value:** HNW Vietnamese portfolios typically span four currency sleeves: domestic **VND**, offshore/US **USD** equity & Treasury sleeves, European UCITS **EUR** sleeves, and **SJC / XAU Gold**. Clients need to quantify FX shock sensitivity (`-15%` to `+20%`), forward currency hedging carry costs, and FX Value-at-Risk (VaR 95%) compression.
3. **Cross-Border Tax-Loss Harvesting Compliance:** Clients holding US/UCITS ETFs benefit from harvesting temporary unrealized losses into high-correlation proxy ETFs, provided **30-day wash-sale locks** and **0.18% swap execution friction** are rigorously enforced.
4. **Post-FIRE Sequence-of-Returns Risk:** Reaching a FIRE corpus is only half the mandate; sustaining 30 years of inflation-adjusted withdrawals (`3.0%–5.5%` SWR) requires testing dynamic equity-to-bond glidepaths against early-retirement bear markets.

---

## 2. Architecture Decisions

### Decision 1: Covariance-Weighted Forward FX Hedging with Carry Cost Model

We partition HNW multi-currency AUM across four canonical sleeves `['VND', 'USD', 'EUR', 'XAU_SJC']` normalized to $\sum w_s = 1$:

- **Hedgeable FX Sleeves (`USD`, `EUR`):** Forward currency contracts hedge fraction $h \in [0, 1]$ of currency exposure at an explicit annualized interest-rate differential carry cost (`annualCarryCostBps`, default `135 bps`).
  - Residual currency shock P&L: $\text{P\&L}_s(h) = V_s \cdot \text{shock}_s \cdot (1 - h)$
  - Carry cost: $\text{Carry}_s(h) = V_s \cdot h \cdot \frac{\text{bps}}{10{,}000}$
- **Base & Natural Store-of-Value Sleeves (`VND`, `XAU_SJC`):** `VND` carries zero FX shock relative to base reporting currency; `SJC/XAU Gold` remains intentionally unhedged via FX forwards to retain crisis convexity and inflation-protection properties.
- **Strict Volatility Compression Invariant:** Effective FX weights scale hedgeable sleeves by $(1 - h)$ inside the $4 \times 4$ annualized FX covariance matrix $\Sigma_{\text{FX}}$ ($\sigma_{\text{USD/VND}}=5.4\%$, $\sigma_{\text{EUR/VND}}=9.2\%$, $\sigma_{\text{XAU}}=13.8\%$, positive cross-correlations $\rho \in [0.25, 0.42]$). Consequently:

$$\frac{\partial \sigma_{\text{FX}}(h)}{\partial h} < 0 \quad \forall h \in [0, 1)$$

This guarantees monotonic reduction of both portfolio FX volatility and 1-year 95% parametric FX VaR ($1.64485 \cdot \text{AUM} \cdot \sigma_{\text{FX}}(h)$).

### Decision 2: Wash-Sale-Safe Automated Tax-Loss Harvesting Ruleset

Every tax lot in the ledger passes through a strict four-stage compliance filter before generating a proxy swap ticket:

1. **Gain Guard (`UNREALIZED_GAIN`):** Lots with $\text{MarketValue} \ge \text{CostBasis}$ are never harvested.
2. **De Minimis Guard (`DE_MINIMIS`):** Unrealized losses smaller than `5,000,000 VND` are skipped to prevent administrative clutter.
3. **30-Day Wash-Sale Guard (`WASH_SALE_LOCK`):** Any lot with `recentPurchaseWithin30d === true` (e.g., recently accumulated ETF tranches within the 30-day lookback window) is strictly blocked from harvesting.
4. **Net-Positive Alpha & Proxy Correlation Guard (`HARVEST_READY`):** Replacement ETFs must carry distinct issuers/indices with historical correlation $r \ge 0.95$ (e.g., `VOO -> IVV`, `QQQ -> QQQM`, `VGK -> IEUR`) and satisfy:

$$\text{NetTaxSavings} = |\text{UnrealizedLoss}| \cdot \tau_{\text{tax}} - \text{MarketValue} \cdot 0.0018 > 0$$

where `0.0018` (18 bps) accounts for Vietnam `0.10%` transfer tax plus `0.08%` institutional bid-ask swap spread.

### Decision 3: 30-Year Dynamic Glidepath Retirement Drawdown & Sequence-of-Returns Gauge

We evaluate post-FIRE sustainability over 30 retirement years across 200 seeded real-return Monte Carlo drawdown paths supporting three institutional glidepath regimes:

- **Rising Equity Tent (`rising-tent`, 40% → 70%):** Based on Kitces & Pfau research — enters retirement conservatively to buffer early 5-year Sequence-of-Returns bear shocks, then ramps equity exposure over the first 60% of retirement to outpace longevity risk.
- **Traditional Descending Glidepath (`descending`, 65% → 30%):** Linearly de-risks equities into sovereign/corporate bonds over 30 years.
- **Static Balanced Benchmark (`static-60-40`):** Constant equity/bond weight baseline.

Alongside overall 30-year survival probability, the engine explicitly isolates the **worst quartile (bottom 25%) of first-5-year market return sequences** to report `sequenceShockSurvivalPct`, giving private clients transparent visibility into early-retirement crash vulnerability.

---

## 3. Code-Splitting & Security Architecture

To keep the interactive terminal fast on mobile & global edge networks while shipping institutional analytics:
- `TaxFxHedgingPanel`, `CrisisReplayPanel`, `BlueprintPrintModal`, and `VietQrCheckoutModal` (isolating the `qrcode` library) are split via **`React.lazy` + `Suspense`**.
- `vite.config.ts` separates `react` and `engines` via deterministic `manualChunks`, keeping the initial entry bundle lean (`~30 kB` gzipped).
- Strict CSP (`default-src 'self'; script-src 'self'; object-src 'none'`), `Referrer-Policy: strict-origin-when-cross-origin`, and zero `dangerouslySetInnerHTML`/`innerHTML`/`eval` are enforced across both Vite HTML headers and production `nginx.conf`.
