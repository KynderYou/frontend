import { useEffect, useRef, useState } from 'react';
import {
  getMyProfile,
  registrationReportPath,
  updateMyProfile,
  uploadCertification,
  uploadMyGbpReport,
  uploadPaymentQr,
} from '../../api';
import { AuthImage } from '../common/AuthImage';
import { ProtectedFileButton } from '../common/ProtectedFileButton';
import { isAdminRole } from '../../utils/roles';
import type { MemberProfile } from '../../api';
import { colors, radius, shadow, spacing } from '../../styles/theme';

const theme = colors.light;

type EditProfileModalProps = {
  open: boolean;
  profile: MemberProfile;
  onClose: () => void;
  onSaved: (profile: MemberProfile) => void;
};

type FormState = {
  name: string;
  mobileAccounts: string;
  mobileCounselling: string;
  city: string;
  state: string;
  pincode: string;
  address: string;
  uid: string;
  mailId: string;
  nurturingServices: string;
  availability: string;
  gpayDetails: string;
};

const availabilityOptions = ['Full Time', 'Part Time', 'Free Time'] as const;

const stateOptions = [
  'Tamil Nadu',
  'Kerala',
  'Karnataka',
  'Andhra Pradesh',
  'Telangana',
  'Maharashtra',
  'Delhi',
];

type FieldKey = keyof Omit<FormState, 'nurturingServices' | 'gpayDetails'>;

const textFields: { key: FieldKey; label: string; type?: string; readOnly?: boolean }[] = [
  { key: 'name', label: 'Name' },
  { key: 'mobileAccounts', label: 'Primary mobile (printed on reports)', type: 'tel' },
  { key: 'mobileCounselling', label: 'Alternative mobile', type: 'tel' },
  { key: 'city', label: 'City' },
  { key: 'pincode', label: 'Pincode' },
  { key: 'address', label: 'Address' },
  { key: 'uid', label: 'UID' },
  // The login email is fixed (password resets go there); shown for reference only.
  { key: 'mailId', label: 'Login email', type: 'email', readOnly: true },
];

function profileToForm(profile: MemberProfile): FormState {
  return {
    name: profile.name,
    mobileAccounts: profile.mobile_1,
    mobileCounselling: profile.mobile_2,
    city: profile.city,
    state: profile.state,
    pincode: profile.pincode,
    address: profile.address,
    uid: profile.uid,
    mailId: profile.mail_id,
    nurturingServices: profile.services,
    availability: profile.availability,
    gpayDetails: profile.gpay_details ?? '',
  };
}

