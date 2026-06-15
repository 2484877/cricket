import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Shell from '../../components/Shell';
import { Modal } from '../../components/UI';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { userApi } from '../../api/endpoints';

export default function Account() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!user) return null;

  const onDelete = async () => {
    setBusy(true);
    try {
      await userApi.deleteMe();
      toast.success('Account deleted');
      await logout();
      nav('/');
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  return (
    <Shell>
      <span className="eyebrow">Settings</span>
      <h1 style={{ marginTop: 10 }}>Account</h1>

      <div className="card" style={{ marginTop: 24, maxWidth: 520 }}>
        <h3>Profile</h3>
        <div className="form-row" style={{ marginTop: 14 }}>
          <label>Username</label>
          <input value={user.username} readOnly />
        </div>
        <div className="form-row">
          <label>Email</label>
          <input value={user.email} readOnly />
        </div>
        <div className="form-row">
          <label>Roles</label>
          <input value={(user.roles || []).join(', ')} readOnly />
        </div>
      </div>

      <div className="card" style={{ marginTop: 18, maxWidth: 520, borderColor: 'rgba(217, 67, 83, 0.35)' }}>
        <h3 style={{ color: 'var(--crimson-soft)' }}>Danger zone</h3>
        <p style={{ color: 'var(--text-2)', marginTop: 6 }}>
          Deleting your account is final. Pending withdrawals will not be processed.
        </p>
        <button className="btn btn-danger" style={{ marginTop: 14 }} onClick={() => setConfirmOpen(true)}>
          Delete my account
        </button>
      </div>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)}>
        <h3>Delete account?</h3>
        <p style={{ color: 'var(--text-2)', marginTop: 8 }}>
          This can't be undone. Your username and email will be retired and any
          unclaimed prizes will be forfeited.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 22 }}>
          <button className="btn btn-ghost" onClick={() => setConfirmOpen(false)}>Cancel</button>
          <button className="btn btn-danger" onClick={onDelete} disabled={busy}>
            {busy ? 'Deleting…' : 'Yes, delete'}
          </button>
        </div>
      </Modal>
    </Shell>
  );
}
