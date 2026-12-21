import { useState } from 'react';
import type { HoScanRecord } from './hoScanApiMapper';

// ponytail: same list as the uploader's report types; the backend checks it against the uploader's tier.
const REPORT_PRICES = [2000, 2500, 3000, 4000, 5000];

type Props = {
  row: HoScanRecord;
  busy: boolean;
  onAccept: (fields: { name?: string; mrp?: string }) => void;
  onReject: (reason: string) => void;
  onClose: () => void;
};

function priceOf(cost: string): number | null {
  const amount = Math.round(Number(cost.replace(/[^\d.]/g, '')));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

/** Process list Edit: fix a wrong name or report type (Accept), or send bad prints back to the uploader (Reject). */
export function HoEditScanModal({ row, busy, onAccept, onReject, onClose }: Props) {
  const currentPrice = priceOf(row.cost);
  const [name, setName] = useState(row.name);
  const [price, setPrice] = useState(currentPrice ? String(currentPrice) : '');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');

  const prices = currentPrice && !REPORT_PRICES.includes(currentPrice) ? [currentPrice, ...REPORT_PRICES] : REPORT_PRICES;

  const accept = () => {
    const fields: { name?: string; mrp?: string } = {};
    if (name.trim() !== row.name) fields.name = name.trim();
    if (price && Number(price) !== currentPrice) fields.mrp = rupees(Number(price));
    onAccept(fields);
  };

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="ho-edit-scan-title" style={{ maxWidth: 460 }}>
        <div className="modal-header">
          <div>
            <h2 id="ho-edit-scan-title" className="modal-title">
              {rejecting ? 'Reject this scan?' : 'Edit data'}
            </h2>
            <p className="modal-subtitle">
              Scan {row.scanId} · {row.scanBy}
            </p>
          </div>
        </div>
        <div className="modal-body">
          {rejecting ? (
            <>
              <p className="reports-delete-warning">
                The scan leaves Process Scan and goes back to the uploader as “Rejected by H.O” to fix (for example,
                rescan unacceptable fingerprints) and export again.
              </p>
              <label className="form-field">
                <span className="form-label">Reason (sent to the uploader)</span>
                <textarea
                  className="form-input"
                  rows={3}
                  maxLength={500}
                  placeholder="e.g. Fingerprint quality is not acceptable, please rescan"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <label className="form-field">
                <span className="form-label">Name</span>
                <input className="form-input" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="form-field">
                <span className="form-label">Report type</span>
                <div className="form-select-wrap">
                  <select className="form-input form-select" value={price} onChange={(e) => setPrice(e.target.value)}>
                    {price === '' ? <option value="">Select</option> : null}
                    {prices.map((amount) => (
                      <option key={amount} value={amount}>
                        {rupees(amount)}
                      </option>
                    ))}
                  </select>
                </div>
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
                Reject scan
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn-pill-secondary" disabled={busy} onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                className="scans-action-btn scans-action-danger"
                disabled={busy}
                onClick={() => setRejecting(true)}
              >
                Reject
              </button>
              <button
                type="button"
                className="btn-pill-primary"
                disabled={busy || !name.trim()}
                onClick={accept}
              >
                {busy ? 'Saving…' : 'Accept'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
