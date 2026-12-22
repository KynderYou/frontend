import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, debitCas, getCasRequests, replyCas } from '../../api';
import type { CasRowApi } from '../../api/types';
import { colors, radius, spacing, typography } from '../../styles/theme';
import { ConfirmModal } from '../common/ConfirmModal';
import { EmptyState } from '../common/EmptyState';
import { ProtectedAudio } from '../common/ProtectedAudio';
import { CabRequestModal } from '../Reports/CabRequestModal';
import { SkeletonCabPage } from '../common/Skeleton';
import { TablePager } from '../common/TablePager';
import { useToast } from '../common/ToastProvider';
import { useClientPagination } from '../../hooks/useClientPagination';
import { useCurrentMember } from '../Auth/MemberContext';
import { isAdminRole } from '../../utils/roles';
import { useProtectedFile } from '../../hooks/useProtectedFile';
import { NotificationButton } from '../Layout/NotificationButton';
import { ProfileAvatarButton } from '../Layout/ProfileAvatarButton';

const theme = colors.light;
const CAS_PAGE_SIZE = 12;

type MisCabPageProps = {
  onOpenMobileMenu?: () => void;
  onOpenProfile?: () => void;
  /** Prefill the search with this scan (notification deep link). */
  initialScanCode?: string | null;
  onClearInitialScan?: () => void;
};

function errorDetail(err: unknown, fallback: string): string {
  const detail = err instanceof ApiError ? (err.body as { detail?: unknown } | null)?.detail : null;
  return typeof detail === 'string' ? detail : fallback;
}

function ReportLink({ path }: { path: string }) {
  const src = useProtectedFile(path);
  if (!src) return <span className="mis-cab-meta">Loading report…</span>;
  return (
    <a className="scans-table-link" href={src} target="_blank" rel="noopener noreferrer">
      Open report
    </a>
  );
}

