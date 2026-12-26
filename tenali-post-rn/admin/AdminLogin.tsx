import React, { useRef, useState } from 'react';
import { AdminSignInLayout } from '../src/features/auth/AdminSignInLayout';
import { useAuth } from '../src/providers/AuthContext';
import { AuthService } from '../src/services/authService';

export function AdminLogin() {
  const { signInWithPassword, isLoading } = useAuth();
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || isLoading) return;
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get('email') ?? '').trim();
    const password = String(fields.get('password') ?? '');
    submitting.current = true;
    setError('');
    try {
      if (!AuthService.isAuthorizedAdminEmail(email) || !password ||
          !(await signInWithPassword(email, password))) {
        setError('Unable to sign in. Check your administrator email and password.');
      }
    } finally {
      submitting.current = false;
    }
  }

  return <AdminSignInLayout description="Enter your administrator email and password.">
    <style>{`
      .admin-login{display:grid;gap:10px;font-size:14px}
      .admin-login label{font-weight:600}
      .admin-login input{min-width:0;width:100%;padding:12px 14px;border:1px solid #c9cfd7;border-radius:10px;font:inherit;font-size:16px;color:#17243a;background:#fff}
      .admin-login input:focus-visible,.admin-login button:focus-visible{outline:3px solid #4174bc;outline-offset:2px}
      .admin-login button{cursor:pointer;border:0;min-height:46px;font:inherit;font-weight:650}
      .admin-login button[type=submit]{margin-top:10px;background:#a51c27;color:white;border-radius:10px;font-size:16px}
      .admin-login button:disabled{opacity:.65;cursor:wait}
      .admin-login [role=alert]{margin:0;color:#9e1b20}
      .admin-password{position:relative}
      .admin-password input{padding-right:74px}
      .admin-password button{position:absolute;right:0;top:0;width:68px;background:transparent;color:#415574}
    `}</style>
    <form className="admin-login" method="post" onSubmit={submit} autoComplete="off" onChange={() => setError('')}>
      <label htmlFor="admin-email">Email address</label>
      <input id="admin-email" type="email" name="email" required autoCapitalize="none" spellCheck={false} autoComplete="off" />
      <label htmlFor="admin-password">Password</label>
      <div className="admin-password">
        <input id="admin-password" name="password" type={visible ? 'text' : 'password'} required autoComplete="current-password" />
        <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={isLoading}>{isLoading ? 'Signing in…' : 'Sign in'}</button>
    </form>
  </AdminSignInLayout>;
}
