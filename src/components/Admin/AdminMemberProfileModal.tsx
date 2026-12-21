import { useEffect, useRef, useState } from 'react';
import { registrationReportPath, updateAdminMemberMembership, updateAdminMemberStatus, updateAdminMemberVisibility, resendAdminMemberVerification, uploadMemberReport } from '../../api';
import { ProtectedFileButton } from '../common/ProtectedFileButton';
import type { AdminMemberApi } from '../../api/types';
import { colors, spacing } from '../../styles/theme';
import { useToast } from '../common/ToastProvider';
import { useCurrentMember } from '../Auth/MemberContext';
import { isAdminRole, isSuperAdminRole } from '../../utils/roles';
import { AdminMembershipBillingFields } from './AdminMembershipBillingFields';
import { AdminVisibilityAdminFields } from './AdminVisibilityAdminFields';
import {
  billingSlabError,
  editMembershipFormToPayload,
  memberDisplayRole,
  memberToEditForm,
  roleNeedsMentor,
  roleOptionsFor,
  visibilityFormToPayload,
  type AdminEditFormState,
  type MemberRole,
  type MentorOption,
  type RightsTierOption,
} from './adminProfileForm';

const theme = colors.light;

/** Registration details admins can edit (key = API field); `wide` spans two grid columns. */
const personalFields = [
  { key: 'name', label: 'Name', type: 'text', wide: true },
  { key: 'phone', label: 'Primary mobile', type: 'tel', wide: false },
  { key: 'personal_email', label: 'Personal email', type: 'email', wide: true },
  { key: 'dob', label: 'Date of birth', type: 'date', wide: false },
  { key: 'qualification', label: 'Qualification', type: 'text', wide: true },
  { key: 'address_line', label: 'Address', type: 'text', wide: true },
  { key: 'city', label: 'City', type: 'text', wide: false },
  { key: 'state', label: 'State', type: 'text', wide: false },
  { key: 'pincode', label: 'Pincode', type: 'text', wide: false },
] as const;
type PersonalKey = (typeof personalFields)[number]['key'];
type PersonalForm = Record<PersonalKey, string>;

function memberToPersonal(member: AdminMemberApi): PersonalForm {
  return Object.fromEntries(personalFields.map(({ key }) => [key, member[key] ?? ''])) as PersonalForm;
}

type AdminMemberProfileModalProps = {
  open: boolean;
  member: AdminMemberApi | null;
  mentors: MentorOption[];
  admins: MentorOption[];
  /** Every member, for the Intro by picker. */
  introOptions?: MentorOption[];
  rightsTiers?: RightsTierOption[];
  onClose: () => void;
  onSaved: (member: AdminMemberApi) => void;
};

