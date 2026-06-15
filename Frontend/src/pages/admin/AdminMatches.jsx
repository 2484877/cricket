import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Spinner, StatusBadge } from '../../components/UI';
import { adminApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import { fmtDateTime } from '../../utils/format';

/**
 * Admin matches view. Admin no longer CREATES matches — they're pulled
 * from the scorecard service. The only action here is "Sync now" to force
 * a refresh; otherwise matches show up automatically once the scorer
 * creates them on the other side.
 *
 * To work with a match (create contests, post announcements), admin clicks
 * "Manage" which goes to the contests page filtered for that match.
 */
export default function AdminMatches() {
  const toast = useToast();
  const [matches, setMatches] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const load = () => adminApi.listMatches().then(setMatches).catch(() => setMatches([]));
  useEffect(() => { load(); }, []);

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await adminApi.syncMatches();
      toast.success(`Synced ${r.fetched} matches (${r.created} new, ${r.updated} updated)`);
      load();
    } catch (e) { toast.error(e.message); }
    finally { setSyncing(false); }
  };

  // Group by status for easier scanning.
  const grouped = (matches || []).reduce((acc, m) => {
    (acc[m.status] = acc[m.status] || []).push(m);
    return acc;
  }, {});

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Matches</h1>
          <p style={{ color: 'var(--text-2)', marginTop: 4, fontSize: '0.9rem' }}>
            Matches come from the scorecard service. The scheduler syncs every few minutes,
            or click "Sync now" to pull immediately.
          </p>
        </div>
        <button className="btn btn-primary" onClick={sync} disabled={syncing}>
          {syncing ? 'Syncing…' : '↻ Sync now'}
        </button>
      </div>

      {!matches && <Spinner />}
      {matches && matches.length === 0 && (
        <div className="card empty">
          <h3>No matches yet</h3>
          <p style={{ color: 'var(--text-2)', marginTop: 6 }}>
            Create matches on the scorecard service first, then click "Sync now" here.
          </p>
        </div>
      )}

      {['UPCOMING', 'LIVE', 'COMPLETED', 'CANCELLED'].map((status) => {
        const rows = grouped[status] || [];
        if (rows.length === 0) return null;
        return (
          <div className="card" key={status} style={{ marginBottom: 14 }}>
            <h3 style={{ marginBottom: 10 }}>{status} ({rows.length})</h3>
            <table>
              <thead>
                <tr>
                  <th>Match</th><th>Venue</th><th>Starts</th>
                  <th>Status</th><th>Squad</th><th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} className="row-hover">
                    <td>
                      <strong>{m.name}</strong>
                      {m.tournamentName && (
                        <div style={{ color: 'var(--text-3)', fontSize: '0.78rem' }}>{m.tournamentName}</div>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-2)' }}>{m.venue || '—'}</td>
                    <td className="mono" style={{ color: 'var(--text-3)' }}>{fmtDateTime(m.startsAt)}</td>
                    <td><StatusBadge status={m.status} /></td>
                    <td className="mono" style={{ textAlign: 'right' }}>{m.squad?.length || 0}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <Link className="btn btn-ghost btn-sm" to={`/admin/contests?matchId=${m.id}`}>
                        Manage contests
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}