/** CAS: requested X reports. The mentor shares inputs offline, then debits head office; the row then leaves. */
export function MisCabPage({ onOpenMobileMenu, onOpenProfile, initialScanCode, onClearInitialScan }: MisCabPageProps) {
  const { showSuccess, showError } = useToast();
  const [rows, setRows] = useState<CasRowApi[]>([]);
  const [canDebit, setCanDebit] = useState(false);
  const isAdmin = isAdminRole(useCurrentMember()?.role);
  const [canReply, setCanReply] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [debitRow, setDebitRow] = useState<CasRowApi | null>(null);
  const [busy, setBusy] = useState(false);
  const [replyRow, setReplyRow] = useState<CasRowApi | null>(null);

  const loadState = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const state = await getCasRequests(signal);
      setRows(state.rows);
      setCanDebit(state.can_debit);
      setCanReply(Boolean(state.can_reply));
      setLoadError('');
    } catch (err) {
      if (!signal?.aborted) setLoadError(errorDetail(err, 'Unable to load CAS requests.'));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadState(controller.signal);
    return () => controller.abort();
  }, [loadState]);

  useEffect(() => {
    if (!initialScanCode) return;
    setQuery(initialScanCode);
    onClearInitialScan?.();
  }, [initialScanCode, onClearInitialScan]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      [row.scan_code, row.name, row.mentee_name].some((value) => value.toLowerCase().includes(q)),
    );
  }, [rows, query]);
  const pagination = useClientPagination(filtered, CAS_PAGE_SIZE, query);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const confirmDebit = async () => {
    if (!debitRow) return;
    setBusy(true);
    try {
      const state = await debitCas(debitRow.scan_id);
      setRows(state.rows);
      showSuccess(`${debitRow.debit_amount} debited from head office and credited to your wallet.`);
      setDebitRow(null);
    } catch (err) {
      showError(errorDetail(err, 'Could not debit this CAS. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <div className="page-header" style={{ marginBottom: spacing[6] }}>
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
          MIS · CAS
        </h1>
      </div>
      <div className="page-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="btn-icon mobile-menu-btn" aria-label="Open menu" onClick={onOpenMobileMenu}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <NotificationButton />
        <ProfileAvatarButton onClick={onOpenProfile} />
      </div>
    </div>
  );

  if (loading) {
    return (
      <section className="page-section trainees-page mis-cab-page">
        {header}
        <SkeletonCabPage />
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="page-section trainees-page mis-cab-page">
        {header}
        <EmptyState title="Could not load CAS" description={loadError} />
        <button type="button" className="btn-pill-secondary" style={{ marginTop: spacing[3] }} onClick={() => void loadState()}>
          Retry
        </button>
      </section>
    );
  }

  const sendReply = async (target: { row: CasRowApi }, audio: Blob, filename: string) => {
    try {
      const state = await replyCas(target.row.scan_id, audio, filename);
      setRows(state.rows);
      showSuccess(`Reply sent for scan ${target.row.scan_code}.`);
      return true;
    } catch (err) {
      showError(errorDetail(err, 'Could not send the reply. Please try again.'));
      return false;
    }
  };

  return (
    <section className="page-section trainees-page mis-cab-page">
      {header}

      {rows.length === 0 ? (
        <div className="dash-card" style={{ padding: spacing[2] }}>
          <EmptyState
            title="No open CAS requests"
            description="When a mentee upgrades an X report or records a CAS voice note, it appears here until the mentor debits it."
          />
        </div>
      ) : (
        <div className="dash-card trainees-table-panel" style={{ padding: 0, minWidth: 0, width: '100%' }}>
          <div
            className="trainees-table-toolbar"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing[4],
              padding: `${spacing[5]} ${spacing[6]}`,
              borderBottom: `1px solid ${theme.divider}`,
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: theme['text-primary'] }}>CAS requests</h2>
              <p style={{ margin: '4px 0 0', fontSize: 14, color: theme['text-muted'] }}>{filtered.length} open</p>
            </div>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: theme['bg-muted'],
                borderRadius: radius.md,
                padding: '8px 12px',
                minWidth: 180,
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={theme['text-muted']} strokeWidth="1.8">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search CAS"
                aria-label="Search CAS requests"
                style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 13, color: theme['text-primary'], width: '100%', fontFamily: 'inherit' }}
              />
            </label>
          </div>

          <div className="trainees-table-body">
            <table className="mis-data-table trainees-data-table mis-cab-table">
              <thead>
                <tr>
                  <th>Sno</th>
                  <th>Scan ID</th>
                  <th>Name</th>
                  <th>Gender</th>
                  <th>Report details</th>
                  <th>CAS Audio (mentees)</th>
                  <th>Mentor reply</th>
                  <th className="col-center">Debit</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr className="mis-data-empty">
                    <td colSpan={8}>No CAS requests match your search.</td>
                  </tr>
                ) : (
                  pagination.pageItems.map((row, index) => (
                    <tr key={row.scan_id}>
                      <td data-label="Sno">{offset + index + 1}</td>
                      <td data-label="Scan ID">
                        <span className="mis-scan-id">{row.scan_code}</span>
                        <span className="mis-cab-meta">Requested {row.requested_at}</span>
                      </td>
                      <td data-label="Name">
                        {row.name || '-'}
                        {row.age ? <span className="mis-cab-meta">Age {row.age}</span> : null}
                      </td>
                      <td data-label="Gender">{row.gender || '-'}</td>
                      <td data-label="Report details">
                        {row.plan} · {row.mrp}
                        {row.flagged_x ? ' · X' : ''}
                        <span className="mis-cab-meta">
                          {row.report_status} · by {row.mentee_name || '-'}
                        </span>
                        {row.report_file_url ? <ReportLink path={row.report_file_url} /> : null}
                      </td>
                      <td data-label="CAS Audio (mentees)">
                        {row.audio_url ? (
                          <ProtectedAudio
                            path={row.audio_url}
                            className="mis-cab-audio"
                            downloadName={isAdmin ? `${row.scan_code}-cas-request` : undefined}
                          />
                        ) : (
                          <span className="mis-cab-meta">No voice note</span>
                        )}
                      </td>
                      <td data-label="Mentor reply">
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                          {row.mentor_audio_url ? (
                            <ProtectedAudio
                              path={row.mentor_audio_url}
                              className="mis-cab-audio"
                              downloadName={isAdmin ? `${row.scan_code}-cas-inputs` : undefined}
                            />
                          ) : canReply ? null : (
                            <span className="mis-cab-meta">Awaiting CAS</span>
                          )}
                          {canReply ? (
                            <button
                              type="button"
                              className="scans-action-btn"
                              disabled={busy}
                              title="Record or upload the CAS audio"
                              onClick={() => setReplyRow(row)}
                            >
                              {row.mentor_audio_url ? 'Replace CAS audio' : 'Awaiting CAS · upload'}
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td data-label="Debit" className="col-center">
                        {canDebit && row.can_debit ? (
                          <button
                            type="button"
                            className="scans-action-btn scans-action-export"
                            disabled={busy}
                            onClick={() => setDebitRow(row)}
                          >
                            Debit {row.debit_amount}
                          </button>
                        ) : row.debited ? (
                          <span className="mis-cab-meta">Completed</span>
                        ) : (
                          <span className="mis-cab-meta">{row.debit_amount} · To be verified</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePager
            page={pagination.page}
            pageSize={pagination.pageSize}
            total={pagination.total}
            onPageChange={pagination.setPage}
            className="mis-table-footer"
          />
        </div>
      )}

      <CabRequestModal
        record={replyRow ? { scanId: replyRow.scan_code, details: { name: replyRow.name }, row: replyRow } : null}
        onClose={() => setReplyRow(null)}
        onSend={sendReply}
        title="Reply to CAS"
        hint="Record or upload your inputs for the mentee."
        sendLabel="Send reply"
      />

      <ConfirmModal
        open={debitRow != null}
        title="Debit head office for this CAS?"
        subtitle={debitRow ? `Scan ${debitRow.scan_code} · ${debitRow.name || 'Client'} · ${debitRow.plan}` : undefined}
        confirmLabel="Confirm debit"
        busy={busy}
        onClose={() => setDebitRow(null)}
        onConfirm={() => void confirmDebit()}
      >
        {debitRow ? (
          <>
            <strong>{debitRow.debit_amount}</strong> will be debited from head office and credited to{' '}
            {isAdmin ? 'your ledger' : 'your My Wallet'}. The request then leaves this page.
          </>
        ) : null}
      </ConfirmModal>
    </section>
  );
}
