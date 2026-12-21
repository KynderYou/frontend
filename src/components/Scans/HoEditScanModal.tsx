import { useEffect, useState } from 'react';
import { getHoScanEdit, isApiError } from '../../api';
import type { HoScanEditApi, MlaScanUpdatePayload } from '../../api/types';
import type { HoScanRecord } from './hoScanApiMapper';
import type { ScanDetails } from './scanTypes';
import { ScanDetailsFields } from './ScanDetailsFields';
import { normalizeClientType, scanDetailsComplete } from './scanDetails';

type Props = {
  row: HoScanRecord;
  busy: boolean;
  onAccept: (changes: { details?: MlaScanUpdatePayload; cw?: boolean }) => void;
  onReject: (reason: string) => void;
  onClose: () => void;
};

function toDetails(data: HoScanEditApi): ScanDetails {
  return {
    clientType: normalizeClientType(data.client_type),
    referredBy: data.referred_by,
    referrerId: data.referrer_id,
    name: data.name,
    age: data.age,
    phone: '',
    // ponytail: older rows stored M / F
    gender: ({ M: 'Male', F: 'Female' } as Record<string, string>)[data.gender] ?? data.gender,
    mrp: data.mrp,
    hidePrice: data.hide_price,
  };
}

/** Only what H.O changed, so untouched fields are never re-checked against the uploader's current options. */
function changedDetails(before: ScanDetails, after: ScanDetails): MlaScanUpdatePayload {
  const changes: MlaScanUpdatePayload = {};
  if (after.name.trim() !== before.name) changes.name = after.name.trim();
  if (after.age.trim() !== before.age) changes.age = after.age.trim();
  if (after.gender !== before.gender) changes.gender = after.gender;
  if (after.mrp !== before.mrp) changes.mrp = after.mrp;
  if (Boolean(after.hidePrice) !== Boolean(before.hidePrice)) changes.hide_price = Boolean(after.hidePrice);
  if (after.referredBy !== before.referredBy || (after.referrerId ?? null) !== (before.referrerId ?? null)) {
    changes.referred_by = after.referredBy;
    changes.referrer_id = after.referrerId ?? null;
  }
  return changes;
}

/** Process list → Client Data → Edit: fix the upload details (Accept), or send the scan back to the uploader (Reject). */
export function HoEditScanModal({ row, busy, onAccept, onReject, onClose }: Props) {
  const [data, setData] = useState<HoScanEditApi | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<ScanDetails | null>(null);
  const [cw, setCw] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    let cancelled = false;
    getHoScanEdit(row.numericId)
      .then((loaded) => {
        if (cancelled) return;
        setData(loaded);
        setForm(toDetails(loaded));
        setCw(loaded.cw);
      })
      .catch((err) => {
        if (cancelled) return;
        const detail = isApiError(err) ? (err.body as { detail?: unknown } | null)?.detail : null;
        setLoadError(typeof detail === 'string' && detail ? detail : 'Could not load the scan details.');
      });
    return () => {
      cancelled = true;
    };
  }, [row.numericId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const canAccept = Boolean(form && scanDetailsComplete(form)) && !busy;

  const accept = () => {
    if (!data || !form) return;
    const details = changedDetails(toDetails(data), form);
    onAccept({
      details: Object.keys(details).length ? details : undefined,
      cw: cw !== data.cw ? cw : undefined,
    });
  };

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="ho-edit-scan-title">
        <div className="modal-header">
          <div>
            <h2 id="ho-edit-scan-title" className="modal-title">
              {rejecting ? 'Reject this scan?' : 'Edit client data'}
            </h2>
            <p className="modal-subtitle">
              Scan {row.scanId} · Scan by {row.scanBy}
            </p>
          </div>
          <button type="button" className="btn-icon" aria-label="Close" onClick={onClose} disabled={busy}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="modal-body">
          {rejecting ? (
            <>
              <p className="reports-delete-warning">
                The scan leaves Process Scan and goes back to {row.scanBy} as “Rejected by H.O” to fix (for example,
                rescan unacceptable fingerprints) and export again.
              </p>
              <label className="form-field" style={{ marginTop: 16 }}>
                <span className="form-label">Reason (sent to the uploader)</span>
                <textarea
                  className="form-input"
                  rows={3}
                  maxLength={500}
                  placeholder="e.g. Fingerprint quality is not acceptable, please rescan"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  autoFocus
                />
              </label>
            </>
          ) : loadError ? (
            <p role="alert" className="reports-delete-warning">
              {loadError}
            </p>
          ) : !data || !form ? (
            <p className="modal-subtitle">Loading scan details…</p>
          ) : (
            <>
              <ScanDetailsFields
                scanId={data.scan_code}
                hideScanId
                value={form}
                onChange={setForm}
                referralOptions={data.referral_options}
                hideReferredBy={data.hide_referred_by}
                pricing={{ prices: data.report_prices, typed: data.report_price_typed, canHidePrice: data.can_hide_price }}
                disabled={busy}
              >
                <label className="form-field">
                  <span className="form-label">Type</span>
                  <input className="form-input" type="text" value={form.clientType} readOnly disabled />
                </label>
              </ScanDetailsFields>
              <label className="form-check" style={{ marginTop: 8 }}>
                <input type="checkbox" checked={cw} onChange={(e) => setCw(e.target.checked)} disabled={busy} />
                CW · customer waiting, process first
              </label>
            </>
          )}
        </div>

        <div className="modal-footer">
          {rejecting ? (
            <>
              <button type="button" className="btn-pill-secondary" disabled={busy} onClick={() => setRejecting(false)}>
                Go back
              </button>
              <button
                type="button"
                className="btn-pill-primary reports-delete-confirm"
                disabled={busy}
                onClick={() => onReject(reason.trim())}
              >
                {busy ? 'Rejecting…' : 'Reject scan'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn-pill-secondary ho-edit-reject"
                disabled={busy || !data}
                onClick={() => {
                  setReason('');
                  setRejecting(true);
                }}
              >
                Reject
              </button>
              <button type="button" className="btn-pill-secondary" disabled={busy} onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="btn-pill-primary" disabled={!canAccept} onClick={accept}>
                {busy ? 'Saving…' : 'Accept'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
