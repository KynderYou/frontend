import { useEffect, useState } from 'react';
import type { ReportRecord } from './reportTypes';
import { whatsappUrl } from '../../utils/whatsapp';

type ClientPhoneModalProps = {
  record: ReportRecord | null;
  onClose: () => void;
  onSave: (record: ReportRecord, phone: string) => Promise<void>;
};

const PHONE_PATTERN = /^\+?\d{10,15}$/;

/** X reports need the client's mobile number before they can be downloaded. */
export function ClientPhoneModal({ record, onClose, onSave }: ClientPhoneModalProps) {
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!record) return;
    setPhone('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [record, onClose]);

  if (!record) return null;

  const valid = PHONE_PATTERN.test(phone.trim());
  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      await onSave(record, phone.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel reports-delete-modal" role="dialog" aria-modal="true" aria-labelledby="client-phone-title">
        <div className="modal-header">
          <div>
            <h2 id="client-phone-title" className="modal-title">
              Client mobile number
            </h2>
            <p className="modal-subtitle">
              Scan {record.scanId} · {record.details.name || 'Client'}
            </p>
          </div>
        </div>
        <div className="modal-body">
          <label className="form-field">
            <span className="form-label">
              This is an X report. Enter the client's mobile number to download it.
              <span className="form-required" aria-hidden="true">*</span>
            </span>
            <input
              className="form-input"
              type="tel"
              autoFocus
              placeholder="Client's mobile number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void save();
              }}
            />
          </label>
          {valid ? (
            <a href={whatsappUrl(phone)} target="_blank" rel="noreferrer" className="auth-text-button" style={{ display: 'inline-block', marginTop: 8 }}>
              Check this number on WhatsApp
            </a>
          ) : null}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-pill-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="btn-pill-primary" onClick={() => void save()} disabled={!valid || saving}>
            {saving ? 'Saving…' : 'Save & download'}
          </button>
        </div>
      </div>
    </div>
  );
}
