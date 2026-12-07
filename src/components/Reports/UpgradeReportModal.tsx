import { useEffect, useMemo, useState } from 'react';
import type { ReportRecord } from './reportTypes';
import {
  formatInr,
  higherPackages,
  isPlusPackage,
  isUploadLimitedType,
  packageForPlan,
  upgradeBilledAmount,
  upgradeDelta,
  type ReportPlan,
} from './reportPackages';

type UpgradeReportModalProps = {
  open: boolean;
  record: ReportRecord | null;
  onClose: () => void;
  onConfirm: (record: ReportRecord, targetPlan: ReportPlan) => void;
  /** X reports that need CAS: skip the upgrade with a 5% non-compliance wallet debit. */
  onExempt?: (record: ReportRecord) => void;
  /** Viewer's member type: a Consultant/Life Coach upgrade to a Plus report raises CAS to the mentor. */
  memberType?: string;
};

export function UpgradeReportModal({ open, record, onClose, onConfirm, onExempt, memberType = '' }: UpgradeReportModalProps) {
  const cas = Boolean(record?.casUpgradeRequired);
  const options = useMemo(() => (record ? higherPackages(record.plan) : []), [record]);
  const [targetPlan, setTargetPlan] = useState<ReportPlan | null>(null);
  const [choice, setChoice] = useState<'upgrade' | 'exempt'>('upgrade');

  useEffect(() => {
    if (!open) return;
    setTargetPlan(options[0]?.id ?? null);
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

  const current = packageForPlan(record.plan);
  const selected = targetPlan ? packageForPlan(targetPlan) : null;
  const delta = targetPlan ? upgradeDelta(record.plan, targetPlan) : 0;
  const canConfirm = Boolean(targetPlan && selected && delta > 0);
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
              {cas ? 'X report · upgrade or exempt' : 'Upgrade report package'}
            </h2>
            <p className="modal-subtitle">
              Scan {record.scanId} · {record.details.name || 'Client'} · currently {current.id} (
              {current.pages} pages · {current.mrp}).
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
              {record.casExemptionAmount ?? '5% of MRP'} (5% of {current.mrp}) will be debited from My Wallet as a{' '}
              <strong>non-compliance debit for this X report</strong>. Download unlocks right away.
            </p>
          ) : options.length === 0 ? (
            <p className="modal-subtitle" style={{ margin: 0 }}>
              This scan is already on the highest package (GBPB Plus).
            </p>
          ) : (
            <>
              <div className="reports-upgrade-options" role="radiogroup" aria-label="Choose package">
                {options.map((pkg) => {
                  const pkgDelta = upgradeDelta(record.plan, pkg.id);
                  const checked = targetPlan === pkg.id;
                  return (
                    <label key={pkg.id} className={`reports-upgrade-option${checked ? ' is-selected' : ''}`}>
                      <input
                        type="radio"
                        name="upgrade-plan"
                        value={pkg.id}
                        checked={checked}
                        onChange={() => setTargetPlan(pkg.id)}
                      />
                      <span className="reports-upgrade-option-copy">
                        <span className="reports-upgrade-option-title">{pkg.id}</span>
                        <span className="reports-upgrade-option-meta">
                          {pkg.pages} pages · {pkg.mrp}
                        </span>
                      </span>
                      <span className="reports-upgrade-option-delta">+{formatInr(pkgDelta)}</span>
                    </label>
                  );
                })}
              </div>
              {selected ? (
                <div className="reports-upgrade-price">
                  <span className="reports-upgrade-price-value">{formatInr(billed)}</span>
                  <span className="reports-upgrade-price-meta">
                    {billingPercent > 0
                      ? `remaining billing · ${billingPercent}% of ${formatInr(selected.price)} (${formatInr(
                          upgradeBilledAmount(selected.price, billingPercent),
                        )}) − ${billingPercent}% of ${formatInr(current.price)} (${formatInr(
                          upgradeBilledAmount(current.price, billingPercent),
                        )})`
                      : `no billing on head office scans · ${selected.pages}-page ${selected.id}`}
                  </span>
                </div>
              ) : null}
              {cas || (selected && isUploadLimitedType(memberType) && isPlusPackage(selected.id)) ? (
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
                if (!targetPlan || !canConfirm) return;
                onConfirm(record, targetPlan);
                onClose();
              }}
            >
              {cas && selected ? `Confirm upgrade · ${formatInr(billed)}` : `Upgrade to ${selected?.id ?? 'package'}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
