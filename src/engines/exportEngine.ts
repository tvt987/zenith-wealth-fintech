import type {
  Currency,
  Locale,
  RebalanceSummary,
  WealthSimulationResult,
} from '../types/wealth';
import { VND_PER_USD } from './format';

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

function convertNumber(amountVnd: number, currency: Currency): string {
  if (currency === 'USD') {
    return (amountVnd / VND_PER_USD).toFixed(2);
  }
  return String(Math.round(amountVnd));
}

/**
 * Generates a UTF-8 BOM CSV file of the complete Monte Carlo FIRE yearly projection
 * (P10 Bear, P50 Median, P90 Bull in both nominal and inflation-adjusted real terms).
 */
export function buildWealthProjectionCsvBom(
  simulation: WealthSimulationResult,
  currency: Currency,
  locale: Locale,
): string {
  const unit = currency;
  const header =
    locale === 'vi'
      ? [
          'NamThu',
          'NamLich',
          `TongVonGop_${unit}`,
          `P10_DanhNghia_${unit}`,
          `P50_DanhNghia_${unit}`,
          `P90_DanhNghia_${unit}`,
          `P10_ThucTe_${unit}`,
          `P50_ThucTe_${unit}`,
          `P90_ThucTe_${unit}`,
          `MucTieuFIRE_ThucTe_${unit}`,
          'TrangThaiFIRE',
        ].join(',')
      : [
          'HorizonYear',
          'CalendarYear',
          `TotalContributed_${unit}`,
          `P10_Nominal_${unit}`,
          `P50_Nominal_${unit}`,
          `P90_Nominal_${unit}`,
          `P10_Real_${unit}`,
          `P50_Real_${unit}`,
          `P90_Real_${unit}`,
          `FIRE_Target_Real_${unit}`,
          'FIRE_Status',
        ].join(',');

  const rows = simulation.series.map((pt) => {
    const achieved = pt.p50Real >= pt.fireTargetReal;
    const statusLabel = achieved
      ? locale === 'vi'
        ? 'DAT_FIRE'
        : 'FIRE_ACHIEVED'
      : locale === 'vi'
        ? 'TICH_LUY'
        : 'ACCUMULATING';

    return [
      String(pt.year),
      String(pt.calendarYear),
      convertNumber(pt.totalContributedVnd, currency),
      convertNumber(pt.p10Nominal, currency),
      convertNumber(pt.p50Nominal, currency),
      convertNumber(pt.p90Nominal, currency),
      convertNumber(pt.p10Real, currency),
      convertNumber(pt.p50Real, currency),
      convertNumber(pt.p90Real, currency),
      convertNumber(pt.fireTargetReal, currency),
      escapeCsvCell(statusLabel),
    ].join(',');
  });

  return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
}

/**
 * Generates a UTF-8 BOM CSV trade ticket blotter for Auto-Rebalancing execution.
 */
export function buildRebalanceCsvBom(
  summary: RebalanceSummary,
  currency: Currency,
  locale: Locale,
): string {
  const unit = currency;
  const header =
    locale === 'vi'
      ? [
          'MaTaiSan',
          'NhomTaiSan',
          'HanhDong',
          `HienTai_${unit}`,
          'TyTrongHienTai_%',
          'TyTrongMucTieu_%',
          `MucTieu_${unit}`,
          `GiaTriLenh_${unit}`,
          'DoLech_%',
        ].join(',')
      : [
          'Ticker',
          'AssetClass',
          'Action',
          `CurrentValue_${unit}`,
          'CurrentWeight_%',
          'TargetWeight_%',
          `TargetValue_${unit}`,
          `OrderDelta_${unit}`,
          'Drift_%',
        ].join(',');

  const rows = summary.tickets.map((t) =>
    [
      escapeCsvCell(t.ticker),
      escapeCsvCell(t.name[locale]),
      escapeCsvCell(t.action),
      convertNumber(t.currentAmountVnd, currency),
      t.currentWeightPct.toFixed(1),
      t.targetWeightPct.toFixed(1),
      convertNumber(t.targetAmountVnd, currency),
      convertNumber(t.deltaVnd, currency),
      t.driftPct.toFixed(1),
    ].join(','),
  );

  return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
}

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
