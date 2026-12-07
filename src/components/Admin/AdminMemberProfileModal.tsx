import { useEffect, useState } from 'react';
import { updateAdminMemberMembership, updateAdminMemberStatus, updateAdminMemberVisibility, resendAdminMemberVerification } from '../../api';
import type { AdminMemberApi } from '../../api/types';
import { colors, spacing } from '../../styles/theme';
import { useToast } from '../common/ToastProvider';
import { useCurrentMember } from '../Auth/MemberContext';
import { isSuperAdminRole } from '../../utils/roles';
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

type AdminMemberProfileModalProps = {
  open: boolean;
  member: AdminMemberApi | null;
  mentors: MentorOption[];
  admins: MentorOption[];
  rightsTiers?: RightsTierOption[];
  onClose: () => void;
  onSaved: (member: AdminMemberApi) => void;
};

export function AdminMemberProfileModal({
  open,
  member,
  mentors,
  admins,
  rightsTiers = [],
  onClose,
  onSaved,
}: AdminMemberProfileModalProps) {
  const { showSuccess, showError } = useToast();
  const viewerIsSuperAdmin = isSuperAdminRole(useCurrentMember()?.role);
  const [form, setForm] = useState<AdminEditFormState>(() =>
    member ? memberToEditForm(member) : memberToEditForm({} as AdminMemberApi),
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (open && member) {
      setForm(memberToEditForm(member));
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
      const visibilityResult = await updateAdminMemberVisibility(member.id, visibilityFormToPayload(form));
      let saved = visibilityResult.member;
      if (form.status !== member.status) {
        const statusResult = await updateAdminMemberStatus(member.id, form.status);
        saved = statusResult.member;
      }
      onSaved(saved);
      onClose();
    } catch {
      setError('Unable to save admin profile fields.');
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
      <div className="modal-panel admin-profile-modal" role="dialog" aria-modal="true" aria-label="Edit admin profile fields">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{viewerIsSuperAdmin ? 'Admin profile fields' : 'Associate details'}</h2>
            <p className="modal-subtitle">
              {member.name} · {viewerIsSuperAdmin ? 'membership, mentorship, visibility' : 'view only · Super Admin edits'}
            </p>
          </div>
          <button type="button" className="btn-icon" aria-label="Close" onClick={onClose}>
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
            <div className="admin-form-section admin-form-section--flush">
              <h3 className="admin-form-section-title">Account</h3>
              <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: `${spacing[1]} ${spacing[4]}`, margin: 0, fontSize: 14 }}>
                <dt>Name</dt>
                <dd style={{ margin: 0 }}>{member.name}</dd>
                <dt>Email</dt>
                <dd style={{ margin: 0 }}>{member.email}</dd>
                <dt>Mobile</dt>
                <dd style={{ margin: 0 }}>{member.phone || '-'}</dd>
                <dt>Created</dt>
                <dd style={{ margin: 0 }}>{member.created_at}</dd>
              </dl>
            </div>
            {/* Associate Master: admins view, only Super Admin edits (the API enforces this too). */}
            <fieldset disabled={!viewerIsSuperAdmin} style={{ border: 'none', padding: 0, margin: 0, minWidth: 0 }}>
            <div className="admin-form-section">
              <h3 className="admin-form-section-title">Role &amp; status</h3>
              <div className="admin-status-row">
                <label className="form-field admin-status-field">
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
                <label className="form-field admin-status-field">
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
                    className="btn-pill-secondary admin-status-resend"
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
              mentors={roleNeedsMentor(form.role) ? mentors.filter((mentor) => mentor.role === 'Mentor') : mentors}
              onChange={(next) => setForm((current) => ({ ...current, ...next }))}
              rightsTiers={rightsTiers}
              mentorRequired={roleNeedsMentor(form.role)}
              mlaMode={form.role === 'MLA'}
              mlaTypeRequired={becomingMla}
            />
            <AdminVisibilityAdminFields
              form={form}
              onChange={(next) => setForm((current) => ({ ...current, ...next }))}
              admins={admins}
              hideAssignedAdmin={form.role === 'Admin' || form.role === 'Super Admin'}
            />
            </fieldset>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-pill-secondary" onClick={onClose} disabled={saving}>
              {viewerIsSuperAdmin ? 'Cancel' : 'Close'}
            </button>
            {viewerIsSuperAdmin ? (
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
