import { useState } from 'react';
import { ScanImagesModal } from './ScanImagesModal';
import type { ScanRecord } from './scanTypes';

type VerifyScanModalProps = {
  record: ScanRecord | null;
  onClose: () => void;
  onConfirm: (record: ScanRecord) => Promise<void>;
};

/** Opened from the Status chip: the uploader must open every fingerprint before verifying. */
export function VerifyScanModal({ record, onClose, onConfirm }: VerifyScanModalProps) {
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const clientName = record?.details.name || 'this client';

  const close = () => {
    if (submitting) return;
    setAgreed(false);
    onClose();
  };

  const confirm = async () => {
    if (!record) return;
    setSubmitting(true);
    try {
      await onConfirm(record);
      setAgreed(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScanImagesModal
      open={Boolean(record)}
      record={record}
      onClose={close}
      title="Verify scan"
      hideConsent
      footer={(unviewed) => (
        <div className="modal-footer process-scan-footer" style={{ flexWrap: 'wrap' }}>
          {unviewed.length > 0 ? (
            <p className="scan-images-footnote" style={{ margin: 0, flex: '1 1 320px' }}>
              Open every fingerprint to verify · still to view: {unviewed.join(', ')}
            </p>
          ) : (
            <label className="qc-consent-agree" style={{ flex: '1 1 320px' }}>
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} disabled={submitting} />
              <span>I have checked the fingerprints. They are legible and belong to {clientName}.</span>
            </label>
          )}
          <button type="button" className="btn-pill-secondary" onClick={close} disabled={submitting}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-pill-primary"
            onClick={() => void confirm()}
            disabled={unviewed.length > 0 || !agreed || submitting}
          >
            {submitting ? 'Verifying…' : 'Verify'}
          </button>
        </div>
      )}
    />
  );
}
