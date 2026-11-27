import type {
  Currency,
  EfficientFrontierData,
  EstateTransferResult,
  Locale,
  MultiGoalPlanResult,
  PortfolioMetrics,
  RebalanceSummary,
  StressTestSuiteResult,
  VietnamTaxDragResult,
  WealthSimulationResult,
  WeightMap,
} from '../types/wealth';
import { PrintBlueprint } from './PrintBlueprint';
import { CloseIcon, PrinterIcon } from './Icons';

export interface BlueprintPrintModalProps {
  open: boolean;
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
  estateResult?: EstateTransferResult;
  onClose: () => void;
}

export default function BlueprintPrintModal({
  open,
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
  estateResult,
  onClose,
}: BlueprintPrintModalProps) {
  if (!open) return null;

  return (
    <>
      <div
        className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#141918]/75 p-3 backdrop-blur-sm sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="blueprint-modal-title"
        data-testid="blueprint-print-modal"
      >
        <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--zw-border)] px-5 py-3.5">
            <div>
              <span className="font-mono-tabular text-[10px] font-bold tracking-[0.16em] text-[var(--zw-gold)]">
                ZENITH WEALTH v4.0 PRIVATE · A4 SWISS EDITORIAL MANDATE
              </span>
              <h3 id="blueprint-modal-title" className="font-editorial text-lg font-semibold text-[var(--zw-ink)] sm:text-xl">
                {locale === 'vi'
                  ? 'Xem Trước Bản Ủy Thác Gia Sản & Di Sản A4 (Private Mandate)'
                  : 'A4 Private Wealth & Family Estate Mandate Preview'}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="trigger-native-print-btn"
                onClick={() => window.print()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--zw-forest)] px-3.5 py-2 text-xs font-bold text-[var(--zw-forest-ink)] transition-colors hover:bg-[var(--zw-forest-hover)]"
              >
                <PrinterIcon className="h-3.5 w-3.5" />
                <span>{locale === 'vi' ? 'In / Lưu PDF A4' : 'Print / Save A4 PDF'}</span>
              </button>
              <button
                type="button"
                data-testid="close-blueprint-modal"
                onClick={onClose}
                aria-label="Close A4 Mandate Preview"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--zw-border)] text-[var(--zw-ink-muted)] hover:border-[var(--zw-gold)] hover:text-[var(--zw-ink)]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Crisp A4 Sheet Preview */}
          <div className="overflow-y-auto bg-[#EAE5DA] p-4 sm:p-6">
            <div className="mx-auto max-w-4xl rounded-xl bg-white shadow-xl">
              <PrintBlueprint
                previewMode
                locale={locale}
                currency={currency}
                simulation={simulation}
                portfolioMetrics={portfolioMetrics}
                frontier={frontier}
                targetWeights={targetWeights}
                rebalanceSummary={rebalanceSummary}
                stressSuite={stressSuite}
                taxResult={taxResult}
                goalsResult={goalsResult}
                estateResult={estateResult}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Direct Print View for Browser Print Engine */}
      <PrintBlueprint
        locale={locale}
        currency={currency}
        simulation={simulation}
        portfolioMetrics={portfolioMetrics}
        frontier={frontier}
        targetWeights={targetWeights}
        rebalanceSummary={rebalanceSummary}
        stressSuite={stressSuite}
        taxResult={taxResult}
        goalsResult={goalsResult}
        estateResult={estateResult}
      />
    </>
  );
}
