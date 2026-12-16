import { useState } from 'react';
import { ApiError, activateLogin, login, resendVerification } from '../../api';
import type { LoginGate, LoginResponse, Member } from '../../api';
import { BrandLogos } from '../common/BrandLogos';
import { RegisterForm } from './RegisterForm';
import { ForgotPasswordForm, ResetPasswordForm } from './PasswordResetForms';
import { parseLoginGateDetail } from '../../utils/loginGates';

type AuthPageProps = {
  onAuthenticated: (member: Member, gates?: LoginGate[]) => void;
  /** Why the last session ended (e.g. signed in on another device), shown above the form. */
  signedOutMessage?: string;
};

/** Read once at load, before the app rewrites the hash: `#/reset-password?token=…` from the reset email. */
const resetTokenFromLink = (() => {
  const [path, query = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
  return path === 'reset-password' ? new URLSearchParams(query).get('token') : null;
})();

export function AuthPage({ onAuthenticated, signedOutMessage = '' }: AuthPageProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingEmail, setPendingEmail] = useState('');
  const [pendingPassword, setPendingPassword] = useState('');
  const [showResend, setShowResend] = useState(false);
  const [showActivate, setShowActivate] = useState(false);
  const [activateAmount, setActivateAmount] = useState(499);
  const [resendMessage, setResendMessage] = useState('');
  const [resending, setResending] = useState(false);
  const [mode, setMode] = useState<'signin' | 'register' | 'forgot' | 'reset'>(resetTokenFromLink ? 'reset' : 'signin');
  const [notice, setNotice] = useState('');

  const finishLogin = (result: LoginResponse) => {
    onAuthenticated(result.member, result.gates ?? []);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');

    if (!email) {
      setError('Enter your member email.');
      return;
    }

    setError('');
    setShowResend(false);
    setShowActivate(false);
    setResendMessage('');
    setLoading(true);
    try {
      finishLogin(await login({ email, password }));
    } catch (err) {
      if (err instanceof ApiError) {
        const gate = parseLoginGateDetail(err.body);
        const detail = gate?.message
          ?? (typeof err.body === 'object' && err.body !== null && 'detail' in err.body
            ? String((err.body as { detail: unknown }).detail)
            : err.message);
        setError(detail || 'Sign in failed.');
        setPendingEmail(email);
        setPendingPassword(password);
        if (gate?.action === 'verify_email' || detail.toLowerCase().includes('verify your email')) {
          setShowResend(true);
        }
        if (gate?.action === 'pay_activate') {
          setShowActivate(true);
          setActivateAmount(gate.amount ?? 499);
        }
      } else {
        setError('Unable to connect to the server. Please try again later.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleActivate = async () => {
    if (!pendingEmail || !pendingPassword) return;
    setLoading(true);
    setError('');
    try {
      finishLogin(await activateLogin({ email: pendingEmail, password: pendingPassword }));
    } catch (err) {
      if (err instanceof ApiError) {
        const gate = parseLoginGateDetail(err.body);
        setError(gate?.message || err.message || 'Could not reactivate the account.');
      } else {
        setError('Unable to connect to the server. Please try again later.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!pendingEmail) return;
    setResending(true);
    setResendMessage('');
    try {
      const result = await resendVerification(pendingEmail);
      setResendMessage(result.message);
    } catch (err) {
      if (err instanceof ApiError) {
        const gate = parseLoginGateDetail(err.body);
        setResendMessage(gate?.message || err.message || 'Unable to resend verification email.');
      } else {
        setResendMessage('Unable to connect to the server. Please try again later.');
      }
    } finally {
      setResending(false);
    }
  };

  if (mode !== 'signin') {
    return (
      <main className="auth-page">
        <section className="auth-card auth-card--compact" aria-label={mode === 'register' ? 'Register' : 'Reset password'}>
          <div className="auth-form-panel">
            <BrandLogos className="auth-logo" height={52} />
            {mode === 'register' ? <RegisterForm onBack={() => setMode('signin')} /> : null}
            {mode === 'forgot' ? <ForgotPasswordForm onBack={() => setMode('signin')} /> : null}
            {mode === 'reset' && resetTokenFromLink ? (
              <ResetPasswordForm
                token={resetTokenFromLink}
                onBack={() => {
                  window.location.hash = '#/';
                  setMode('signin');
                }}
                onDone={(message) => {
                  window.location.hash = '#/';
                  setNotice(message);
                  setMode('signin');
                }}
              />
            ) : null}
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <section className="auth-card auth-card--compact" aria-label="Member sign in">
        <div className="auth-form-panel">
          <BrandLogos className="auth-logo" height={52} />

          <div className="auth-heading">
            <h1>Member sign in</h1>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <label className="auth-field">
              <span>Member email</span>
              <div className="auth-input-wrap">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="3" y="5" width="18" height="14" rx="3" />
                  <path d="m3 7 9 6 9-6" />
                </svg>
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  disabled={loading}
                />
              </div>
            </label>

            <label className="auth-field">
              <span>Password</span>
              <div className="auth-input-wrap">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="4" y="10" width="16" height="11" rx="3" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                <input
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  disabled={loading}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="m3 3 18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 4.2A10.5 10.5 0 0 1 12 4c5 0 9 4 10 8a12.7 12.7 0 0 1-2.1 4.2M6.6 6.6A12.4 12.4 0 0 0 2 12c1 4 5 8 10 8 1.4 0 2.7-.3 3.9-.8" />
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </label>

            <div className="auth-form-options">
              <label className="auth-checkbox">
                <input name="remember" type="checkbox" />
                <span>Remember me</span>
              </label>
              <button type="button" className="auth-text-button" onClick={() => setMode('forgot')}>
                Forgot password?
              </button>
            </div>

            {notice ? <p className="auth-status-copy auth-notice">{notice}</p> : null}
            {!notice && !error && signedOutMessage ? (
              <p className="auth-error" role="status">
                {signedOutMessage}
              </p>
            ) : null}

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            {showActivate ? (
              <div className="auth-resend-block">
                <button
                  type="button"
                  className="auth-submit"
                  onClick={() => void handleActivate()}
                  disabled={loading}
                >
                  {loading ? 'Activating…' : `Pay ₹${activateAmount} & activate`}
                </button>
                <p className="auth-status-copy">
                  ₹{activateAmount} will be debited from your ledger and your login rights will be restored.
                </p>
              </div>
            ) : null}

            {showResend ? (
              <div className="auth-resend-block">
                <button
                  type="button"
                  className="auth-text-button"
                  onClick={handleResend}
                  disabled={resending || loading}
                >
                  {resending ? 'Sending…' : 'Resend verification email'}
                </button>
                {resendMessage ? <p className="auth-status-copy">{resendMessage}</p> : null}
              </div>
            ) : null}

            {!showActivate ? (
              <button type="submit" className="auth-submit" disabled={loading}>
                {loading ? 'Signing in…' : 'Sign in'}
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            ) : null}

            <p className="auth-register-prompt">
              New here?{' '}
              <button type="button" className="auth-text-button" onClick={() => setMode('register')}>
                Register now
              </button>
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}
