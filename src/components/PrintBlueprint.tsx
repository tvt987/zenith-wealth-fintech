import type {
  Currency,
  EfficientFrontierData,
  Locale,
  MultiGoalPlanResult,
  PortfolioMetrics,
  RebalanceSummary,
  StressTestSuiteResult,
  VietnamTaxDragResult,
  WealthSimulationResult,
  WeightMap,
} from '../types/wealth';
import { ASSET_CLASSES } from '../engines/portfolio';
import { MBBANK_CONFIG } from '../engines/vietqr';
import { formatCompactCurrency, formatCurrency, formatPercent, formatRatio } from '../engines/format';

interface PrintBlueprintProps {
  previewMode?: boolean;
  locale: Locale;
  currency: Currency;
  simulation: WealthSimulationResult;
  portfolioMetrics: PortfolioMetrics;
  frontier: EfficientFrontierData;
  targetWeights: WeightMap;
  rebalanceSummary: RebalanceSummary;
  stressSuite: StressTestSuiteResult;
  taxResult: VietnamTaxDragResult;
  goalsResult: MultiGoalPlanResult;
}

export function PrintBlueprint({
  previewMode = false,
  locale,
  currency,
  simulation,
  portfolioMetrics,
  frontier,
  targetWeights,
  rebalanceSummary,
  stressSuite,
  taxResult,
  goalsResult,
}: PrintBlueprintProps) {
  const step = Math.max(1, Math.ceil(simulation.series.length / 7));
  const milestoneRows = simulation.series.filter(
    (_, idx) => idx === 0 || idx === simulation.series.length - 1 || idx % step === 0,
  );

  return (
    <div
      className={`${previewMode ? 'block rounded-xl p-6' : 'print-only p-4'} mx-auto max-w-4xl bg-white text-[#0b1220]`}
    >
      {/* Institutional Private Wealth Mandate Header */}
      <div className="flex items-end justify-between border-b-2 border-[#0b1220] pb-3">
        <div>
          <div className="font-mono-tabular text-[10px] font-bold tracking-[0.2em] text-[#8c6419]">
            ZENITH WEALTH v3.0 PRO · PRIVATE BANKING &amp; QUANTITATIVE MANDATE
          </div>
          <h1 className="mt-1 text-xl font-bold tracking-tight">
            {locale === 'vi'
              ? 'Ủy Thác Hoạch Định Gia Sản & Chính Sách Đầu Tư (Private Wealth Mandate A4)'
              : 'Private Wealth Mandate & Quantitative Investment Policy Statement (A4)'}
          </h1>
        </div>
        <div className="text-right font-mono-tabular text-[10px] text-slate-600">
          <div>{`SEED #${simulation.seed} · ${simulation.pathsCount} PATHS · 40 FRONTIER PTS`}</div>
          <div>{`CURRENCY: ${currency} · ISSUED: ${new Date().toISOString().slice(0, 10)}`}</div>
        </div>
      </div>

      {/* Executive Summary Metrics */}
      <div className="mt-3 grid grid-cols-4 gap-2.5">
        <div className="rounded border border-slate-300 p-2">
          <div className="text-[9px] uppercase text-slate-500">P50 Real Final</div>
          <div className="mt-0.5 font-mono-tabular text-sm font-bold">
            {formatCompactCurrency(simulation.finalPoint.p50Real, currency, locale)}
          </div>
        </div>
        <div className="rounded border border-slate-300 p-2">
          <div className="text-[9px] uppercase text-slate-500">FIRE Target / Success</div>
          <div className="mt-0.5 font-mono-tabular text-sm font-bold">
            {`${formatCompactCurrency(simulation.fireTargetRealVnd, currency, locale)} · ${formatPercent(simulation.successProbabilityPct, 0)}`}
          </div>
        </div>
        <div className="rounded border border-slate-300 p-2">
          <div className="text-[9px] uppercase text-slate-500">Sharpe / Max Sharpe</div>
          <div className="mt-0.5 font-mono-tabular text-sm font-bold">
            {`${formatRatio(portfolioMetrics.sharpeRatio, 2)} / ${formatRatio(frontier.maxSharpe.sharpeRatio, 2)}`}
          </div>
        </div>
        <div className="rounded border border-slate-300 p-2">
          <div className="text-[9px] uppercase text-slate-500">Crisis Resilience</div>
          <div className="mt-0.5 font-mono-tabular text-sm font-bold">
            {`${stressSuite.averageResilienceScore}/100 (${stressSuite.overallGrade})`}
          </div>
        </div>
      </div>

      {/* Section 1: Monte Carlo Trajectory Table */}
      <h2 className="mt-4 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider">
        {locale === 'vi'
          ? '1. Lộ Trình Monte Carlo (P10 / P50 / P90 — Giá Trị Thực)'
          : '1. Monte Carlo Trajectory Schedule (P10 / P50 / P90 — Real Purchasing Power)'}
      </h2>
      <table className="mt-1.5 w-full border-collapse text-left font-mono-tabular text-[10px]">
        <thead>
          <tr className="border-b border-slate-400 bg-slate-100">
            <th className="p-1">Year</th>
            <th className="p-1">Principal</th>
            <th className="p-1">P10 Bear</th>
            <th className="p-1">P50 Median</th>
            <th className="p-1">P90 Bull</th>
            <th className="p-1 text-right">FIRE Target</th>
          </tr>
        </thead>
        <tbody>
          {milestoneRows.map((pt) => (
            <tr key={pt.year} className="border-b border-slate-200">
              <td className="p-1 font-semibold">{`Y${pt.year} (${pt.calendarYear})`}</td>
              <td className="p-1">{formatCompactCurrency(pt.totalContributedVnd, currency, locale)}</td>
              <td className="p-1">{formatCompactCurrency(pt.p10Real, currency, locale)}</td>
              <td className="p-1 font-bold">{formatCompactCurrency(pt.p50Real, currency, locale)}</td>
              <td className="p-1">{formatCompactCurrency(pt.p90Real, currency, locale)}</td>
              <td className="p-1 text-right">
                {formatCompactCurrency(pt.fireTargetReal, currency, locale)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Section 2: Target Allocation & Auto-Rebalance Order Sheet */}
      <h2 className="mt-4 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider">
        {locale === 'vi'
          ? '2. Phân Bổ Mục Tiêu Markowitz & Phiếu Lệnh Tái Cân Bằng (ΣΔ = 0)'
          : '2. Markowitz Target Allocation & Auto-Rebalance Order Sheet (ΣΔ = 0)'}
      </h2>
      <table className="mt-1.5 w-full border-collapse text-left font-mono-tabular text-[10px]">
        <thead>
          <tr className="border-b border-slate-400 bg-slate-100">
            <th className="p-1">Asset Class</th>
            <th className="p-1">Target %</th>
            <th className="p-1">Max Sharpe %</th>
            <th className="p-1">Current Holding</th>
            <th className="p-1">Action</th>
            <th className="p-1 text-right">Order Delta</th>
          </tr>
        </thead>
        <tbody>
          {rebalanceSummary.tickets.map((ticket) => {
            const spec = ASSET_CLASSES.find((a) => a.id === ticket.assetId);
            return (
              <tr key={ticket.assetId} className="border-b border-slate-200">
                <td className="p-1 font-sans font-semibold">
                  {`${spec?.name[locale] ?? ticket.ticker} (${ticket.ticker})`}
                </td>
                <td className="p-1">{`${targetWeights[ticket.assetId]}%`}</td>
                <td className="p-1">{`${frontier.maxSharpe.weights[ticket.assetId]}%`}</td>
                <td className="p-1">{formatCurrency(ticket.currentAmountVnd, currency, locale)}</td>
                <td className="p-1 font-bold">{ticket.action}</td>
                <td className="p-1 text-right font-bold">
                  {formatCurrency(ticket.deltaVnd, currency, locale, { signed: true })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Section 3: Historical Crisis Stress-Test 4 Regimes */}
      <h2 className="mt-4 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider">
        {locale === 'vi'
          ? '3. Kiểm Định Khủng Hoảng Lịch Sử (4 Chế Độ Vĩ Mô)'
          : '3. Historical Crisis Stress-Test Matrix (4 Macro Regimes)'}
      </h2>
      <table className="mt-1.5 w-full border-collapse text-left font-mono-tabular text-[10px]">
        <thead>
          <tr className="border-b border-slate-400 bg-slate-100">
            <th className="p-1">Crisis Regime</th>
            <th className="p-1">Max Drawdown</th>
            <th className="p-1">Est. Loss</th>
            <th className="p-1">Recovery</th>
            <th className="p-1 text-right">Resilience Score</th>
          </tr>
        </thead>
        <tbody>
          {stressSuite.regimes.map((item) => (
            <tr key={item.regime.id} className="border-b border-slate-200">
              <td className="p-1 font-sans font-semibold">{item.regime.name[locale]}</td>
              <td className="p-1 font-bold">{formatPercent(item.maxDrawdownPct, 1)}</td>
              <td className="p-1">
                {formatCompactCurrency(item.estimatedLossVnd, currency, locale, { signed: true })}
              </td>
              <td className="p-1">{`${item.recoveryMonths} mos`}</td>
              <td className="p-1 text-right font-bold">
                {`${item.cashBufferResilienceScore}/100 (${item.resilienceGrade})`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Section 4: Vietnam Tax Drag & Multi-Milestone Life Goals */}
      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <h2 className="border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider">
            {locale === 'vi'
              ? `4. Tối Ưu Thuế & Phí VN (${taxResult.config.horizonYears} Năm)`
              : `4. Vietnam Tax & Fee Drag (${taxResult.config.horizonYears}Y)`}
          </h2>
          <div className="mt-1.5 space-y-1 font-mono-tabular text-[10px]">
            <div className="flex justify-between">
              <span>0.1% Securities Transfer Tax:</span>
              <strong>{formatCompactCurrency(taxResult.cumulativeTransferTaxVnd, currency, locale)}</strong>
            </div>
            <div className="flex justify-between">
              <span>5.0% Dividend Withholding PIT:</span>
              <strong>{formatCompactCurrency(taxResult.cumulativeDividendTaxVnd, currency, locale)}</strong>
            </div>
            <div className="flex justify-between">
              <span>Cumulative Fund TER Fees:</span>
              <strong>{formatCompactCurrency(taxResult.cumulativeTerFeeVnd, currency, locale)}</strong>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-1 font-bold">
              <span>Zenith ETF Tax Alpha Saved:</span>
              <span>
                {formatCompactCurrency(taxResult.zenithTaxAlphaSavedVnd, currency, locale, {
                  signed: true,
                })}
              </span>
            </div>
          </div>
        </div>

        <div>
          <h2 className="border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider">
            {locale === 'vi' ? '5. Mục Tiêu Gia Sản Đa Giai Đoạn' : '5. Multi-Milestone Life Goals'}
          </h2>
          <div className="mt-1.5 space-y-1 font-mono-tabular text-[10px]">
            {goalsResult.evaluations.map((ev) => (
              <div key={ev.goal.id} className="flex justify-between gap-2">
                <span className="truncate font-sans font-semibold">
                  {`${ev.goal.title[locale]} (${ev.targetCalendarYear})`}
                </span>
                <span className="shrink-0 font-bold">
                  {`${formatCompactCurrency(ev.goal.targetAmountRealVnd, currency, locale)} · ${ev.status}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Private Mandate Signature & MBBank VietQR Settlement Footer */}
      <div className="mt-5 grid grid-cols-2 gap-8 border-t border-slate-300 pt-3 text-[10px]">
        <div>
          <div className="font-bold uppercase text-slate-700">Client Mandate Approval</div>
          <div className="mt-6 border-b border-slate-400" />
          <div className="mt-1 text-slate-500">Signature &amp; Date</div>
        </div>
        <div>
          <div className="font-bold uppercase text-slate-700">Zenith Quantitative Private Desk</div>
          <div className="mt-6 border-b border-slate-400" />
          <div className="mt-1 text-slate-500">Truong Van Tinh · Managing Quantitative Architect</div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-300 pt-2 text-[9.5px] text-slate-600">
        <div>
          {`Live MBBank VietQR Onboarding: ${MBBANK_CONFIG.bankName} (BIN ${MBBANK_CONFIG.bankBin}) · ${MBBANK_CONFIG.accountNumber} · ${MBBANK_CONFIG.accountName} · VIP PRO Mandate 18,900,000 VND`}
        </div>
        <div className="font-mono-tabular font-bold">ZENITH WEALTH v3.0 PRO</div>
      </div>
    </div>
  );
}
