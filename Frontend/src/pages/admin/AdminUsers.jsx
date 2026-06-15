import { useEffect, useState } from 'react';
import { Spinner } from '../../components/UI';
import { adminApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import { fmtINR, fmtDateTime } from '../../utils/format';

export default function AdminUsers() {
  const toast = useToast();
  const [users, setUsers] = useState(null);
  const [search, setSearch] = useState('');

  // Wrap in arrow so React gets undefined (no cleanup), not the Promise that
  // load() returns. Passing `load` directly hands React a Promise to call as
  // a cleanup function on unmount — crashes with "destroy is not a function".
  const load = () => adminApi.listUsers().then(setUsers).catch(() => setUsers([]));
  useEffect(() => { load(); }, []);

  const setStatus = async (u, status) => {
    const reason = status !== 'ACTIVE' ? prompt(`Reason for ${status}?`) || '' : '';
    try {
      await adminApi.changeStatus(u.id, { status, reason });
      toast.success(`User ${u.username} → ${status}`);
      load();
    } catch (e) { toast.error(e.message); }
  };

  const grantAdmin = async (u) => {
    if (!confirm(`Promote ${u.username} to admin?`)) return;
    try { await adminApi.grantAdmin(u.id); toast.success('Promoted'); load(); }
    catch (e) { toast.error(e.message); }
  };

  const filtered = (users || []).filter((u) =>
    !search ||
    u.username.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <span className="eyebrow">Moderation</span>
          <h1 style={{ marginTop: 8 }}>Users</h1>
        </div>
        <input
          placeholder="Search…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ maxWidth: 280 }}
        />
      </div>

      <div className="card" style={{ marginTop: 22 }}>
        {!users && <Spinner />}
        {users && filtered.length === 0 && <p style={{ color: 'var(--text-3)' }}>No users match.</p>}
        {users && filtered.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>User</th><th>Email</th><th>Roles</th><th>Wallet</th><th>Status</th><th>Joined</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id} className="row-hover">
                  <td><strong>{u.username}</strong></td>
                  <td style={{ color: 'var(--text-2)' }}>{u.email}</td>
                  <td>
                    {(u.roles || []).map((r) => (
                      <span key={r} className={`badge ${r === 'ADMIN' ? 'gold' : 'completed'}`} style={{ marginRight: 4 }}>{r}</span>
                    ))}
                  </td>
                  <td>
                    <div className="mono" style={{ color: 'var(--emerald-400)', fontSize: '0.85rem' }}>{fmtINR(u.wallet?.realMoney || 0)}</div>
                    <div className="mono" style={{ color: 'var(--gold)', fontSize: '0.78rem' }}>R {u.wallet?.gameCoins || 0}</div>
                  </td>
                  <td>
                    <span className={`badge ${
                      u.status === 'ACTIVE' ? 'upcoming' :
                      u.status === 'SUSPENDED' ? 'live' : 'completed'
                    }`}>{u.status}</span>
                  </td>
                  <td className="mono" style={{ color: 'var(--text-3)' }}>{fmtDateTime(u.createdAt)}</td>
                  <td style={{ textAlign: 'right' }}>
                    {u.status === 'ACTIVE' ? (
                      <button className="btn btn-danger btn-sm" onClick={() => setStatus(u, 'SUSPENDED')}>Suspend</button>
                    ) : u.status === 'SUSPENDED' ? (
                      <button className="btn btn-ghost btn-sm" onClick={() => setStatus(u, 'ACTIVE')}>Reactivate</button>
                    ) : null}
                    {!u.roles?.includes('ADMIN') && u.status === 'ACTIVE' && (
                      <button className="btn btn-ghost btn-sm" onClick={() => grantAdmin(u)} style={{ marginLeft: 6 }}>Make admin</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}