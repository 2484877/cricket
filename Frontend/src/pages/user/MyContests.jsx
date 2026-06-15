import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Shell from '../../components/Shell';
import { Spinner, Empty } from '../../components/UI';
import { contestApi } from '../../api/endpoints';
import { fmtINR, fmtCoins } from '../../utils/format';

export default function MyContests() {
  const [entries, setEntries] = useState(null);

  useEffect(() => {
    contestApi.myEntries().then(setEntries).catch(() => setEntries([]));
  }, []);

  if (!entries) return <Shell><Spinner /></Shell>;

  return (
    <Shell>
      <span className="eyebrow">Track your entries</span>
      <h1 style={{ marginTop: 10 }}>My contests</h1>

      {entries.length === 0 ? (
        <div style={{ marginTop: 30 }}>
          <Empty title="No contests yet" hint="Join a free contest from the matches page." />
        </div>
      ) : (
        <div className="card" style={{ marginTop: 26 }}>
          <table>
            <thead>
              <tr>
                <th>Contest</th>
                <th style={{ textAlign: 'right' }}>Pts</th>
                <th style={{ textAlign: 'right' }}>Rank</th>
                <th style={{ textAlign: 'right' }}>Won</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="row-hover">
                  <td className="mono" style={{ color: 'var(--text-2)' }}>{e.contestId.slice(-6)}</td>
                  <td className="mono" style={{ textAlign: 'right', color: 'var(--emerald-400)' }}>
                    {e.points?.toFixed(1) || '0.0'}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {e.finalRank ?? '—'}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {Number(e.prizeRealMoney) > 0
                      ? <span style={{ color: 'var(--gold)' }}>{fmtINR(e.prizeRealMoney)}</span>
                      : e.prizeGameCoins > 0
                        ? <span style={{ color: 'var(--gold)' }}>{fmtCoins(e.prizeGameCoins)}</span>
                        : <span style={{ color: 'var(--text-3)' }}>—</span>}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <Link to={`/contests/${e.contestId}/leaderboard`} className="btn btn-ghost btn-sm">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}
