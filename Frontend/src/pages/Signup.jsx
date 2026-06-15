import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function Signup() {
  const { signup } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [form, setForm] = useState({ username: '', email: '', password: '', phone: '' });
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (form.password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    setBusy(true);
    try {
      await signup(form);
      toast.success('Account created');
      nav('/matches');
    } catch (err) {
      toast.error(err.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="auth-shell">
      <form className="auth-card fade-in" onSubmit={onSubmit}>
        <span className="eyebrow">Sign up — it's free</span>
        <h1>Create account</h1>
        <p className="sub">Pick a name, build a team, you're in.</p>

        <div className="form-grid">
          <div className="form-row">
            <label>Username</label>
            <input
              type="text"
              autoFocus
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              minLength={3}
              required
            />
          </div>
          <div className="form-row">
            <label>Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="optional"
            />
          </div>
        </div>

        <div className="form-row">
          <label>Email</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </div>
        <div className="form-row">
          <label>Password</label>
          <input
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            minLength={6}
            required
          />
        </div>

        <button type="submit" className="btn btn-primary btn-lg" disabled={busy} style={{ width: '100%' }}>
          {busy ? 'Creating…' : 'Create account'}
        </button>

        <div className="divider">or</div>
        <p style={{ textAlign: 'center', color: 'var(--text-2)' }}>
          Already have one? <Link to="/login">Log in</Link>
        </p>
      </form>
    </div>
  );
}
