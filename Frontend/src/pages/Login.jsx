import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ usernameOrEmail: '', password: '' });
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await login(form);
      toast.success(`Welcome back, ${r.username}`);
      const next = r.roles?.includes('ADMIN') ? '/admin' : (loc.state?.from?.pathname || '/matches');
      nav(next, { replace: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-shell">
      <form className="auth-card fade-in" onSubmit={onSubmit}>
        <span className="eyebrow">Welcome back</span>
        <h1>Log in</h1>
        <p className="sub">Pick up where you left off.</p>

        <div className="form-row">
          <label>Username or email</label>
          <input
            type="text"
            autoFocus
            value={form.usernameOrEmail}
            onChange={(e) => setForm({ ...form, usernameOrEmail: e.target.value })}
            required
          />
        </div>
        <div className="form-row">
          <label>Password</label>
          <input
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
        </div>

        <button type="submit" className="btn btn-primary btn-lg" disabled={busy} style={{ width: '100%' }}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>

        <div className="divider">or</div>

        <p style={{ textAlign: 'center', color: 'var(--text-2)' }}>
          New here? <Link to="/signup">Create an account</Link>
        </p>
      </form>
    </div>
  );
}
