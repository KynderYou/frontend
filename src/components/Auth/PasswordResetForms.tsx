import { useState } from 'react';
import { ApiError, requestPasswordReset, resetPassword } from '../../api';

function errorText(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const body = err.body as { detail?: unknown } | null;
    if (body && typeof body.detail === 'string') return body.detail;
  }
  return fallback;
}

/** Step 1: ask for the email; the reply is the same whether or not the account exists. */
export function ForgotPasswordForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter your member email.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      setSent((await requestPasswordReset(email.trim())).message);
    } catch (err) {
      setError(errorText(err, 'Unable to connect to the server. Please try again later.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="auth-form" onSubmit={handleSubmit} noValidate>
      <div className="auth-heading">
        <h1>Forgot password</h1>
      </div>
      {sent ? (
        <p className="auth-status-copy">{sent}</p>
      ) : (
        <>
          <p className="auth-status-copy">Enter your member email and we'll send a link to choose a new password.</p>
          <label className="auth-field">
            <span>Member email</span>
            <div className="auth-input-wrap">
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={saving}
              />
            </div>
          </label>
          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="auth-submit" disabled={saving}>
            {saving ? 'Sending…' : 'Send reset link'}
          </button>
        </>
      )}
      <button type="button" className="auth-text-button" onClick={onBack} disabled={saving}>
        Back to sign in
      </button>
    </form>
  );
}

/** Step 2: opened from the emailed link (#/reset-password?token=…). */
export function ResetPasswordForm({
  token,
  onDone,
  onBack,
}: {
  token: string;
  onDone: (message: string) => void;
  onBack: () => void;
}) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < 8) {
      setError('Use at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      onDone((await resetPassword(token, password)).message);
    } catch (err) {
      setError(errorText(err, 'Unable to connect to the server. Please try again later.'));
      setSaving(false);
    }
  };

  return (
    <form className="auth-form" onSubmit={handleSubmit} noValidate>
      <div className="auth-heading">
        <h1>Choose a new password</h1>
      </div>
      <label className="auth-field">
        <span>New password</span>
        <div className="auth-input-wrap">
          <input
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={saving}
          />
        </div>
      </label>
      <label className="auth-field">
        <span>Confirm new password</span>
        <div className="auth-input-wrap">
          <input
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            disabled={saving}
          />
        </div>
      </label>
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="auth-submit" disabled={saving}>
        {saving ? 'Saving…' : 'Save new password'}
      </button>
      <button type="button" className="auth-text-button" onClick={onBack} disabled={saving}>
        Back to sign in
      </button>
    </form>
  );
}
