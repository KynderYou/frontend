import { useEffect, useState } from 'react';
import { colors, spacing } from '../../styles/theme';

const theme = colors.light;

type Person = { id: number; name: string; role: string };
export type CreditDestination = 'ledger' | 'wallet';

/** Admins run their own admin ledger and have no wallet. */
const hasWallet = (person: Person | undefined) => !person || !/admin/i.test(person.role);

type CreditFundsModalProps = {
  open: boolean;
  people: Person[];
  onClose: () => void;
  onSubmit: (memberId: number, amount: string, note: string, destination: CreditDestination) => Promise<void>;
  submitting?: boolean;
  error?: string;
};

/** Credit someone in your network; the amount is debited from your own ledger. */
export function CreditFundsModal({ open, people, onClose, onSubmit, submitting = false, error = '' }: CreditFundsModalProps) {
  const [memberId, setMemberId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [destination, setDestination] = useState<CreditDestination>('ledger');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const person = people.find((p) => String(p.id) === memberId);
  const walletAllowed = hasWallet(person);
  const target: CreditDestination = walletAllowed ? destination : 'ledger';
  const numeric = Number(amount.replace(/[,₹\s]/g, ''));
  const canSubmit = Boolean(memberId) && numeric > 0 && !submitting;

  return (
    <div className="modal-overlay" role="presentation" onClick={onClose}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="credit-funds-title"
        style={{ maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="credit-funds-title" className="modal-title">
              Credit funds
            </h2>
            <p className="modal-subtitle">
              Credit someone's ledger or wallet in your network. The amount is debited from your ledger.
            </p>
          </div>
          <button type="button" className="btn-icon" aria-label="Close" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          <label className="form-field">
            <span className="form-label">Member</span>
            <div className="form-select-wrap">
              <select className="form-input form-select" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                <option value="">{people.length ? 'Select a member' : 'No members in your network'}</option>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name} · {person.role}
                  </option>
                ))}
              </select>
            </div>
          </label>
          <div className="form-field">
            <span className="form-label">Credit to</span>
            <div className="wallet-side-toggle" role="radiogroup" aria-label="Credit to ledger or wallet">
              {(['ledger', 'wallet'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={target === option}
                  className={`wallet-side-btn is-credit${target === option ? ' is-active' : ''}`}
                  disabled={option === 'wallet' && !walletAllowed}
                  title={option === 'wallet' && !walletAllowed ? 'Admins have no wallet' : undefined}
                  onClick={() => setDestination(option)}
                >
                  {option === 'ledger' ? 'Ledger' : 'Wallet'}
                </button>
              ))}
            </div>
          </div>
          <label className="form-field">
            <span className="form-label">Amount (₹)</span>
            <input
              className="form-input"
              inputMode="decimal"
              placeholder="e.g. 1500"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label className="form-field">
            <span className="form-label">Note (optional)</span>
            <input
              className="form-input"
              maxLength={120}
              placeholder="Shown on both entries"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          {error ? (
            <p role="alert" style={{ margin: 0, color: theme.error, fontSize: 13 }}>
              {error}
            </p>
          ) : null}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-pill-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-pill-primary"
            disabled={!canSubmit}
            onClick={() => void onSubmit(Number(memberId), amount, note, target)}
          >
            {submitting ? 'Crediting…' : 'Credit funds'}
          </button>
        </div>
      </div>
    </div>
  );
}
