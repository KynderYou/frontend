import { useState } from 'react';
import { ApiError, changePassword } from '../../api';
import { BrandLogos } from '../common/BrandLogos';

type ForcePasswordChangeProps = {
  name: string;
  onDone: () => void;
  onLogout: () => void;
};

/** First sign-in with the default password: the member must choose their own before using the app. */
export function ForcePasswordChange({ name, onDone, onLogout }: ForcePasswordChangeProps) {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!current) {
      setError('Enter the password you just signed in with.');
      return;
    }
    if (password.length < 8) {
      setError('Use at least 8 characters for your new password.');
      return;
    }
    if (password !== confirm) {
      setError('The two new passwords do not match.');
      return;
    }
    if (password === current) {
      setError('Choose a password different from the one you were given.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await changePassword({ current_password: current, new_password: password });
      onDone();
    } catch (err) {
      const detail = err instanceof ApiError ? (err.body as { detail?: unknown } | null)?.detail : null;
      setError(typeof detail === 'string' ? detail : 'Unable to change your password. Please try again.');
      setSaving(false);
    }
  };

  const field = (label: string, value: string, set: (v: string) => void, autoComplete: string, placeholder?: string) => (
    <label className="auth-field">
      <span>{label}</span>
      <div className="auth-input-wrap">
        <input
          type="password"
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={(e) => set(e.target.value)}
          disabled={saving}
        />
      </div>
    </label>
  );

  return (
    <main className="auth-page">
      <section className="auth-card auth-card--compact" aria-label="Choose your password">
        <div className="auth-form-panel">
          <BrandLogos className="auth-logo" height={52} />
          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="auth-heading">
              <h1>Choose your password</h1>
            </div>
            <p className="auth-status-copy">
              Welcome{name ? `, ${name}` : ''}. You signed in with a password we gave you. Choose your own to continue.
            </p>
            {field('Current password', current, setCurrent, 'current-password', 'The password you just signed in with')}
            {field('New password', password, setPassword, 'new-password', 'At least 8 characters')}
            {field('Confirm new password', confirm, setConfirm, 'new-password')}
            {error ? (
              <p className="auth-error" role="alert">
                {error}
              </p>
            ) : null}
            <button type="submit" className="auth-submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save and continue'}
            </button>
            <button type="button" className="auth-text-button" onClick={onLogout} disabled={saving}>
              Log out
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
