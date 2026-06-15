import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Shell from '../../components/Shell';
import { Spinner, Empty } from '../../components/UI';
import { contestApi } from '../../api/endpoints';

/**
 * Leaderboard + prize breakup + announcements page. Refreshes the
 * leaderboard every 30s so users can watch their rank tick during the
 * match.
 *
 * Prize breakup shows the bands at the contest's current size. After the
 * match starts the size locks and the bands shown here become final.
 */
export default function ContestLeaderboard() {
  const { contestId } = useParams();
  const [contest, setContest] = useState(null);
  const [rows, setRows] = useState(null);
  const [breakup, setBreakup] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [c, lb, br] = await Promise.all([
          contestApi.get(contestId),
          contestApi.leaderboard(contestId, 200),
          contestApi.prizeBreakup(contestId),
        ]);
        if (!cancelled) { setContest(c); setRows(lb); setBreakup(br); }
      } catch { if (!cancelled) { setRows([]); setBreakup({ tiers: [], size: 0 }); } }
    };
    load();
    const h = setInterval(load, 30_000);   // refresh every 30s
    return () => { cancelled = true; clearInterval(h); };
  }, [contestId]);

  if (!contest || !rows) return <Shell><Spinner /></Shell>;

  return (
    <Shell>
      <span className="eyebrow">{contest.status}</span>
      <h1 style={{ marginTop: 10 }}>{contest.name}</h1>
      <p style={{ color: 'var(--text-2)', marginTop: 6 }}>
        {contest.participantCount}/{contest.currentSize} joined
        {contest.sizeLocked && <span> · 🔒 size locked</span>}
        {contest.prizesDistributed && <span style={{ color: 'var(--emerald-400)' }}> · prizes paid</span>}
      </p>

      {/* Announcements */}
      {contest.announcements?.length > 0 && (
        <div style={{ marginTop: 22 }}>
          {[...contest.announcements].reverse().slice(0, 3).map((a, i) => (
            <div key={i} style={{
              padding: '10px 14px', marginBottom: 8,
              background: 'rgba(217,119,6,0.08)', borderLeft: '3px solid var(--gold)',
              borderRadius: 'var(--r-sm)', fontSize: '0.9rem',
            }}>
              📣 {a.message}
              <div style={{ fontSize: '0.74rem', color: 'var(--text-3)', marginTop: 4 }}>
                {new Date(a.postedAt).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Prize breakup */}
      <div className="card" style={{ marginTop: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
          <h3>Prize breakup</h3>
          <span className="eyebrow">size {breakup?.size ?? '…'}</span>
        </div>
        {!breakup && <Spinner />}
        {breakup && breakup.tiers?.length > 0 && (
          <div>
            {breakup.tiers.map((t, i) => (
              <div key={i} style={{
                display: 'flex', justifyContent: 'space-between',
                padding: '8px 0',
                borderBottom: i < breakup.tiers.length - 1 ? '1px solid var(--surface-3)' : 'none',
                fontSize: '0.92rem',
              }}>
                <span>Rank {t.fromRank === t.toRank ? t.fromRank : `${t.fromRank}-${t.toRank}`}</span>
                <span className="mono" style={{ fontWeight: 600,
                       color: t.consolation ? 'var(--text-2)' : 'var(--gold)' }}>
                  {t.consolation ? `${t.gameCoinAmount} runs` : `₹${Number(t.realMoneyAmount).toFixed(2)}`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Leaderboard */}
      <div className="card" style={{ marginTop: 18 }}>
        <h3 style={{ marginBottom: 12 }}>Leaderboard</h3>
        {rows.length === 0 ? (
          <Empty title="No entries yet" hint="Be the first to join this contest." />
        ) : (
          <table>
            <thead>
              <tr>
                <th style={{ width: 60 }}>Rank</th>
                <th>Player</th>
                <th>Team</th>
                <th style={{ textAlign: 'right' }}>Points</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.userId}>
                  <td>
                    <span className={`rank-cell ${r.rank <= 3 ? `r${r.rank}` : 'norm'}`}>{r.rank}</span>
                  </td>
                  <td>{r.username}</td>
                  <td style={{ color: 'var(--text-2)' }}>{r.teamName}</td>
                  <td className="mono" style={{ textAlign: 'right', color: 'var(--emerald-400)' }}>
                    {r.points.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Shell>
  );
}
