import { useEffect, useMemo, useState } from 'react';
import type { ReportRecord } from './reportTypes';
import {
  formatInr,
  formatPrice,
  isUploadLimitedType,
  priceOf,
  upgradeBilledAmount,
  upgradePricesAbove,
} from './reportPackages';

type UpgradeReportModalProps = {
  open: boolean;
  record: ReportRecord | null;
  onClose: () => void;
  /** targetPrice: ₹2,999, ₹3,999 or ₹4,999, above the current price. */
  onConfirm: (record: ReportRecord, targetPrice: number) => void;
  /** X reports that need CAS: skip the upgrade with a 5% non-compliance wallet debit. */
  onExempt?: (record: ReportRecord) => void;
  /** Viewer's member type: a Consultant/Life Coach upgrade to a Plus report raises CAS to the mentor. */
  memberType?: string;
};

export function UpgradeReportModal({ open, record, onClose, onConfirm, onExempt, memberType = '' }: UpgradeReportModalProps) {
  const cas = Boolean(record?.casUpgradeRequired);
  const options = useMemo(() => (record ? upgradePricesAbove(record.details.mrp) : []), [record]);
  const [targetPrice, setTargetPrice] = useState<number | null>(null);
  const [choice, setChoice] = useState<'upgrade' | 'exempt'>('upgrade');

  useEffect(() => {
    if (!open) return;
    setTargetPrice(options[0] ?? null);
    setChoice('upgrade');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, options]);

  if (!open || !record) return null;

  const currentPrice = priceOf(record.details.mrp);
  const delta = targetPrice ? targetPrice - currentPrice : 0;
  const canConfirm = Boolean(targetPrice && delta > 0);
  const billingPercent = record.billingPercent;
  const billed = upgradeBilledAmount(delta, billingPercent);

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-panel reports-upgrade-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upgrade-report-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="upgrade-report-title" className="modal-title">
              {cas ? 'X report · upgrade or exempt' : 'Upgrade report type'}
            </h2>
            <p className="modal-subtitle">
              Scan {record.scanId} · {record.details.name || 'Client'} · currently {formatPrice(currentPrice)}
            </p>
          </div>
          <button type="button" className="btn-icon" aria-label="Close" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="modal-body">
          {cas ? (
            <div className="wallet-side-toggle" role="radiogroup" aria-label="Upgrade or exempt" style={{ marginBottom: 16 }}>
              {(['upgrade', 'exempt'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={choice === option}
                  className={`wallet-side-btn is-credit${choice === option ? ' is-active' : ''}`}
                  onClick={() => setChoice(option)}
                >
                  {option === 'upgrade' ? 'Upgrade report' : 'Exempt from upgrade'}
                </button>
              ))}
            </div>
          ) : null}
          {cas && choice === 'exempt' ? (
            <p className="modal-subtitle" style={{ margin: 0 }}>
              {record.casExemptionAmount ?? '5% of MRP'} (5% of {formatPrice(currentPrice)}) will be debited from My Wallet as a{' '}
              <strong>non-compliance debit for this X report</strong>. Download unlocks right away.
            </p>
          ) : options.length === 0 ? (
            <p className="modal-subtitle" style={{ margin: 0 }}>
              This report is already on {formatPrice(currentPrice)}, the highest upgrade.
            </p>
          ) : (
            <>
              <div className="reports-upgrade-options" role="radiogroup" aria-label="Choose price">
                {options.map((price) => {
                  const checked = targetPrice === price;
                  return (
                    <label key={price} className={`reports-upgrade-option${checked ? ' is-selected' : ''}`}>
                      <input
                        type="radio"
                        name="upgrade-price"
                        value={price}
                        checked={checked}
                        onChange={() => setTargetPrice(price)}
                      />
                      <span className="reports-upgrade-option-copy">
                        <span className="reports-upgrade-option-title">{formatPrice(price)}</span>
                      </span>
                      <span className="reports-upgrade-option-delta">+{formatInr(price - currentPrice)}</span>
                    </label>
                  );
                })}
              </div>
              {targetPrice ? (
                <div className="reports-upgrade-price">
                  <span className="reports-upgrade-price-value">{formatInr(billed)}</span>
                  <span className="reports-upgrade-price-meta">
                    {billingPercent > 0
                      ? `remaining billing · ${billingPercent}% of ${formatInr(delta)}`
                      : 'no billing on this scan'}
                  </span>
                </div>
              ) : null}
              {cas || (targetPrice && isUploadLimitedType(memberType)) ? (
                <p className="modal-subtitle" style={{ margin: '12px 0 0' }}>
                  CAS is raised to your mentor automatically. Download unlocks once the upgraded report is ready.
                </p>
              ) : null}
            </>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-pill-secondary" onClick={onClose}>
            Not now
          </button>
          {cas && choice === 'exempt' ? (
            <button
              type="button"
              className="btn-pill-primary"
              disabled={!onExempt}
              onClick={() => {
                onExempt?.(record);
                onClose();
              }}
            >
              Confirm exemption
            </button>
          ) : (
            <button
              type="button"
              className="btn-pill-primary"
              disabled={!canConfirm}
              onClick={() => {
                if (!targetPrice || !canConfirm) return;
                onConfirm(record, targetPrice);
                onClose();
              }}
            >
              {cas && targetPrice ? `Confirm upgrade · ${formatInr(billed)}` : `Upgrade to ${targetPrice ? formatPrice(targetPrice) : 'price'}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
