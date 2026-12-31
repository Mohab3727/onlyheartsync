import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/Brand';
import { IconCheck, IconShield } from '../components/Layout';
import { api, type User } from '../lib/api';
import { useAuth } from '../lib/auth';

export default function Auth({ mode }: { mode: 'login' | 'register' }) {
  const { user, setUser } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = params.get('next');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user) {
    if (!user.ageVerified) return <Navigate to="/assurance" replace />;
    return <Navigate to={next || '/discover'} replace />;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (mode === 'register' && !ageConfirmed) { setError('You must confirm that you are 18 or older to join HeartSync.'); return; }
    if (mode === 'register' && !termsAccepted) { setError('Please accept the Terms of Service and Privacy Policy to continue.'); return; }
    setBusy(true);
    try {
      const r = mode === 'login'
        ? await api<{ user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
        : await api<{ user: User }>('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({ email, password, displayName, ageConfirmed: true })
          });
      setUser(r.user);
      if (!r.user.ageVerified) navigate('/assurance' + (next ? `?next=${encodeURIComponent(next)}` : ''), { replace: true });
      else navigate(next || '/discover', { replace: true });
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-art">
        <Logo size={52} light tagline />
        <div>
          <span className="eyebrow" style={{ color: 'var(--gold)' }}>Adults-only · 18+</span>
          <h2>{mode === 'login' ? <>Welcome back to <em>HeartSync</em>.</> : <>Someone is waiting to <em>hear from you</em>.</>}</h2>
          <p>Fifty AI personalities from America and Europe — each with a distinct voice, memory and story. Always disclosed as AI, never pretending to be real.</p>
          <div className="auth-art-points">
            <span><IconCheck size={16} /> Document-assisted age assurance keeps the club adults-only</span>
            <span><IconCheck size={16} /> Private conversations with context memory</span>
            <span><IconShield size={16} /> Block and report controls on every profile</span>
          </div>
        </div>
        <p style={{ fontSize: '0.76rem', opacity: 0.75 }}>© {new Date().getFullYear()} HeartSync — all characters are AI-generated.</p>
      </aside>

      <section className="auth-form-wrap">
        <div className="auth-mobile-brand"><Logo size={44} tagline /></div>
        <h1>{mode === 'login' ? 'Sign in' : 'Create your account'}</h1>
        <p className="sub">
          {mode === 'login'
            ? 'Enter your details to continue to Discover and Messages.'
            : 'Free to join. Age assurance is required before profiles and chat unlock.'}
        </p>
        <form className="auth-form" onSubmit={submit} noValidate>
          {error && <div className="form-error" role="alert">{error}</div>}
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="displayName">Display name</label>
              <input id="displayName" name="displayName" autoComplete="given-name" required minLength={2} maxLength={40}
                value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="How characters should address you" />
            </div>
          )}
          <div className="field">
            <label htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" autoComplete="email" required value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required minLength={mode === 'login' ? 1 : 8} value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'login' ? 'Your password' : 'At least 8 characters'} />
            {mode === 'register' && <span className="hint">Use 8+ characters. A passphrase of several words works well.</span>}
          </div>

          {mode === 'register' && (
            <>
              <label className="auth-check">
                <input type="checkbox" checked={ageConfirmed} onChange={(e) => setAgeConfirmed(e.target.checked)} />
                <span>I confirm that I am <strong>18 years of age or older</strong>. I understand that age confirmation is not verification and that document-assisted age assurance is required to open profiles and chat.</span>
              </label>
              <label className="auth-check">
                <input type="checkbox" checked={termsAccepted} onChange={(e) => setTermsAccepted(e.target.checked)} />
                <span>I accept the <Link to="/terms" target="_blank">Terms of Service</Link> and <Link to="/privacy" target="_blank">Privacy Policy</Link>, and I understand every character on HeartSync is AI-generated, not a real person.</span>
              </label>
            </>
          )}

          <button className="btn btn-block btn-lg" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="auth-switch">
          {mode === 'login'
            ? <>New to HeartSync? <Link to="/register">Create a free account</Link></>
            : <>Already a member? <Link to="/login">Sign in</Link></>}
        </p>
        <p className="auth-switch" style={{ marginTop: 8, fontSize: '0.8rem' }}>
          <Link to="/">← Back to home</Link>
        </p>
      </section>
    </div>
  );
}