export function EditProfileModal({ open, profile, onClose, onSaved }: EditProfileModalProps) {
  const [form, setForm] = useState<FormState>(() => profileToForm(profile));
  const [certFile, setCertFile] = useState<File | null>(null);
  const [certPreview, setCertPreview] = useState<string | null>(null);
  const [certName, setCertName] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const certInputRef = useRef<HTMLInputElement>(null);
  // GBP Report and payment QR upload straight away (like Associate Master), not on Save.
  const [reportId, setReportId] = useState<number | null>(profile.registration_report_id ?? null);
  const [qrUrl, setQrUrl] = useState<string | null>(profile.payment_qr_url ?? null);
  const [uploading, setUploading] = useState<'report' | 'qr' | null>(null);
  const [filesChanged, setFilesChanged] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(profileToForm(profile));
      setReportId(profile.registration_report_id ?? null);
      setQrUrl(profile.payment_qr_url ?? null);
      setFilesChanged(false);
      setError('');
    }
  }, [open, profile]);

  const close = () => {
    // Uploads already saved: refresh the page's profile even when the form is cancelled.
    if (filesChanged) void getMyProfile().then(onSaved).catch(() => undefined);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  useEffect(() => {
    if (open) return;
    setCertPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setCertName(null);
    setCertFile(null);
  }, [open]);

  if (!open) return null;

  const handleReportUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading('report');
    setError('');
    try {
      const result = await uploadMyGbpReport(file);
      setReportId(result.registration_report_id);
      setFilesChanged(true);
    } catch {
      setError('Unable to upload the GBP Report (PDF or photo, max 10 MB).');
    } finally {
      setUploading(null);
    }
  };

  const handleQrUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading('qr');
    setError('');
    try {
      const updated = await uploadPaymentQr(file);
      setQrUrl(updated.payment_qr_url ?? null);
      setFilesChanged(true);
    } catch {
      setError('Unable to upload the QR (JPG, PNG or WebP, max 5 MB).');
    } finally {
      setUploading(null);
    }
  };

  const update = (key: keyof FormState) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
  };

  const handleCertChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCertFile(file);
    setCertPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setCertName(file.name);
    e.target.value = '';
  };

  const clearCert = () => {
    setCertFile(null);
    setCertPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setCertName(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const updated = await updateMyProfile({
        name: form.name,
        mail_id: form.mailId,
        mobile_1: form.mobileAccounts,
        mobile_2: form.mobileCounselling,
        city: form.city,
        state: form.state,
        pincode: form.pincode,
        address: form.address,
        uid: form.uid,
        services: form.nurturingServices,
        availability: form.availability,
        ...(isAdminRole(profile.role) ? { gpay_details: form.gpayDetails } : {}),
      });
      if (certFile) {
        await uploadCertification(certFile);
      }
      onSaved(updated);
      onClose();
    } catch {
      setError('Unable to save profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal-panel" role="dialog" aria-modal="true" aria-label="Edit your profile">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Edit your profile</h2>
            <p className="modal-subtitle">Update your contact details and add certifications.</p>
          </div>
          <button type="button" className="btn-icon" aria-label="Close" onClick={close}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error ? (
              <p role="alert" style={{ color: theme.error, fontSize: 13, marginBottom: spacing[3] }}>
                {error}
              </p>
            ) : null}
            <div className="form-grid">
              {textFields.map((field) => (
                <label key={field.key} className="form-field">
                  <span className="form-label">{field.label}</span>
                  <input
                    type={field.type ?? 'text'}
                    className="form-input"
                    value={form[field.key]}
                    onChange={update(field.key)}
                    readOnly={field.readOnly}
                    disabled={field.readOnly}
                    title={field.readOnly ? "The login email can't be changed" : undefined}
                  />
                </label>
              ))}

              <label className="form-field">
                <span className="form-label">State</span>
                <div className="form-select-wrap">
                  <select className="form-input form-select" value={form.state} onChange={update('state')}>
                    {stateOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <svg
                    className="form-select-chevron"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </div>
              </label>
            </div>

            <label className="form-field" style={{ marginTop: 18 }}>
              <span className="form-label">My Bio</span>
              <textarea
                className="form-input form-textarea"
                rows={3}
                value={form.nurturingServices}
                onChange={update('nurturingServices')}
              />
            </label>

            <label className="form-field" style={{ marginTop: 18 }}>
              <span className="form-label">Availability</span>
              <div className="form-select-wrap">
                <select className="form-input form-select" value={form.availability} onChange={update('availability')}>
                  <option value="">Select availability</option>
                  {availabilityOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            </label>

            {isAdminRole(profile.role) ? (
              <label className="form-field" style={{ marginTop: 18 }}>
                <span className="form-label">Bank/UPI details (shown to your members in Top up)</span>
                <textarea
                  className="form-input form-textarea"
                  rows={3}
                  placeholder={'Bank account and IFSC, or UPI ID, and account name'}
                  value={form.gpayDetails}
                  onChange={update('gpayDetails')}
                />
              </label>
            ) : null}

            {isAdminRole(profile.role) ? (
              <div className="form-field" style={{ marginTop: 18 }}>
                <span className="form-label">Payment QR (shown to your members in Top up)</span>
                <div className="admin-report-actions">
                  {qrUrl ? (
                    <AuthImage
                      path={qrUrl}
                      alt="Your payment QR"
                      style={{ width: 88, height: 88, objectFit: 'contain', borderRadius: radius.md, background: '#fff', border: `1px solid ${theme.divider}` }}
                    />
                  ) : (
                    <span className="admin-report-empty">No QR yet</span>
                  )}
                  <label className={`btn-pill-secondary admin-report-upload${uploading === 'qr' ? ' is-busy' : ''}`}>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploading !== null}
                      onChange={(e) => {
                        void handleQrUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    {uploading === 'qr' ? 'Uploading…' : qrUrl ? 'Replace QR' : 'Upload QR'}
                  </label>
                </div>
              </div>
            ) : null}

            <div className="form-field" style={{ marginTop: 18 }}>
              <span className="form-label">GBP Report</span>
              <div className="admin-report-actions">
                {reportId ? (
                  <ProtectedFileButton path={registrationReportPath(reportId)} className="btn-pill-secondary" />
                ) : (
                  <span className="admin-report-empty">No report yet</span>
                )}
                <label className={`btn-pill-secondary admin-report-upload${uploading === 'report' ? ' is-busy' : ''}`}>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    disabled={uploading !== null}
                    onChange={(e) => {
                      void handleReportUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  {uploading === 'report' ? 'Uploading…' : reportId ? 'Replace PDF' : 'Upload PDF'}
                </label>
              </div>
            </div>

            <div className="form-field" style={{ marginTop: 18 }}>
              <span className="form-label">Certification</span>
              <input
                ref={certInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={handleCertChange}
                style={{ display: 'none' }}
              />

              {certPreview ? (
                <div
                  style={{
                    borderRadius: radius.lg,
                    overflow: 'hidden',
                    background: theme['bg-muted'],
                    boxShadow: shadow.float,
                  }}
                >
                  <img
                    src={certPreview}
                    alt="Certification preview"
                    style={{ width: '100%', maxHeight: 180, objectFit: 'cover', display: 'block' }}
                  />
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '12px 14px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: 13,
                        color: theme['text-secondary'],
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {certName}
                    </span>
                    <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn-pill-secondary"
                        style={{ height: 32, fontSize: 12, padding: '0 12px' }}
                        onClick={() => certInputRef.current?.click()}
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        className="btn-pill-secondary"
                        style={{ height: 32, fontSize: 12, padding: '0 12px', color: theme.error }}
                        onClick={clearCert}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-pill-secondary"
                  onClick={() => certInputRef.current?.click()}
                  style={{ alignSelf: 'flex-start', height: 40 }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 16V4" />
                    <path d="m6 10 6-6 6 6" />
                    <path d="M4 20h16" />
                  </svg>
                  Add certification
                </button>
              )}
              <span style={{ fontSize: 14, color: theme['text-muted'], marginTop: spacing[1] }}>
                PNG, JPG, WebP, or PDF
              </span>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-pill-secondary" onClick={close} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn-pill-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Submit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
