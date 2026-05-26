import React, { useState } from 'react';

const API = '/api';

export default function LoginScreen({ onLogin }) {
  const [username, setUsername]   = useState('');
  const [password, setPassword]   = useState('');
  const [error, setError]         = useState('');
  const [loading, setLoading]     = useState(false);
  const [showPw, setShowPw]       = useState(false);
  const [warning, setWarning]     = useState('');   // kicked-session warning
  const [pendingLogin, setPending] = useState(null); // {token, username} waiting for confirm

  const doLogin = async () => {
    if (!username.trim() || !password) { setError('Enter username and password.'); return; }
    setLoading(true); setError(''); setWarning('');
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.detail || 'Login failed.'); return; }

      if (data.kicked_previous_session) {
        // Another session was active — show warning and ask to confirm
        setPending({ token: data.token, username: data.username });
        setWarning(
          `⚠ Another session for "${data.username}" was active and has been signed out. ` +
          `Proceed to sign in with this new session?`
        );
        return;
      }

      // No conflict — log in immediately
      sessionStorage.setItem('pdf_studio_token', data.token);
      sessionStorage.setItem('pdf_studio_user', data.username);
      onLogin(data.token, data.username);
    } catch {
      setError('Cannot reach server. Is the backend running?');
    } finally {
      setLoading(false);
    }
  };

  const confirmKickedLogin = () => {
    sessionStorage.setItem('pdf_studio_token', pendingLogin.token);
    sessionStorage.setItem('pdf_studio_user', pendingLogin.username);
    onLogin(pendingLogin.token, pendingLogin.username);
  };

  const cancelKickedLogin = () => {
    setPending(null); setWarning(''); setPassword('');
  };

  const submit = e => { e.preventDefault(); doLogin(); };

  return (
    <div className="login-overlay">
      <div className="login-box">
        <div className="login-logo">
          <span className="login-logo-mark">◈</span>
          <span className="login-logo-text">PDF<b>Studio</b></span>
        </div>
        <p className="login-sub">Sign in to access the editor</p>

        {/* Kicked-session confirmation */}
        {warning && (
          <div className="login-kicked-warning">
            <p>{warning}</p>
            <div className="login-kicked-btns">
              <button className="login-btn-confirm" onClick={confirmKickedLogin}>
                ✓ Yes, sign me in
              </button>
              <button className="login-btn-cancel" onClick={cancelKickedLogin}>
                ✕ Cancel
              </button>
            </div>
          </div>
        )}

        {!warning && (
          <form onSubmit={submit} className="login-form">
            <div className="login-field">
              <label>Username</label>
              <input type="text" autoComplete="username" placeholder="admin"
                value={username} onChange={e => setUsername(e.target.value)} autoFocus />
            </div>
            <div className="login-field">
              <label>Password</label>
              <div className="login-pw-wrap">
                <input type={showPw ? 'text' : 'password'}
                  autoComplete="current-password" placeholder="••••••••"
                  value={password} onChange={e => setPassword(e.target.value)} />
                <button type="button" className="login-pw-toggle"
                  onClick={() => setShowPw(s => !s)} tabIndex={-1}>
                  {showPw ? '🙈' : '👁'}
                </button>
              </div>
            </div>
            {error && <div className="login-error">⚠ {error}</div>}
            <button type="submit" className="login-btn" disabled={loading}>
              {loading ? '⏳ Signing in…' : '🔐 Sign In'}
            </button>
          </form>
        )}

        <p className="login-hint">Session expires after 8 hours · close tab to sign out</p>
      </div>
    </div>
  );
}
