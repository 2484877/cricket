import { fmtOvers, fmtDateTime, fmtStrikeRate, fmtEconomy, inningsLegalBalls } from '../../utils/format';

/**
 * Phase 4 view: read-only summary of the completed (or abandoned) match.
 * Shows both innings scorecards, result, fall of wickets — basically the
 * final printable scorecard.
 */
export default function PhaseDone({ match }) {
  return (
    <>
      <div className="card" style={{ background: match.status === 'ABANDONED' ? 'var(--amber-soft)' : 'var(--green-soft)' }}>
        <h2 style={{ color: match.status === 'ABANDONED' ? 'var(--amber)' : 'var(--green)' }}>
          {match.resultSummary || (match.status === 'ABANDONED' ? 'Match abandoned' : 'Match completed')}
        </h2>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 6 }}>
          Completed {fmtDateTime(match.completedAt)}
        </p>
      </div>

      {match.innings.map((inn, idx) => (
        <div className="card" key={idx}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <h3>
              {inn.battingTeamName} — Innings {inn.inningsNumber}
              {inn.superOver && (
                <span style={{
                  marginLeft: 8, padding: '2px 8px', borderRadius: 4,
                  background: 'var(--hot)', color: '#fff',
                  fontSize: '0.7rem', letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 700,
                }}>Super Over</span>
              )}
            </h3>
            <div className="mono" style={{ fontSize: '1.2rem', fontWeight: 700 }}>
              {inn.totalRuns}/{inn.wickets}
              <span style={{ color: 'var(--text-3)', fontWeight: 400, marginLeft: 8 }}>
                ({fmtOvers(inningsLegalBalls(inn))} overs)
              </span>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Batter</th><th>Status</th>
                <th style={{ textAlign: 'right' }}>R</th>
                <th style={{ textAlign: 'right' }}>B</th>
                <th style={{ textAlign: 'right' }}>4s</th>
                <th style={{ textAlign: 'right' }}>6s</th>
                <th style={{ textAlign: 'right' }}>SR</th>
              </tr>
            </thead>
            <tbody>
              {inn.batters.filter((b) => b.ballsFaced > 0 || b.out || b.retired).map((b) => (
                <tr key={b.playerId}>
                  <td><strong>{b.playerName}</strong></td>
                  <td style={{ color: 'var(--text-3)', fontSize: '0.82rem' }}>
                    {b.out ? (b.dismissal?.description || 'out')
                      : b.retired ? `retired (${b.retiredReason || 'not specified'})`
                      : 'not out'}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}><strong>{b.runs}</strong></td>
                  <td className="mono" style={{ textAlign: 'right' }}>{b.ballsFaced}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{b.fours}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{b.sixes}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{fmtStrikeRate(b.runs, b.ballsFaced)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ marginTop: 10, fontSize: '0.85rem', color: 'var(--text-2)' }}>
            <strong>Extras</strong> {(inn.extras.wides || 0) + (inn.extras.noBalls || 0) + (inn.extras.byes || 0) + (inn.extras.legByes || 0)}
            {' '}· wd {inn.extras.wides || 0} · nb {inn.extras.noBalls || 0} · b {inn.extras.byes || 0} · lb {inn.extras.legByes || 0}
          </div>

          <h4 style={{ marginTop: 18, marginBottom: 8 }}>Bowling</h4>
          <table>
            <thead>
              <tr>
                <th>Bowler</th>
                <th style={{ textAlign: 'right' }}>O</th>
                <th style={{ textAlign: 'right' }}>M</th>
                <th style={{ textAlign: 'right' }}>R</th>
                <th style={{ textAlign: 'right' }}>W</th>
                <th style={{ textAlign: 'right' }}>Econ</th>
              </tr>
            </thead>
            <tbody>
              {inn.bowlers.map((b) => (
                <tr key={b.playerId}>
                  <td><strong>{b.playerName}</strong></td>
                  <td className="mono" style={{ textAlign: 'right' }}>{fmtOvers(b.ballsBowled)}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{b.maidens}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{b.runsConceded}</td>
                  <td className="mono" style={{ textAlign: 'right', color: 'var(--hot)' }}>{b.wickets}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{fmtEconomy(b.runsConceded, b.ballsBowled)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {inn.fallOfWickets?.length > 0 && (
            <div style={{ marginTop: 14, fontSize: '0.85rem', color: 'var(--text-2)' }}>
              <strong>Fall of wickets:</strong>{' '}
              {inn.fallOfWickets.map((w) => `${w.teamScoreAtFall}/${w.wicketNumber} (${w.outBatterName})`).join(', ')}
            </div>
          )}
        </div>
      ))}

      {match.announcements?.length > 0 && (
        <div className="card">
          <h3>Match announcements</h3>
          <div style={{ marginTop: 10 }}>
            {match.announcements.map((a, i) => (
              <div className="announcement" key={i}>
                {a.message}
                <div className="time">{fmtDateTime(a.postedAt)}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
