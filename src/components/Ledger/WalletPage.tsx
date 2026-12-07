import { useEffect, useState } from 'react';
import { ApiError, getWallet, postWalletEntry, transferWalletToLedger } from '../../api';
import type { LedgerEntryRow, WalletData } from '../../api/types';
import { colors, metricColors, radius, spacing, typography } from '../../styles/theme';
import { useClientPagination } from '../../hooks/useClientPagination';
import { EmptyState } from '../common/EmptyState';
import { TablePager } from '../common/TablePager';
import { useToast } from '../common/ToastProvider';
import { SkeletonLedgerBody, SkeletonSubtitle } from '../common/Skeleton';
import { NotificationButton } from '../Layout/NotificationButton';
import { ProfileAvatarButton } from '../Layout/ProfileAvatarButton';
import { useCurrentMember } from '../Auth/MemberContext';
import { isAdminRole } from '../../utils/roles';
import { groupByDate } from './LedgerPage';
import { LedgerPeopleFilter } from './LedgerPeopleFilter';

const theme = colors.light;
const PAGE_SIZE = 10;

type WalletPageProps = {
  onOpenMobileMenu?: () => void;
  onOpenProfile?: () => void;
};

type Side = 'credit' | 'debit';

function errorMessage(err: unknown, fallback: string): string {
  const detail = err instanceof ApiError ? (err.body as { detail?: unknown } | null)?.detail : null;
  return typeof detail === 'string' ? detail : fallback;
}

function WalletRow({ tx }: { tx: LedgerEntryRow }) {
  const transfer = tx.kind === 'transfer';
  const credit = tx.is_credit ?? false;
  const label = transfer ? 'To My Ledger' : credit ? 'Credit' : 'Debit';
  return (
    <div className={`ledger-company-row tone-${credit ? 'green' : transfer ? 'blue' : 'amber'}`}>
      <span className="ledger-company-icon">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {credit ? <path d="M12 5v14M5 12h14" /> : transfer ? <path d="M5 12h14M13 6l6 6-6 6" /> : <path d="M5 12h14" />}
        </svg>
      </span>
      <div className="ledger-company-text">
        <span className="ledger-company-sector">{label}</span>
        <span className="ledger-company-desc" title={tx.title}>
          {tx.title}
        </span>
      </div>
      <span className={`ledger-company-amount ${credit ? 'is-credit' : 'is-debit'}`}>
        {credit ? '+' : '−'}
        {tx.amount}
      </span>
    </div>
  );
}

function WalletSection({ title, entries, resetKey, empty }: { title: string; entries: LedgerEntryRow[]; resetKey: string; empty: string }) {
  const pagination = useClientPagination(entries, PAGE_SIZE, `${title}|${resetKey}`);
  return (
    <div className="dash-card ledger-section-card" style={{ padding: spacing[5] }}>
      <h2 style={{ margin: `0 0 ${spacing[4]}px`, fontSize: 20, fontWeight: 600, letterSpacing: '-0.01em', color: theme['text-primary'] }}>
        {title}
      </h2>
      <div className="ledger-section-list">
        {entries.length === 0 ? (
          <EmptyState compact title={`No ${title.toLowerCase()}s yet`} description={empty} />
        ) : (
          groupByDate(pagination.pageItems).map((group) => (
            <div key={group.date} className="ledger-company-group">
              <div className="ledger-company-date">{group.date}</div>
              {group.entries.map((tx) => (
                <WalletRow key={tx.id} tx={tx} />
              ))}
            </div>
          ))
        )}
      </div>
      <TablePager
        page={pagination.page}
        pageSize={pagination.pageSize}
        total={pagination.total}
        onPageChange={pagination.setPage}
        className="mis-table-footer"
      />
    </div>
  );
}

