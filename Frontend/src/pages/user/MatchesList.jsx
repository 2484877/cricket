import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Shell from '../../components/Shell';
import { Spinner, Empty, StatusBadge } from '../../components/UI';
import { matchApi } from '../../api/endpoints';
import { fmtDateTime, fmtRelative } from '../../utils/format';

export default function MatchesList() {
  const [matches, setMatches] = useState(null);

  useEffect(() => {
    matchApi.list().then(setMatches).catch(() => setMatches([]));
  }, []);

  return (
    <Shell>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <span className="eyebrow">Today's fixtures</span>
          <h1 style={{ marginTop: 10 }}>Pick a match.</h1>
          <p style={{ color: 'var(--text-2)', marginTop: 8 }}>
            Build your team before the toss — every contest below is free to enter.
          </p>
        </div>
      </div>

      <div style={{ marginTop: 32 }}>
        {!matches && <Spinner />}
        {matches && matches.length === 0 && (
          <Empty title="No matches scheduled" hint="Check back soon — fresh fixtures land every day." />
        )}
        {matches && matches.length > 0 && (
          <div className="match-grid">
            {matches.map((m) => (
              <Link key={m.id} to={`/matches/${m.id}`} className="match-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span className="eyebrow">{m.format || 'Match'}</span>
                  <StatusBadge status={m.status} />
                </div>
                <div className="teams" style={{ marginTop: 18 }}>
                  {m.teamAShortName || m.teamAName || 'Team A'}
                  <span className="vs">vs</span>
                  {m.teamBShortName || m.teamBName || 'Team B'}
                </div>
                <div className="meta">{m.venue || '—'}{m.tournamentName ? ` · ${m.tournamentName}` : ''}</div>
                <div className="footer">
                  <div className="time">{fmtDateTime(m.startsAt)}</div>
                  <span style={{ color: 'var(--emerald-400)', fontSize: '0.85rem' }}>
                    {m.startsAt ? fmtRelative(m.startsAt) : ''}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}
