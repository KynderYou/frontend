import { useState } from 'react';
import { ApiError, registerAccount } from '../../api';

const MAX_REPORT_BYTES = 10 * 1024 * 1024;

type RegisterFormProps = {
  onBack: () => void;
};

const FIELDS: { name: string; label: string; type?: string; required?: boolean; placeholder?: string; wide?: boolean }[] = [
  { name: 'first_name', label: 'First name', required: true },
  { name: 'last_name', label: 'Last name', required: true },
  { name: 'mobile', label: 'Mobile', type: 'tel', required: true, placeholder: '10-digit mobile' },
  { name: 'email', label: 'Email ID', type: 'email', required: true, placeholder: 'you@example.com' },
  { name: 'address', label: 'Address (for courier)', required: true, wide: true, placeholder: 'House no, street, area' },
  { name: 'city', label: 'City', required: true },
  { name: 'state', label: 'State', required: true },
  { name: 'pincode', label: 'Pincode', required: true, placeholder: '6-digit pincode' },
  { name: 'dob', label: 'Date of birth', type: 'date', required: true },
];

function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    const body = err.body as { detail?: unknown } | null;
    if (body && typeof body.detail === 'string') return body.detail;
    if (body && Array.isArray(body.detail)) return 'Check the highlighted details and try again.';
    return err.message;
  }
  return 'Unable to connect to the server. Please try again later.';
}

/** Self-registration: H.O approves it, then the member signs in with their own email. */
export function RegisterForm({ onBack }: RegisterFormProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<'registered' | 'already' | null>(null);
  const [report, setReport] = useState<File | null>(null);
  const [qualification, setQualification] = useState('');
  const [psychologist, setPsychologist] = useState<'yes' | 'no' | ''>('');

  const first = (values.first_name ?? '').trim();
  const last = (values.last_name ?? '').trim();


  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const missing = FIELDS.filter((f) => f.required && !(values[f.name] ?? '').trim()).map((f) => f.label);
    if (missing.length) {
      setError(`Enter ${missing.join(', ')}.`);
      return;
    }
    if (!/^\+?\d{10,15}$/.test((values.mobile ?? '').trim())) {
      setError('Enter a valid mobile number.');
      return;
    }
    if (!/^\d{6}$/.test((values.pincode ?? '').trim())) {
      setError('Enter a 6-digit pincode.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((values.email ?? '').trim())) {
      setError('Enter a valid email ID.');
      return;
    }
    if (!report) {
      setError('Upload your report.');
      return;
    }
    if (report.size > MAX_REPORT_BYTES) {
      setError('Report must be 10 MB or smaller.');
      return;
    }
    if (qualification.trim().length < 2) {
      setError('Enter your professional qualification.');
      return;
    }
    if (!psychologist) {
      setError('Tell us whether you are a psychologist.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await registerAccount({
        first_name: first,
        last_name: last,
        mobile: values.mobile.trim(),
        email: values.email.trim(),
        dob: values.dob,
        address: values.address.trim(),
        city: values.city.trim(),
        state: values.state.trim(),
        pincode: values.pincode.trim(),
        qualification: qualification.trim(),
        is_psychologist: psychologist === 'yes',
      }, report);
      setDone('registered');
    } catch (err) {
      const detail = err instanceof ApiError ? (err.body as { detail?: { code?: string } } | null)?.detail : null;
      if (detail && typeof detail === 'object' && detail.code === 'already_registered') setDone('already');
      else setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <div className="auth-form">
        <div className="auth-heading">
          <h1>{done === 'registered' ? 'Registration successful' : 'Already registered'}</h1>
        </div>
        <p className="auth-status-copy">
          {done === 'registered'
            ? 'Your registration is successful. We will contact you.'
            : 'You are already registered with this email or mobile number. Sign in, or contact H.O if you need help.'}
        </p>
        <button type="button" className="auth-submit" onClick={onBack}>
          Back to sign in
        </button>
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit} noValidate>
      <div className="auth-heading">
        <h1>Register</h1>
      </div>
      <div className="auth-register-grid">
        {FIELDS.map((field) => (
          <label key={field.name} className={`auth-field${field.wide ? ' auth-field-wide' : ''}`}>
            <span>
              {field.label}
              {field.required ? ' *' : ''}
            </span>
            <div className="auth-input-wrap">
              <input
                name={field.name}
                type={field.type ?? 'text'}
                placeholder={field.placeholder}
                value={values[field.name] ?? ''}
                onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                disabled={saving}
              />
            </div>
          </label>
        ))}
        <div className="auth-field auth-field-wide">
          <span>Your GBP Report *</span>
          <label className={`auth-file-pick${report ? ' has-file' : ''}`}>
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => setReport(e.target.files?.[0] ?? null)}
              disabled={saving}
            />
            <span className="auth-file-pick-name">{report ? report.name : 'Upload a PDF (max 10 MB)'}</span>
            <span className="auth-file-pick-action">{report ? 'Change' : 'Choose file'}</span>
          </label>
        </div>
        <label className="auth-field auth-field-wide">
          <span>Professional qualification *</span>
          <div className="auth-input-wrap">
            <input
              name="qualification"
              placeholder="e.g. M.Sc Psychology, Certified Counsellor"
              value={qualification}
              maxLength={200}
              onChange={(e) => setQualification(e.target.value)}
              disabled={saving}
            />
          </div>
        </label>
        <div className="auth-field auth-field-wide" role="radiogroup" aria-label="Are you a psychologist?">
          <span>Are you a psychologist? *</span>
          <div className="auth-choice-row">
            {(['yes', 'no'] as const).map((option) => (
              <label key={option} className={`auth-choice${psychologist === option ? ' is-selected' : ''}`}>
                <input
                  type="radio"
                  name="is_psychologist"
                  value={option}
                  checked={psychologist === option}
                  onChange={() => setPsychologist(option)}
                  disabled={saving}
                />
                {option === 'yes' ? 'Yes' : 'No'}
              </label>
            ))}
          </div>
        </div>
      </div>
      <p className="auth-status-copy">You will sign in with this email once H.O approves your registration.</p>
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="auth-submit" disabled={saving}>
        {saving ? 'Sending…' : 'Register'}
      </button>
      <button type="button" className="auth-text-button" onClick={onBack} disabled={saving}>
        Back to sign in
      </button>
    </form>
  );
}
