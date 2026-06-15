import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi, matchApi } from '../../api/endpoints';

export default function AdminOverview() {
  const [stats, setStats] = useState({ users: '—', pending: '—', matches: '—' });

  useEffect(() => {
    Promise.all([
      adminApi.listUsers().catch(() => []),
      adminApi.pendingWithdrawals().catch(() => []),
      matchApi.list().catch(() => []),
    ]).then(([u, w, m]) => setStats({ users: u.length, pending: w.length, matches: m.length }));
  }, []);

  return (
    <>
      <span className="eyebrow">Control room</span>
      <h1 style={{ marginTop: 8 }}>Admin overview</h1>
      <p style={{ color: 'var(--text-2)', marginTop: 6 }}>
        Manage matches, contests, players, users, and withdrawals.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginTop: 24 }}>
        <StatCard label="Total users" value={stats.users} to="/admin/users" />
        <StatCard label="Pending withdrawals" value={stats.pending} to="/admin/withdrawals" gold />
        <StatCard label="Matches in system" value={stats.matches} to="/admin/matches" />
      </div>

      <div className="section-title" style={{ marginTop: 36 }}><h2>Quick actions</h2></div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Link to="/admin/matches" className="btn btn-primary">+ New match</Link>
        <Link to="/admin/contests" className="btn btn-primary">+ New contest</Link>
        <Link to="/admin/players" className="btn btn-ghost">Manage players</Link>
      </div>
    </>
  );
}

function StatCard({ label, value, to, gold }) {
  return (
    <Link to={to} className="card hover" style={{ textDecoration: 'none' }}>
      <span className="eyebrow">{label}</span>
      <div className="mono" style={{
        fontSize: '2.4rem',
        marginTop: 8,
        color: gold ? 'var(--gold)' : 'var(--emerald-400)',
        letterSpacing: '-0.02em',
      }}>{value}</div>
    </Link>
  );
}
