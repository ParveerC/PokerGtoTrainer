import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function AccountWidget() {
  const { user, loading, signUp, signIn, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  function resetForm() {
    setEmail('');
    setPassword('');
    setError('');
    setInfo('');
    setBusy(false);
  }

  function closeModal() {
    setOpen(false);
    resetForm();
  }

  function switchMode(next) {
    setMode(next);
    setError('');
    setInfo('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error: err } = await signUp(email, password);
        if (err) throw err;
        if (!data.session) {
          setInfo('Account created — check your email to confirm it before logging in.');
          setBusy(false);
          return;
        }
        closeModal();
      } else {
        const { error: err } = await signIn(email, password);
        if (err) throw err;
        closeModal();
      }
    } catch (err) {
      setError(err.message || 'Something went wrong.');
      setBusy(false);
    }
  }

  if (loading) return null;

  if (user) {
    return (
      <div className="account-widget">
        <span className="account-widget__email">{user.email}</span>
        <button
          type="button"
          className="btn-help"
          onClick={() => signOut()}
          data-glow
          data-glow-color="red"
        >
          Log Out
        </button>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        className="btn-help"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        data-glow
        data-glow-color="purple"
      >
        Sign In
      </button>

      {open && (
        <div className="help-modal" role="dialog" aria-modal="true" aria-labelledby="account-modal-title">
          <button type="button" className="help-modal__backdrop" aria-label="Close" onClick={closeModal} />
          <div className="help-modal__panel">
            <div className="help-modal__header">
              <h2 id="account-modal-title">{mode === 'signup' ? 'Create account' : 'Log in'}</h2>
              <button
                type="button"
                className="help-modal__close"
                onClick={closeModal}
                aria-label="Close"
                data-glow
                data-glow-color="red"
              >
                ×
              </button>
            </div>

            <div className="auth-tabs">
              <button
                type="button"
                className={`auth-tabs__btn ${mode === 'signin' ? 'auth-tabs__btn--active' : ''}`}
                onClick={() => switchMode('signin')}
              >
                Log In
              </button>
              <button
                type="button"
                className={`auth-tabs__btn ${mode === 'signup' ? 'auth-tabs__btn--active' : ''}`}
                onClick={() => switchMode('signup')}
              >
                Sign Up
              </button>
            </div>

            <form className="auth-form" onSubmit={handleSubmit}>
              <label className="auth-form__field">
                <span>Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </label>
              <label className="auth-form__field">
                <span>Password</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                />
              </label>

              {error && <p className="auth-form__error">{error}</p>}
              {info && <p className="auth-form__info">{info}</p>}

              <button type="submit" className="btn btn--raise" disabled={busy} data-glow data-glow-color="gold">
                {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Log in'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