/** Credit or debit someone's wallet: pick person, side, amount and narration, then confirm. */
function ManageWalletCard({
  personName,
  disabled,
  onSubmit,
}: {
  personName: string | null;
  disabled: boolean;
  onSubmit: (side: Side, amount: string, narration: string) => Promise<boolean>;
}) {
  const [side, setSide] = useState<Side>('credit');
  const [amount, setAmount] = useState('');
  const [narration, setNarration] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const numeric = Number(amount.replace(/[,₹\s]/g, ''));
  const ready = Boolean(personName) && numeric > 0 && narration.trim().length > 0 && !disabled;

  const confirm = async () => {
    setSubmitting(true);
    const ok = await onSubmit(side, amount, narration.trim());
    setSubmitting(false);
    setConfirming(false);
    if (ok) {
      setAmount('');
      setNarration('');
    }
  };

  return (
    <div className="dash-card" style={{ padding: spacing[5], marginBottom: spacing[6] }}>
      <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: theme['text-primary'] }}>Credit or debit a wallet</h2>
      <p style={{ margin: '6px 0 16px', fontSize: 14, color: theme['text-secondary'] }}>
        {personName ? `Posting to ${personName}'s wallet.` : 'Pick a person above to credit or debit their wallet.'} A debit
        larger than the wallet balance takes the rest from their My Ledger.
      </p>
      <div className="wallet-form-grid">
        <div className="form-field">
          <span className="form-label">Type</span>
          <div className="wallet-side-toggle" role="radiogroup" aria-label="Credit or debit">
            {(['credit', 'debit'] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={side === option}
                className={`wallet-side-btn is-${option}${side === option ? ' is-active' : ''}`}
                onClick={() => setSide(option)}
              >
                {option === 'credit' ? 'Credit' : 'Debit'}
              </button>
            ))}
          </div>
        </div>
        <label className="form-field">
          <span className="form-label">Amount (₹)<span className="form-required" aria-hidden="true">*</span></span>
          <input className="form-input" inputMode="decimal" placeholder="e.g. 500" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="form-field wallet-form-narration">
          <span className="form-label">Narration<span className="form-required" aria-hidden="true">*</span></span>
          <input
            className="form-input"
            maxLength={160}
            placeholder="e.g. Material purchase · Nov kit"
            value={narration}
            onChange={(e) => setNarration(e.target.value)}
          />
        </label>
        <div className="wallet-form-submit">
          <button type="button" className="btn-pill-primary" disabled={!ready} onClick={() => setConfirming(true)} style={{ height: 44 }}>
            Review & confirm
          </button>
        </div>
      </div>
      {confirming && personName ? (
        <div className="modal-overlay" role="presentation" onClick={() => !submitting && setConfirming(false)}>
          <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="wallet-confirm-title" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="wallet-confirm-title" className="modal-title">
                  Confirm {side}
                </h2>
                <p className="modal-subtitle">
                  {side === 'credit' ? 'Credit' : 'Debit'} ₹{numeric.toLocaleString('en-IN')} {side === 'credit' ? 'to' : 'from'} {personName}&apos;s
                  wallet · {narration.trim()}
                </p>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-pill-secondary" onClick={() => setConfirming(false)} disabled={submitting}>
                Cancel
              </button>
              <button type="button" className="btn-pill-primary" onClick={() => void confirm()} disabled={submitting}>
                {submitting ? 'Saving…' : `Confirm ${side}`}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TransferModal({
  balance,
  onClose,
  onSubmit,
}: {
  balance: WalletData;
  onClose: () => void;
  onSubmit: (amount: string) => Promise<boolean>;
}) {
  const [amount, setAmount] = useState(balance.balance > 0 ? String(balance.balance) : '');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const numeric = Number(amount.replace(/[,₹\s]/g, ''));
  const valid = numeric > 0 && numeric <= balance.balance;

  const submit = async () => {
    setSubmitting(true);
    const ok = await onSubmit(amount);
    setSubmitting(false);
    if (ok) onClose();
  };

  return (
    <div className="modal-overlay" role="presentation" onClick={() => !submitting && onClose()}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="wallet-transfer-title" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="wallet-transfer-title" className="modal-title">
              Transfer to My Ledger
            </h2>
            <p className="modal-subtitle">Wallet balance {balance.balance_display}. Money can't be moved back from My Ledger.</p>
          </div>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: spacing[4] }}>
          <label className="form-field">
            <span className="form-label">Amount (₹)</span>
            <input className="form-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label className="qc-consent-agree">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>I understand this transfer is final and can&apos;t be reversed.</span>
          </label>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-pill-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="button" className="btn-pill-primary" disabled={!valid || !agreed || submitting} onClick={() => void submit()}>
            {submitting ? 'Transferring…' : 'Confirm transfer'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function WalletPage({ onOpenMobileMenu, onOpenProfile }: WalletPageProps) {
  const { showSuccess, showError } = useToast();
  const member = useCurrentMember();
  const isAdmin = isAdminRole(member?.role);
  const [data, setData] = useState<WalletData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [person, setPerson] = useState('');
  const [transferOpen, setTransferOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getWallet(controller.signal, person ? Number(person) : undefined)
      .then((next) => {
        setData(next);
        setLoadError('');
      })
      .catch((err) => {
        if (!controller.signal.aborted) setLoadError(errorMessage(err, 'Unable to load the wallet.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [person]);

  const people = data?.people ?? [];
  const canManage = people.length > 0 || isAdmin;
  const viewingName = data?.viewing_name ?? null;

  const postEntry = async (side: Side, amount: string, narration: string) => {
    if (!person) return false;
    try {
      setData(await postWalletEntry({ memberId: Number(person), kind: side, amount, narration }));
      showSuccess(side === 'credit' ? 'Wallet credited' : 'Wallet debited');
      return true;
    } catch (err) {
      showError(errorMessage(err, 'Could not save the entry. Please try again.'));
      return false;
    }
  };

  const transfer = async (amount: string) => {
    try {
      setData(await transferWalletToLedger(amount));
      showSuccess('Transferred to My Ledger');
      return true;
    } catch (err) {
      showError(errorMessage(err, 'Could not transfer. Please try again.'));
      return false;
    }
  };

  const tiles = [
    { id: 'credit', label: 'Total Credit', value: data?.credits_display ?? '₹0', hint: 'CAS, material purchase & testimonial credits', tone: metricColors.green },
    { id: 'debit', label: 'Total Debit', value: data?.debits_display ?? '₹0', hint: 'Debits and transfers to My Ledger', tone: metricColors.purple },
  ];

  return (
    <section className="page-section">
      <div className="page-header">
        <div>
          <h1
            className="page-title"
            style={{
              margin: 0,
              fontSize: typography.roles.pageTitle.fontSize,
              lineHeight: typography.roles.pageTitle.lineHeight,
              fontWeight: typography.roles.pageTitle.fontWeight,
              letterSpacing: typography.roles.pageTitle.letterSpacing,
              color: theme['text-primary'],
            }}
          >
            {isAdmin ? 'Wallet' : 'My Wallet'}
          </h1>
          <p className="page-subtitle" style={{ margin: '8px 0 0', fontSize: 16, color: theme['text-secondary'] }}>
            {loading && !data ? (
              <SkeletonSubtitle />
            ) : viewingName ? (
              `Viewing ${viewingName}'s wallet.`
            ) : isAdmin ? (
              'Credit or debit anyone’s wallet.'
            ) : (
              'CAS, material purchase and testimonial credits. Move money to My Ledger when you need it.'
            )}
          </p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn-icon mobile-menu-btn" aria-label="Open menu" onClick={onOpenMobileMenu}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <NotificationButton />
          <ProfileAvatarButton onClick={onOpenProfile} />
        </div>
      </div>

      {loadError ? (
        <p role="alert" style={{ marginBottom: spacing[4], color: theme.error, fontSize: 14 }}>
          {loadError}
        </p>
      ) : null}

      {loading && !data ? (
        <SkeletonLedgerBody />
      ) : (
        <>
          {canManage ? (
            <div className="dash-card ledger-filter-bar">
              <span className="ledger-filter-status">{viewingName ? `${viewingName}'s wallet` : isAdmin ? 'Pick a person' : 'Your wallet'}</span>
              <div className="ledger-filter-controls">
                <LedgerPeopleFilter
                  people={people}
                  value={person}
                  onChange={(next) => {
                    setLoading(true);
                    setPerson(next);
                  }}
                  superAdmin={false}
                  ownLabel={isAdmin ? 'Pick a person' : 'My wallet'}
                  ownHint={isAdmin ? 'Choose whose wallet to view' : 'Your own credits and debits'}
                />
              </div>
            </div>
          ) : null}

          {canManage ? <ManageWalletCard personName={viewingName} disabled={loading} onSubmit={postEntry} /> : null}

          {isAdmin && !viewingName ? null : (
            <>
              <div className="dash-card ledger-topup-banner ledger-company-banner">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: theme['text-secondary'] }}>
                    {viewingName ? `${viewingName}'s wallet balance` : 'Wallet balance'}
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 700, color: theme['text-primary'], letterSpacing: '-0.02em', marginTop: 4 }}>
                    {data?.balance_display ?? '₹0'}
                  </div>
                  <div style={{ fontSize: 14, color: theme['text-muted'], marginTop: 2 }}>
                    Credits minus debits{data?.can_transfer ? ' · transfer to My Ledger to use it for billing.' : '.'}
                  </div>
                </div>
                {data?.can_transfer ? (
                  <button
                    type="button"
                    className="btn-pill-primary"
                    disabled={(data?.balance ?? 0) <= 0}
                    onClick={() => setTransferOpen(true)}
                    style={{ height: 44, padding: '0 20px', flexShrink: 0 }}
                  >
                    Transfer to My Ledger
                  </button>
                ) : null}
              </div>

              <div className="ledger-kpi-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 20, marginBottom: spacing[6] }}>
                {tiles.map((tile) => (
                  <article key={tile.id} className="kpi-card">
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', position: 'relative', zIndex: 1 }}>
                      <span style={{ fontSize: typography.roles.cardLabel.fontSize, fontWeight: typography.roles.cardLabel.fontWeight, color: theme['text-secondary'] }}>
                        {tile.label}
                      </span>
                      <span className="kpi-icon-bubble" style={{ background: tile.tone.bg, color: tile.tone.icon, borderRadius: radius.pill }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                          {tile.id === 'credit' ? <path d="M12 5v14M5 12h14" /> : <path d="M5 12h14" />}
                        </svg>
                      </span>
                    </div>
                    <div style={{ position: 'relative', zIndex: 1 }}>
                      <div style={{ fontSize: typography.roles.kpiValue.fontSize, fontWeight: typography.roles.kpiValue.fontWeight, color: theme['text-primary'] }}>
                        {tile.value}
                      </div>
                      <div style={{ fontSize: typography.roles.helperText.fontSize, marginTop: 6, color: theme['text-muted'] }}>{tile.hint}</div>
                    </div>
                  </article>
                ))}
              </div>

              <div className="ledger-sections-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 20 }}>
                <WalletSection title="Credit" entries={data?.credits ?? []} resetKey={person} empty="CAS, material purchase and testimonial credits appear here." />
                <WalletSection title="Debit" entries={data?.debits ?? []} resetKey={person} empty="Debits and transfers to My Ledger appear here." />
              </div>
            </>
          )}
        </>
      )}

      {transferOpen && data ? <TransferModal balance={data} onClose={() => setTransferOpen(false)} onSubmit={transfer} /> : null}
    </section>
  );
}
