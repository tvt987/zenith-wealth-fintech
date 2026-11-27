import type {
  Currency,
  Locale,
  PortfolioMetrics,
  RebalanceSummary,
  WealthSimulationResult,
  WeightMap,
} from '../types/wealth';
import { ASSET_CLASSES } from '../engines/portfolio';
import { TECHCOMBANK_CONFIG } from '../engines/vietqr';
import { formatCompactCurrency, formatCurrency, formatPercent, formatRatio } from '../engines/format';

interface PrintBlueprintProps {
  locale: Locale;
  currency: Currency;
  simulation: WealthSimulationResult;
  portfolioMetrics: PortfolioMetrics;
  targetWeights: WeightMap;
  rebalanceSummary: RebalanceSummary;
}

export function PrintBlueprint({
  locale,
  currency,
  simulation,
  portfolioMetrics,
  targetWeights,
  rebalanceSummary,
}: PrintBlueprintProps) {
  const step = Math.max(1, Math.ceil(simulation.series.length / 8));
  const milestoneRows = simulation.series.filter(
    (_, idx) => idx === 0 || idx === simulation.series.length - 1 || idx % step === 0,
  );

  return (
    <div className="print-only mx-auto max-w-4xl bg-white p-4 text-[#0b1220]">
      {/* Institutional IPS Header */}
      <div className="flex items-end justify-between border-b-2 border-[#0b1220] pb-3">
        <div>
          <div className="font-mono-tabular text-[10px] font-bold tracking-[0.2em] text-[#8c6419]">
            ZENITH WEALTH · PRIVATE BANKING QUANTITATIVE DESK
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            {locale === 'vi'
              ? 'Bản Hoạch Định Gia Sản & Chính Sách Đầu Tư (IPS Blueprint A4)'
              : 'Private Wealth Blueprint & Investment Policy Statement (A4)'}
          </h1>
        </div>
        <div className="text-right font-mono-tabular text-[11px] text-slate-600">
          <div>{`SEED #${simulation.seed} · ${simulation.pathsCount} PATHS`}</div>
          <div>{`CURRENCY: ${currency} · ${new Date().toISOString().slice(0, 10)}`}</div>
        </div>
      </div>

      {/* Executive Summary Metrics */}
      <div className="mt-4 grid grid-cols-4 gap-3">
        <div className="rounded border border-slate-300 p-2.5">
          <div className="text-[10px] uppercase text-slate-500">P50 Real Final</div>
          <div className="mt-1 font-mono-tabular text-base font-bold">
            {formatCompactCurrency(simulation.finalPoint.p50Real, currency, locale)}
          </div>
        </div>
        <div className="rounded border border-slate-300 p-2.5">
          <div className="text-[10px] uppercase text-slate-500">FIRE Target (Real)</div>
          <div className="mt-1 font-mono-tabular text-base font-bold">
            {formatCompactCurrency(simulation.fireTargetRealVnd, currency, locale)}
          </div>
        </div>
        <div className="rounded border border-slate-300 p-2.5">
          <div className="text-[10px] uppercase text-slate-500">FIRE Success / Year</div>
          <div className="mt-1 font-mono-tabular text-base font-bold">
            {`${formatPercent(simulation.successProbabilityPct, 1)} · ${
              simulation.fireYearP50 !== null ? `Y${simulation.fireYearP50}` : 'N/A'
            }`}
          </div>
        </div>
        <div className="rounded border border-slate-300 p-2.5">
          <div className="text-[10px] uppercase text-slate-500">Portfolio Sharpe / μ / σ</div>
          <div className="mt-1 font-mono-tabular text-base font-bold">
            {`${formatRatio(portfolioMetrics.sharpeRatio, 2)} (${portfolioMetrics.expectedReturnPct}% / ${portfolioMetrics.volatilityPct}%)`}
          </div>
        </div>
      </div>

      {/* Section 1: Monte Carlo Trajectory Table */}
      <h2 className="mt-5 border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider">
        {locale === 'vi'
          ? '1. Lộ Trình Tích Lũy Monte Carlo (P10 / P50 / P90 — Giá Trị Thực)'
          : '1. Monte Carlo Trajectory Schedule (P10 / P50 / P90 — Real Purchasing Power)'}
      </h2>
      <table className="mt-2 w-full border-collapse text-left font-mono-tabular text-[11px]">
        <thead>
          <tr className="border-b border-slate-400 bg-slate-100">
            <th className="p-1.5">Year</th>
            <th className="p-1.5">Principal</th>
            <th className="p-1.5">P10 Bear (Real)</th>
            <th className="p-1.5">P50 Median (Real)</th>
            <th className="p-1.5">P90 Bull (Real)</th>
            <th className="p-1.5 text-right">FIRE Target</th>
          </tr>
        </thead>
        <tbody>
          {milestoneRows.map((pt) => (
            <tr key={pt.year} className="border-b border-slate-200">
              <td className="p-1.5 font-semibold">{`Y${pt.year} (${pt.calendarYear})`}</td>
              <td className="p-1.5">{formatCompactCurrency(pt.totalContributedVnd, currency, locale)}</td>
              <td className="p-1.5">{formatCompactCurrency(pt.p10Real, currency, locale)}</td>
              <td className="p-1.5 font-bold">{formatCompactCurrency(pt.p50Real, currency, locale)}</td>
              <td className="p-1.5">{formatCompactCurrency(pt.p90Real, currency, locale)}</td>
              <td className="p-1.5 text-right">
                {formatCompactCurrency(pt.fireTargetReal, currency, locale)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Section 2: Target Allocation & Auto-Rebalance Order Sheet */}
      <h2 className="mt-5 border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider">
        {locale === 'vi'
          ? '2. Phân Bổ Mục Tiêu & Phiếu Lệnh Tái Cân Bằng (ΣΔ = 0)'
          : '2. Target Asset Allocation & Auto-Rebalance Order Sheet (ΣΔ = 0)'}
      </h2>
      <table className="mt-2 w-full border-collapse text-left font-mono-tabular text-[11px]">
        <thead>
          <tr className="border-b border-slate-400 bg-slate-100">
            <th className="p-1.5">Asset Class</th>
            <th className="p-1.5">Target %</th>
            <th className="p-1.5">Current Holding</th>
            <th className="p-1.5">Action</th>
            <th className="p-1.5 text-right">Order Delta</th>
          </tr>
        </thead>
        <tbody>
          {rebalanceSummary.tickets.map((ticket) => {
            const spec = ASSET_CLASSES.find((a) => a.id === ticket.assetId);
            return (
              <tr key={ticket.assetId} className="border-b border-slate-200">
                <td className="p-1.5 font-sans font-semibold">
                  {`${spec?.name[locale] ?? ticket.ticker} (${ticket.ticker})`}
                </td>
                <td className="p-1.5">{`${targetWeights[ticket.assetId]}%`}</td>
                <td className="p-1.5">{formatCurrency(ticket.currentAmountVnd, currency, locale)}</td>
                <td className="p-1.5 font-bold">{ticket.action}</td>
                <td className="p-1.5 text-right font-bold">
                  {formatCurrency(ticket.deltaVnd, currency, locale, { signed: true })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Print Footer */}
      <div className="mt-6 flex items-center justify-between border-t border-slate-300 pt-2 text-[10px] text-slate-600">
        <div>
          {`Private Desk VietQR Settlement: ${TECHCOMBANK_CONFIG.bankName} (${TECHCOMBANK_CONFIG.bankBin}) · ${TECHCOMBANK_CONFIG.accountNumber} · ${TECHCOMBANK_CONFIG.accountName}`}
        </div>
        <div className="font-mono-tabular">ZENITH WEALTH · TVT STUDIO</div>
      </div>
    </div>
  );
}