export function AdminMemberProfileModal({
  open,
  member,
  mentors,
  admins,
  introOptions = [],
  rightsTiers = [],
  onClose,
  onSaved,
}: AdminMemberProfileModalProps) {
  const { showSuccess, showError } = useToast();
  const viewerRole = useCurrentMember()?.role;
  const viewerIsSuperAdmin = isSuperAdminRole(viewerRole);
  // Admins edit associates; only the Super Admin edits a Super Admin account.
  const canEdit = isAdminRole(viewerRole) && (viewerIsSuperAdmin || !isSuperAdminRole(member?.role));
  const [form, setForm] = useState<AdminEditFormState>(() =>
    member ? memberToEditForm(member) : memberToEditForm({} as AdminMemberApi),
  );
  const [personal, setPersonal] = useState<PersonalForm>(() => memberToPersonal(member ?? ({} as AdminMemberApi)));
  const [psychologist, setPsychologist] = useState<'' | 'yes' | 'no'>('');
  const [reportId, setReportId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const errorRef = useRef<HTMLParagraphElement>(null);
  // Save sits at the bottom of a long form: bring a validation error into view so Save never looks dead.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [error]);
  const [saving, setSaving] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (open && member) {
      setForm(memberToEditForm(member));
      setPersonal(memberToPersonal(member));
      setPsychologist(member.is_psychologist == null ? '' : member.is_psychologist ? 'yes' : 'no');
      setReportId(member.registration_report_id ?? null);
      setError('');
    }
  }, [open, member]);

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

  if (!open || !member) return null;

  // A report uploaded here is saved at once; tell the list even if they then cancel.
  const close = () => {
    if (reportId !== (member.registration_report_id ?? null)) onSaved({ ...member, registration_report_id: reportId });
    onClose();
  };

  const handleReportUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const result = await uploadMemberReport(member.id, file);
      setReportId(result.registration_report_id);
      showSuccess('Report uploaded.');
    } catch {
      const message = 'Unable to upload the report (PDF or photo, max 10 MB).';
      setError(message);
      showError(message);
    } finally {
      setUploading(false);
    }
  };

  const becomingMla = form.role === 'MLA' && memberDisplayRole(member) !== 'MLA';

  const handleResendVerification = async () => {
    setResending(true);
    setError('');
    try {
      const result = await resendAdminMemberVerification(member.id);
      showSuccess(result.message || 'Verification email sent.');
    } catch {
      const message = 'Unable to resend verification email.';
      setError(message);
      showError(message);
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (roleNeedsMentor(form.role) && !form.mentoredById) {
      setError(`Select a mentor for this ${form.role}.`);
      return;
    }
    if (becomingMla && !form.mlaType) {
      setError('Select the MLA type.');
      return;
    }
    const billingError = billingSlabError(form.billing);
    if (billingError) {
      setError(billingError);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateAdminMemberMembership(member.id, editMembershipFormToPayload(form));
      const visibilityResult = await updateAdminMemberVisibility(member.id, {
        ...visibilityFormToPayload(form),
        ...personal,
        dob: personal.dob || null,
        ...(psychologist ? { is_psychologist: psychologist === 'yes' } : {}),
      });
      // Single-member responses don't carry the registration report; keep the one we had.
      let saved = { ...visibilityResult.member, registration_report_id: reportId };
      if (form.status !== member.status) {
        const statusResult = await updateAdminMemberStatus(member.id, form.status);
        saved = { ...statusResult.member, registration_report_id: reportId };
      }
      onSaved(saved);
      onClose();
    } catch {
      setError('Unable to save admin profile fields.');
    } finally {
      setSaving(false);
    }
  };

  const renderPersonal = ({ key, label, type, wide }: (typeof personalFields)[number]) => (
    <label key={key} className={`form-field${wide ? ' admin-form-span-2' : ''}`}>
      <span className="form-label">{label}</span>
      <input
        className="form-input"
        type={type}
        value={personal[key]}
        required={key === 'name' || key === 'phone'}
        onChange={(e) => setPersonal((current) => ({ ...current, [key]: e.target.value }))}
      />
    </label>
  );

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal-panel admin-profile-modal" role="dialog" aria-modal="true" aria-label="Edit admin profile fields">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{canEdit ? 'Edit associate' : 'Associate details'}</h2>
            <p className="modal-subtitle">
              {member.name}
            </p>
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
              <p ref={errorRef} role="alert" style={{ color: theme.error, fontSize: 13, marginBottom: spacing[3] }}>
                {error}
              </p>
            ) : null}
            <fieldset disabled={!canEdit} style={{ border: 'none', padding: 0, margin: 0, minWidth: 0 }}>
            <div className="admin-form-section admin-form-section--flush">
              <h3 className="admin-form-section-title">Account</h3>
              <p className="admin-form-section-sub">
                Signs in as {member.email} · created {member.created_at}
                {member.last_modified_by ? ` · last modified by ${member.last_modified_by}, ${member.last_modified_at}` : ''}
              </p>
              <div className="admin-create-grid">
                {personalFields.slice(0, 4).map(renderPersonal)}
                <label className="form-field">
                  <span className="form-label">Date of joining</span>
                  <input className="form-input" type="date" value={form.doj} onChange={(e) => setForm((c) => ({ ...c, doj: e.target.value }))} />
                </label>
                <label className="form-field">
                  <span className="form-label">Subscription expiry</span>
                  <input
                    className="form-input"
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) => setForm((c) => ({ ...c, expiryDate: e.target.value }))}
                  />
                </label>
                {personalFields.slice(4).map(renderPersonal)}
                <label className="form-field">
                  <span className="form-label">Psychologist</span>
                  <div className="form-select-wrap">
                    <select
                      className="form-input form-select"
                      value={psychologist}
                      onChange={(e) => setPsychologist(e.target.value as '' | 'yes' | 'no')}
                    >
                      {psychologist === '' ? <option value="">Not answered</option> : null}
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  </div>
                </label>
                <div className="form-field admin-form-span-2">
                  <span className="form-label">GBP Report{form.uid ? ` · UID ${form.uid}` : ''}</span>
                  <div className="admin-report-actions">
                    {reportId ? (
                      <ProtectedFileButton
                        path={registrationReportPath(reportId)}
                        label={form.uid ? `View ${form.uid}` : 'GBP Report'}
                        className="btn-pill-secondary"
                      />
                    ) : (
                      <span className="admin-report-empty">No report yet</span>
                    )}
                    <label className={`btn-pill-secondary admin-report-upload${uploading ? ' is-busy' : ''}`}>
                      <input
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        disabled={uploading}
                        onChange={(e) => {
                          void handleReportUpload(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      {uploading ? 'Uploading…' : reportId ? 'Replace PDF' : 'Upload PDF'}
                    </label>
                  </div>
                </div>
              </div>
            </div>
            </fieldset>
            {/* Associate Master: admins view, only Super Admin edits (the API enforces this too). */}
            <fieldset disabled={!canEdit} style={{ border: 'none', padding: 0, margin: 0, minWidth: 0 }}>
            <div className="admin-form-section">
              <h3 className="admin-form-section-title">Role &amp; status</h3>
              <p className="admin-form-section-sub">Suspended and disabled members cannot sign in</p>
              <div className="admin-create-grid">
                <label className="form-field">
                  <span className="form-label">Role</span>
                  <div className="form-select-wrap">
                    <select
                      className="form-input form-select"
                      value={form.role}
                      onChange={(e) =>
                        setForm((current) => ({ ...current, role: e.target.value as MemberRole }))
                      }
                    >
                      {roleOptionsFor(viewerIsSuperAdmin, member?.role).map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
                <label className="form-field">
                  <span className="form-label">Sign-in status</span>
                  <div className="form-select-wrap">
                    <select
                      className="form-input form-select"
                      value={form.status}
                      onChange={(e) =>
                        setForm((current) => ({
                          ...current,
                          status: e.target.value as AdminEditFormState['status'],
                        }))
                      }
                    >
                      <option value="Active">Active</option>
                      <option value="Suspended">Suspended</option>
                      <option value="Invited">Invited</option>
                      <option value="Disabled">Disabled</option>
                    </select>
                  </div>
                </label>
                {member.status === 'Invited' ? (
                  <button
                    type="button"
                    className="btn-pill-secondary admin-status-resend admin-form-span-2"
                    onClick={handleResendVerification}
                    disabled={resending || saving}
                  >
                    {resending ? 'Sending…' : 'Resend verification email'}
                  </button>
                ) : null}
              </div>
            </div>
            <AdminMembershipBillingFields
              form={form}
              mentors={mentors.filter((mentor) => mentor.id !== String(member?.id))}
              onChange={(next) => setForm((current) => ({ ...current, ...next }))}
              rightsTiers={rightsTiers}
              mentorRequired={roleNeedsMentor(form.role)}
              mlaMode={form.role === 'MLA'}
              mentorMode={form.role === 'Mentor'}
              mlaTypeRequired={becomingMla}
              hideDates
            />
            <div className="admin-form-section">
              <h3 className="admin-form-section-title">Referral</h3>
              <p className="admin-form-section-sub">Who introduced this member</p>
              <div className="admin-create-grid">
              <label className="form-field">
                <span className="form-label">Intro by</span>
                <div className="form-select-wrap">
                  <select
                    className="form-input form-select"
                    value={form.introById}
                    onChange={(e) => setForm((current) => ({ ...current, introById: e.target.value }))}
                  >
                    <option value="">None</option>
                    {introOptions
                      .filter((option) => option.id !== String(member?.id))
                      .map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name} · {option.role}
                        </option>
                      ))}
                  </select>
                </div>
              </label>
              </div>
            </div>
            <AdminVisibilityAdminFields
              form={form}
              onChange={(next) => setForm((current) => ({ ...current, ...next }))}
              admins={admins}
              hideAssignedAdmin={form.role === 'Admin' || form.role === 'Super Admin'}
            />
            </fieldset>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-pill-secondary" onClick={close} disabled={saving || uploading}>
              {canEdit ? 'Cancel' : 'Close'}
            </button>
            {canEdit ? (
              <button type="submit" className="btn-pill-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save admin fields'}
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
