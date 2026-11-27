import { useState, type FormEvent } from 'react';
import type { CopyDictionary } from '../i18n/translations';
import type { Currency, Locale, SavedWealthPlan } from '../types/wealth';
import { formatCompactCurrency, formatPercent, formatRatio } from '../engines/format';
import { BookmarkIcon, CloseIcon, TrashIcon } from './Icons';

interface SavedPlansDrawerProps {
  open: boolean;
  t: CopyDictionary;
  locale: Locale;
  currency: Currency;
  plans: SavedWealthPlan[];
  onClose: () => void;
  onSaveCurrent: (name: string) => void;
  onLoadPlan: (plan: SavedWealthPlan) => void;
  onDeletePlan: (planId: string) => void;
}

export function SavedPlansDrawer({
  open,
  t,
  locale,
  currency,
  plans,
  onClose,
  onSaveCurrent,
  onLoadPlan,
  onDeletePlan,
}: SavedPlansDrawerProps) {
  const [planName, setPlanName] = useState('');

  if (!open) return null;

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const cleaned =
      planName.trim() ||
      (locale === 'vi' ? `Kế Hoạch FIRE #${plans.length + 1}` : `Wealth Blueprint #${plans.length + 1}`);
    onSaveCurrent(cleaned);
    setPlanName('');
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-[#070a0f]/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t.plansDrawerTitle}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--zw-border-strong)] bg-[var(--zw-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--zw-border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BookmarkIcon className="h-5 w-5 text-[var(--zw-gold)]" />
            <div>
              <h3 className="text-sm font-bold text-[var(--zw-ink)]">{t.plansDrawerTitle}</h3>
              <p className="mt-0.5 text-xs text-[var(--zw-ink-muted)]">{t.plansDrawerSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            data-testid="close-plans-drawer"
            onClick={onClose}
            aria-label={t.closeBtn}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--zw-border)] text-[var(--zw-ink-muted)] hover:border-[#d4a853] hover:text-[var(--zw-ink)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Save New Plan Form */}
        <form onSubmit={handleSave} className="border-b border-[var(--zw-border)] p-4">
          <div className="flex gap-2">
            <input
              type="text"
              data-testid="plan-name-input"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder={t.planNamePlaceholder}
              className="min-w-0 flex-1 rounded-lg border border-[var(--zw-border)] bg-[var(--zw-bg)] px-3 py-2 text-xs text-[var(--zw-ink)] focus:border-[#d4a853] focus:outline-none"
            />
            <button
              type="submit"
              data-testid="confirm-save-plan-btn"
              className="shrink-0 cursor-pointer rounded-lg bg-[var(--zw-forest)] px-3.5 py-2 text-xs font-bold text-[var(--zw-forest-ink)] transition-colors hover:bg-[var(--zw-forest-hover)]"
            >
              {t.planSaveAction}
            </button>
          </div>
        </form>

        {/* Saved Plans List */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-xl border border-[var(--zw-border)] bg-[var(--zw-surface-elevated)]/65 p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-[var(--zw-ink)]">{plan.name}</span>
                    {plan.clientTier && (
                      <span className="rounded border border-[#d4a853]/40 bg-[#d4a853]/12 px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold text-[var(--zw-gold)]">
                        {plan.clientTier}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-[10px] text-[var(--zw-ink-muted)]">
                    {`${plan.simulationInput.horizonYears} ${t.yearsUnit} · ${plan.simulationInput.riskProfile.toUpperCase()} · ${plan.lifeGoals ? `${plan.lifeGoals.filter((g) => g.enabled).length} goals · ` : ''}${plan.savedAtIso.slice(0, 10)}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeletePlan(plan.id)}
                  aria-label={`${t.planDeleteAction} ${plan.name}`}
                  className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--zw-border)] text-[var(--zw-ink-muted)] hover:border-[#f43f5e] hover:text-[#f43f5e]"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 border-y border-[var(--zw-border)] py-2 font-mono-tabular text-[11px]">
                <div>
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">P50 Real</div>
                  <div className="font-bold text-[#06b6d4]">
                    {formatCompactCurrency(plan.summaryP50RealVnd, currency, locale)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">FIRE Prob</div>
                  <div className="font-bold text-[#10b981]">
                    {formatPercent(plan.summarySuccessPct, 1)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--zw-ink-muted)]">Sharpe</div>
                  <div className="font-bold text-[var(--zw-gold)]">
                    {formatRatio(plan.summarySharpe, 2)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid={`load-plan-${plan.id}`}
                onClick={() => {
                  onLoadPlan(plan);
                  onClose();
                }}
                className="mt-3 w-full cursor-pointer rounded-lg border border-[#d4a853]/45 bg-[#d4a853]/12 px-3 py-1.5 text-xs font-semibold text-[var(--zw-gold)] transition-colors hover:bg-[#d4a853] hover:text-[#070a0f]"
              >
                {t.planLoadAction}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
