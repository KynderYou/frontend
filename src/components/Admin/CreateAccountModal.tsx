import { useState } from 'react';
import { ApiError, createAdminMember } from '../../api';
import type { AdminMemberApi } from '../../api/types';
import { ConfirmModal } from '../common/ConfirmModal';
import { FormSelect } from '../common/FormSelect';
import type { MentorOption } from './adminProfileForm';

// MiDNA 2.0 chart: the role sets the subscription.
const ROLES: { role: string; tier: string }[] = [
  { role: 'Counsellor', tier: 'Copper' },
  { role: 'Consultant', tier: 'Silver' },
  { role: 'Smart Life Coach', tier: 'Gold' },
  { role: 'Expert', tier: 'Diamond' },
  { role: 'Trainer', tier: 'Platinum' },
  { role: 'Mentor', tier: 'Radium' },
  { role: 'Admin', tier: 'Radium' },
  { role: 'Super Admin', tier: 'Radium' },
];
const NEEDS_MENTOR = new Set(['Counsellor', 'Consultant', 'Smart Life Coach', 'Expert']);
const EMPTY = { name: '', email: '', phone: '', password: '', role: '', mentorId: '' };

type CreateAccountModalProps = {
  open: boolean;
  mentors: MentorOption[];
  onClose: () => void;
  onCreated: (member: AdminMemberApi, message: string) => void;
};

/** Super Admin creates an account directly (no registration / approval step). */
export function CreateAccountModal({ open, mentors, onClose, onCreated }: CreateAccountModalProps) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    setForm(EMPTY);
    setError('');
    onClose();
  };

  const submit = async () => {
    const missing = [
      !form.name.trim() && 'name',
      !form.email.trim() && 'login email',
      !form.phone.trim() && 'mobile',
      form.password.length < 8 && 'a password of 8+ characters',
      !form.role && 'role',
      NEEDS_MENTOR.has(form.role) && !form.mentorId && 'trainer / mentor',
    ].filter(Boolean);
    if (missing.length) return setError(`Enter ${missing.join(', ')}.`);
    setBusy(true);
    setError('');
    try {
      const out = await createAdminMember({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        role: form.role,
        mentored_by_id: form.mentorId ? Number(form.mentorId) : null,
      });
      onCreated(out.member, out.message);
      setForm(EMPTY);
      onClose();
    } catch (err) {
      const detail = err instanceof ApiError ? (err.body as { detail?: unknown } | null)?.detail : null;
      setError(typeof detail === 'string' ? detail : 'Could not create the account.');
    } finally {
      setBusy(false);
    }
  };

  const input = (key: keyof typeof EMPTY, label: string, type = 'text', placeholder = '') => (
    <label className="form-field">
      <span className="form-label">
        {label}
        <span className="form-required" aria-hidden="true">*</span>
      </span>
      <input
        className="form-input"
        type={type}
        placeholder={placeholder}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        disabled={busy}
      />
    </label>
  );

  return (
    <ConfirmModal
      open={open}
      title="Create account"
      subtitle="The subscription and billing % follow the role."
      confirmLabel="Create account"
      busy={busy}
      onClose={close}
      onConfirm={() => void submit()}
    >
      <div className="modal-form-grid">
        {input('name', 'Name', 'text', 'Full name')}
        {input('email', 'Login email', 'email', 'Their own email')}
        {input('phone', 'Mobile', 'tel', '10-digit mobile')}
        {input('password', 'Password', 'password', 'At least 8 characters')}
        <FormSelect
          label="Role"
          required
          value={form.role}
          onChange={(role) => setForm((f) => ({ ...f, role }))}
          placeholder="Select role"
          options={ROLES.map((r) => ({ value: r.role, label: `${r.role} · ${r.tier}` }))}
          disabled={busy}
        />
        {NEEDS_MENTOR.has(form.role) ? (
          <FormSelect
            label="Trainer / Mentor"
            required
            value={form.mentorId}
            onChange={(mentorId) => setForm((f) => ({ ...f, mentorId }))}
            placeholder="Select trainer or mentor"
            options={mentors.filter((m) => m.role === 'Mentor').map((m) => ({ value: String(m.id), label: m.name }))}
            disabled={busy}
          />
        ) : null}
        {error ? <p className="form-field-error" role="alert" style={{ margin: 0 }}>{error}</p> : null}
      </div>
    </ConfirmModal>
  );
}
