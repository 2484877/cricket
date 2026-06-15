import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import Shell from '../../components/Shell';
import { Spinner } from '../../components/UI';
import { matchApi, scorecardApi } from '../../api/endpoints';

/**
 * Cricbuzz-style match scorecard page.
 *
 * Tabs: Live · Scorecard · Squads
 *
 * Header shows: teams · tournament · venue · date-time (like Cricbuzz)
 * Live tab:     current innings mini-scorecard + recent balls
 * Scorecard:    full batter & bowler tables per innings
 * Squads:       both team XI/squads
 */
export default function MatchScorecard() {
  const { id } = useParams();
  const [match, setMatch] = useState(null);
  const [scorecard, setScorecard] = useState(null);
  const [tab, setTab] = useState('live');
  const pollRef = useRef(null);

  useEffect(() => {
    matchApi.get(id).then(setMatch).catch(() => {});
    fetchScorecard();
    return () => clearInterval(pollRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const fetchScorecard = () => {
    scorecardApi.get(id).then((s) => {
      setScorecard(s);
    }).catch(() => {});
  };

  // Poll every 30s when live
  useEffect(() => {
    clearInterval(pollRef.current);
    if (match?.status === 'LIVE') {
      pollRef.current = setInterval(fetchScorecard, 30_000);
    }
    return () => clearInterval(pollRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.status]);

  if (!match) return <Shell><Spinner /></Shell>;

  const isLive = match.status === 'LIVE';
  const tabs = ['live', 'scorecard', 'squads'];
  const tabLabels = { live: 'Live', scorecard: 'Scorecard', squads: 'Squads' };

  return (
    <Shell noPadding>
      {/* ── Cricbuzz-style header ── */}
      <MatchHeader match={match} scorecard={scorecard} />

      {/* ── Tabs (sticky below header) ── */}
      <div style={styles.tabBar}>
        {tabs.map((t) => (
          <button key={t} style={{ ...styles.tabBtn, ...(tab === t ? styles.tabActive : {}) }}
                  onClick={() => setTab(t)}>
            {tabLabels[t]}
            {t === 'live' && isLive && <span style={styles.liveDot} />}
          </button>
        ))}
      </div>

      <div style={{ padding: '0 16px 32px' }}>
        {tab === 'live'      && <LiveTab match={match} scorecard={scorecard} />}
        {tab === 'scorecard' && <ScorecardTab scorecard={scorecard} match={match} />}
        {tab === 'squads'    && <SquadsTab match={match} scorecard={scorecard} />}
      </div>
    </Shell>
  );
}

/* ================================================================
   MATCH HEADER — teams, series, venue, date
   ================================================================ */
function MatchHeader({ match, scorecard }) {
  const teamA = match.teamAName  || match.teamAShortName || 'Team A';
  const teamB = match.teamBName  || match.teamBShortName || 'Team B';
  const shortA = match.teamAShortName || teamA.slice(0, 4).toUpperCase();
  const shortB = match.teamBShortName || teamB.slice(0, 4).toUpperCase();

  // Get result summary or live status
  const statusLine = scorecard?.resultSummary
    || (match.status === 'LIVE' ? '● Live' : match.status);

  return (
    <div style={styles.header}>
      {/* Title line */}
      <div style={styles.headerTitle}>
        {teamA} vs {teamB}
        {match.tournamentName && `, ${match.tournamentName}`}
      </div>

      {/* Meta row */}
      <div style={styles.headerMeta}>
        {match.format && <MetaChip icon="🏏" text={match.format} />}
        {match.venue  && <MetaChip icon="📍" text={match.venue} />}
        {match.startsAt && <MetaChip icon="🕐" text={fmtMatchTime(match.startsAt)} />}
      </div>

      {/* Live score summary (if match started) */}
      {scorecard && (scorecard.innings || []).length > 0 && (
        <div style={styles.scoreStrip}>
          {(scorecard.innings || []).map((inn, i) => {
            const isCurrent = !inn.closed;
            return (
              <div key={i} style={styles.scoreItem}>
                <span style={{ ...styles.scoreTeam, color: isCurrent ? 'var(--emerald-400)' : 'var(--text-2)' }}>
                  {getShortName(inn.battingTeamName, shortA, shortB, match)}
                </span>
                <span style={{ ...styles.scoreRuns, color: isCurrent ? '#fff' : 'var(--text-2)' }}>
                  {inn.totalRuns}/{inn.wickets}
                </span>
                <span style={styles.scoreOvers}>({fmtOvers(inn)} ov)</span>
                {isCurrent && <span style={styles.crrBadge}>CRR: {calcCRR(inn)}</span>}
              </div>
            );
          })}
          {scorecard.resultSummary && (
            <div style={styles.resultLine}>{scorecard.resultSummary}</div>
          )}
        </div>
      )}
    </div>
  );
}

function MetaChip({ icon, text }) {
  return (
    <span style={styles.metaChip}>{icon} {text}</span>
  );
}

/* ================================================================
   LIVE TAB — current innings at a glance + recent over
   ================================================================ */
function LiveTab({ match, scorecard }) {
  if (!scorecard) {
    if (match.status === 'UPCOMING') {
      return <Notice title="Match hasn't started" sub="Live view appears once the toss is done." />;
    }
    return <div style={{ padding: '40px 0', textAlign: 'center' }}><Spinner /></div>;
  }

  const innings = scorecard.innings || [];
  const current = innings.find((i) => !i.closed) || innings[innings.length - 1];

  if (!current) return <Notice title="Innings not started" sub="Waiting for the first ball." />;

  const batters = (current.batters || []).filter((b) => !b.out);
  const striker  = batters.find((_, idx) => idx === current.strikerIdx)
                || current.batters?.[current.strikerIdx];
  const nonStriker = current.batters?.[current.nonStrikerIdx];
  const currentBowler = (current.bowlers || []).find(b => b.playerId === current.currentBowlerId);

  // Recent balls from last 2 overs
  const recentOvers = (current.overs || []).slice(-2);
  const recentBalls = recentOvers.flatMap(o => (o.balls || []).map(b => b.label || '•'));

  return (
    <div>
      {/* Status badge */}
      {current.superOver && (
        <div style={styles.superOverBadge}>SUPER OVER</div>
      )}

      {/* Batters at crease */}
      <div style={styles.sectionCard}>
        <div style={styles.tableHeader}>
          <span style={{ flex: 1 }}>Batter</span>
          <span style={styles.th}>R</span>
          <span style={styles.th}>B</span>
          <span style={styles.th}>4s</span>
          <span style={styles.th}>6s</span>
          <span style={styles.th}>SR</span>
        </div>
        {[current.strikerIdx, current.nonStrikerIdx]
          .filter(idx => idx != null)
          .map((idx) => {
            const b = current.batters?.[idx];
            if (!b) return null;
            const isStriker = idx === current.strikerIdx;
            const sr = b.ballsFaced > 0 ? ((b.runs / b.ballsFaced) * 100).toFixed(2) : '0.00';
            return (
              <div key={idx} style={styles.tableRow}>
                <span style={{ flex: 1, color: 'var(--text-0)', fontWeight: isStriker ? 700 : 400 }}>
                  {b.playerName}{isStriker ? ' *' : ''}
                </span>
                <span style={styles.td}>{b.runs}</span>
                <span style={styles.td}>{b.ballsFaced}</span>
                <span style={styles.td}>{b.fours || 0}</span>
                <span style={styles.td}>{b.sixes || 0}</span>
                <span style={{ ...styles.td, color: srColor(parseFloat(sr)) }}>{sr}</span>
              </div>
            );
          })}
      </div>

      {/* Current bowler */}
      {currentBowler && (
        <div style={styles.sectionCard}>
          <div style={styles.tableHeader}>
            <span style={{ flex: 1 }}>Bowler</span>
            <span style={styles.th}>O</span>
            <span style={styles.th}>M</span>
            <span style={styles.th}>R</span>
            <span style={styles.th}>W</span>
            <span style={styles.th}>ECO</span>
          </div>
          <div style={styles.tableRow}>
            <span style={{ flex: 1, color: 'var(--text-0)', fontWeight: 700 }}>
              {currentBowler.playerName} *
            </span>
            <span style={styles.td}>{oversDisplay(currentBowler.ballsBowled)}</span>
            <span style={styles.td}>{currentBowler.maidens || 0}</span>
            <span style={styles.td}>{currentBowler.runsConceded}</span>
            <span style={{ ...styles.td, color: 'var(--emerald-400)', fontWeight: 700 }}>{currentBowler.wickets}</span>
            <span style={styles.td}>{ecoDisplay(currentBowler)}</span>
          </div>
        </div>
      )}

      {/* Recent balls */}
      {recentBalls.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={styles.sectionLabel}>Recent</div>
          <div style={styles.recentBalls}>
            {recentOvers.map((o, oi) => (
              <span key={oi} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                {oi > 0 && <span style={{ color: 'var(--text-3)', margin: '0 4px' }}>|</span>}
                {(o.balls || []).map((b, bi) => (
                  <span key={bi} style={ballStyle(b.label)}>
                    {b.label || '•'}
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Extras */}
      {current.extras && (
        <div style={styles.extrasRow}>
          <strong>Extras</strong>{' '}
          {totalExtras(current.extras)}{' '}
          <span style={{ color: 'var(--text-3)' }}>
            (b {current.extras.byes || 0}, lb {current.extras.legByes || 0},
            nb {current.extras.noBalls || 0}, wd {current.extras.wides || 0})
          </span>
        </div>
      )}
    </div>
  );
}

/* ================================================================
   SCORECARD TAB — full batter + bowler tables per innings
   ================================================================ */
function ScorecardTab({ scorecard, match }) {
  if (!scorecard) return <Notice title="No scorecard yet" sub="Available once the match starts." />;

  const innings = scorecard.innings || [];
  if (!innings.length) return <Notice title="Innings not started" sub="Waiting for the first ball." />;

  return (
    <div>
      {innings.map((inn, i) => (
        <InningsCard key={i} inn={inn} num={i + 1} />
      ))}
    </div>
  );
}

function InningsCard({ inn, num }) {
  const battersOut    = (inn.batters || []).filter(b => b.out || b.runs > 0 || b.ballsFaced > 0);
  const bowlersUsed   = (inn.bowlers || []).filter(b => b.ballsBowled > 0 || b.wickets > 0);

  return (
    <div style={{ marginBottom: 24 }}>
      {/* Innings header */}
      <div style={styles.innHeader}>
        <span style={styles.innTitle}>
          {inn.battingTeamName || `Innings ${num}`}
          {inn.superOver && <span style={styles.soTag}>SUPER OVER</span>}
        </span>
        <span style={styles.innScore}>
          {inn.totalRuns}/{inn.wickets}
          <span style={styles.innOvers}> ({fmtOvers(inn)} ov)</span>
        </span>
      </div>

      {/* Batting table */}
      <div style={styles.sectionCard}>
        <div style={{ ...styles.tableHeader, borderBottom: '1px solid var(--surface-3)', paddingBottom: 6, marginBottom: 4 }}>
          <span style={{ flex: 1, color: 'var(--text-3)', fontSize: '0.78rem', fontWeight: 600 }}>Batter</span>
          <span style={{ ...styles.th, color: 'var(--text-3)', fontSize: '0.78rem' }}>R</span>
          <span style={{ ...styles.th, color: 'var(--text-3)', fontSize: '0.78rem' }}>B</span>
          <span style={{ ...styles.th, color: 'var(--text-3)', fontSize: '0.78rem' }}>4s</span>
          <span style={{ ...styles.th, color: 'var(--text-3)', fontSize: '0.78rem' }}>6s</span>
          <span style={{ ...styles.th, color: 'var(--text-3)', fontSize: '0.78rem' }}>SR</span>
        </div>
        {battersOut.map((b, i) => {
          const sr = b.ballsFaced > 0 ? ((b.runs / b.ballsFaced) * 100).toFixed(2) : '0.00';
          return (
            <div key={i} style={{ ...styles.tableRow, borderBottom: '1px solid var(--surface-2)', paddingBottom: 8, marginBottom: 8 }}>
              <div style={{ flex: 1 }}>
                <div style={{ color: 'var(--text-0)', fontWeight: 600, fontSize: '0.92rem' }}>{b.playerName}</div>
                {b.dismissal && (
                  <div style={{ color: 'var(--text-3)', fontSize: '0.76rem', marginTop: 2 }}>
                    {dismissalText(b.dismissal)}
                  </div>
                )}
                {!b.dismissal && !b.out && (
                  <div style={{ color: 'var(--emerald-400)', fontSize: '0.76rem', marginTop: 2 }}>not out</div>
                )}
              </div>
              <span style={{ ...styles.td, fontWeight: 700, color: b.runs >= 50 ? '#f6c90e' : 'var(--text-0)' }}>{b.runs}</span>
              <span style={styles.td}>{b.ballsFaced}</span>
              <span style={styles.td}>{b.fours || 0}</span>
              <span style={styles.td}>{b.sixes || 0}</span>
              <span style={{ ...styles.td, color: srColor(parseFloat(sr)) }}>{sr}</span>
            </div>
          );
        })}

        {/* Extras + total */}
        {inn.extras && (
          <div style={{ ...styles.extrasRow, marginTop: 4 }}>
            <strong>Extras</strong>{' '}
            {totalExtras(inn.extras)}{' '}
            <span style={{ color: 'var(--text-3)', fontSize: '0.82rem' }}>
              (b {inn.extras.byes || 0}, lb {inn.extras.legByes || 0},
              nb {inn.extras.noBalls || 0}, wd {inn.extras.wides || 0})
            </span>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid var(--surface-3)', marginTop: 6 }}>
          <span style={{ fontWeight: 700, color: 'var(--text-0)' }}>Total</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-0)' }}>
            {inn.totalRuns}/{inn.wickets} ({fmtOvers(inn)} Ov)
          </span>
        </div>
      </div>

      {/* Bowling table */}
      {bowlersUsed.length > 0 && (
        <div style={{ ...styles.sectionCard, marginTop: 10 }}>
          <div style={{ ...styles.tableHeader, borderBottom: '1px solid var(--surface-3)', paddingBottom: 6, marginBottom: 4 }}>
            <span style={{ flex: 1, color: 'var(--text-3)', fontSize: '0.78rem', fontWeight: 600 }}>Bowler</span>
            <span style={{ ...styles.th, color: 'var(--text-3)', fontSize: '0.78rem' }}>O</span>
            <span style={{ ...styles.th, color: 'var(--text-3)', fontSize: '0.78rem' }}>M</span>
            <span style={{ ...styles.th, color: 'var(--text-3)', fontSize: '0.78rem' }}>R</span>
            <span style={{ ...styles.th, color: 'var(--text-3)', fontSize: '0.78rem' }}>W</span>
            <span style={{ ...styles.th, color: 'var(--text-3)', fontSize: '0.78rem' }}>ECO</span>
          </div>
          {bowlersUsed.map((b, i) => (
            <div key={i} style={{ ...styles.tableRow, borderBottom: i < bowlersUsed.length - 1 ? '1px solid var(--surface-2)' : 'none', paddingBottom: 6, marginBottom: 6 }}>
              <span style={{ flex: 1, color: 'var(--text-0)', fontSize: '0.92rem' }}>{b.playerName}</span>
              <span style={styles.td}>{oversDisplay(b.ballsBowled)}</span>
              <span style={styles.td}>{b.maidens || 0}</span>
              <span style={styles.td}>{b.runsConceded}</span>
              <span style={{ ...styles.td, fontWeight: 700, color: b.wickets > 0 ? 'var(--emerald-400)' : 'var(--text-0)' }}>{b.wickets}</span>
              <span style={{ ...styles.td, color: ecoColor(b) }}>{ecoDisplay(b)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ================================================================
   SQUADS TAB
   ================================================================ */
function SquadsTab({ match, scorecard }) {
  const [side, setSide] = useState('A');
  const teamA = match.teamAName || match.teamAShortName;
  const teamB = match.teamBName || match.teamBShortName;

  const squad = (match.squad || []).filter(p => p.teamSide === side);
  const playingXi = scorecard
    ? (side === 'A' ? scorecard.teamA?.playingXi : scorecard.teamB?.playingXi) || []
    : [];
  const xi  = squad.filter(p => playingXi.includes(p.playerId));
  const bench = squad.filter(p => !playingXi.includes(p.playerId));

  const ROLE_ORDER = ['WICKET_KEEPER', 'BATSMAN', 'ALL_ROUNDER', 'BOWLER'];
  const ROLE_LABEL = { WICKET_KEEPER: 'WK', BATSMAN: 'BAT', ALL_ROUNDER: 'AR', BOWLER: 'BOWL' };
  const ROLE_COLOR = { WICKET_KEEPER: '#4fc3f7', BATSMAN: '#81c784', ALL_ROUNDER: '#ffb74d', BOWLER: '#f48fb1' };

  const grouped = {};
  xi.forEach(p => { (grouped[p.role] = grouped[p.role] || []).push(p); });

  return (
    <div>
      {/* Team toggle */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {[['A', teamA], ['B', teamB]].map(([s, name]) => (
          <button key={s} onClick={() => setSide(s)}
                  style={{ ...styles.teamToggle, ...(side === s ? styles.teamToggleActive : {}) }}>
            {name}
          </button>
        ))}
      </div>

      {xi.length > 0 && (
        <>
          <div style={styles.sectionLabel}>Playing XI</div>
          <div style={styles.sectionCard}>
            {ROLE_ORDER.filter(r => grouped[r]?.length).map(role => (
              <div key={role}>
                <div style={styles.roleLabel}>
                  <span style={{ ...styles.roleDot, background: ROLE_COLOR[role] }} />
                  {ROLE_LABEL[role]}
                </div>
                {grouped[role].map(p => (
                  <div key={p.playerId} style={styles.playerRow}>
                    <span style={styles.playerName}>{p.name}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      {bench.length > 0 && (
        <>
          <div style={{ ...styles.sectionLabel, marginTop: 16 }}>Squad</div>
          <div style={styles.sectionCard}>
            {bench.map(p => (
              <div key={p.playerId} style={styles.playerRow}>
                <span style={styles.playerName}>{p.name}</span>
                <span style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>
                  {ROLE_LABEL[p.role] || p.role}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {squad.length === 0 && (
        <Notice title="Squad not available" sub="Squad will appear once the match is confirmed." />
      )}
    </div>
  );
}

/* ================================================================
   Shared components
   ================================================================ */
function Notice({ title, sub }) {
  return (
    <div style={{ padding: '48px 0', textAlign: 'center' }}>
      <div style={{ color: 'var(--text-1)', fontWeight: 600, fontSize: '1rem' }}>{title}</div>
      {sub && <div style={{ color: 'var(--text-3)', fontSize: '0.86rem', marginTop: 6 }}>{sub}</div>}
    </div>
  );
}

/* ================================================================
   Helpers
   ================================================================ */
function fmtOvers(inn) {
  if (!inn) return '0.0';
  if (typeof inn.overs === 'number') return String(inn.overs);
  const overs = Array.isArray(inn.overs) ? inn.overs : [];
  if (!overs.length) return '0.0';
  const completed = overs.filter(o => o.closed).length;
  const last = overs[overs.length - 1];
  if (last.closed) return `${completed}.0`;
  const legal = Array.isArray(last.balls)
    ? last.balls.filter(b => !b.extraType || (b.extraType !== 'WIDE' && b.extraType !== 'NO_BALL')).length
    : (last.legalBalls || 0);
  return `${completed}.${legal}`;
}

function calcCRR(inn) {
  const overs = parseFloat(fmtOvers(inn));
  if (!overs) return '0.00';
  return ((inn.totalRuns || 0) / overs).toFixed(2);
}

function oversDisplay(balls) {
  if (!balls) return '0';
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function ecoDisplay(b) {
  if (!b.ballsBowled) return '—';
  const o = b.ballsBowled / 6;
  return (b.runsConceded / o).toFixed(2);
}

function ecoColor(b) {
  if (!b.ballsBowled) return 'var(--text-2)';
  const eco = b.runsConceded / (b.ballsBowled / 6);
  if (eco <= 6) return 'var(--emerald-400)';
  if (eco <= 9) return 'var(--text-1)';
  return '#ef4444';
}

function srColor(sr) {
  if (sr >= 150) return '#f6c90e';
  if (sr >= 100) return 'var(--emerald-400)';
  if (sr >= 70)  return 'var(--text-1)';
  return '#ef4444';
}

function totalExtras(e) {
  return (e.byes || 0) + (e.legByes || 0) + (e.noBalls || 0) + (e.wides || 0) + (e.penalty || 0);
}

function dismissalText(dis) {
  if (!dis) return '';
  switch (dis.type) {
    case 'BOWLED':    return `b ${dis.bowlerName || ''}`;
    case 'CAUGHT':    return `c ${dis.fielderName || ''} b ${dis.bowlerName || ''}`;
    case 'LBW':       return `lbw b ${dis.bowlerName || ''}`;
    case 'RUN_OUT':   return `run out (${dis.fielderName || ''})`;
    case 'STUMPED':   return `st ${dis.fielderName || ''} b ${dis.bowlerName || ''}`;
    case 'HIT_WICKET':return `hit wicket b ${dis.bowlerName || ''}`;
    default:          return dis.type?.toLowerCase().replace('_', ' ') || '';
  }
}

function getShortName(name, shortA, shortB, match) {
  if (!name) return '';
  if (name === match.teamAName || name === match.teamAShortName) return shortA;
  if (name === match.teamBName || name === match.teamBShortName) return shortB;
  return name.split(' ').map(w => w[0]).join('').slice(0, 4).toUpperCase();
}

function ballStyle(label) {
  if (!label) return styles.ball;
  if (label === 'W')  return { ...styles.ball, background: '#dc2626', color: '#fff', fontWeight: 700 };
  if (label.includes('6')) return { ...styles.ball, background: '#16a34a', color: '#fff', fontWeight: 700 };
  if (label.includes('4')) return { ...styles.ball, background: '#2563eb', color: '#fff', fontWeight: 700 };
  if (label.startsWith('nb') || label.startsWith('wd')) return { ...styles.ball, background: '#ca8a04', color: '#fff' };
  if (label === '•' || label === '0') return { ...styles.ball, background: 'var(--surface-3)', color: 'var(--text-2)' };
  return { ...styles.ball, background: 'var(--surface-2)', color: 'var(--text-0)' };
}

function fmtMatchTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      weekday: 'short', day: '2-digit', month: 'short',
      hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
    });
  } catch { return iso; }
}

/* ================================================================
   Styles
   ================================================================ */
const styles = {
  header: {
    background: 'linear-gradient(135deg, #1a3a1a 0%, #0f2b0f 100%)',
    padding: '16px 16px 12px',
    borderBottom: '1px solid var(--surface-3)',
  },
  headerTitle: {
    color: '#fff',
    fontSize: '0.95rem',
    fontWeight: 600,
    lineHeight: 1.4,
    marginBottom: 8,
  },
  headerMeta: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  metaChip: {
    background: 'rgba(255,255,255,0.1)',
    color: 'rgba(255,255,255,0.75)',
    fontSize: '0.76rem',
    padding: '2px 8px',
    borderRadius: 20,
    border: '1px solid rgba(255,255,255,0.15)',
  },
  scoreStrip: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 16,
    alignItems: 'center',
  },
  scoreItem: {
    display: 'flex',
    alignItems: 'baseline',
    gap: 6,
  },
  scoreTeam: {
    fontSize: '0.85rem',
    fontWeight: 700,
    fontFamily: 'var(--font-display)',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  scoreRuns: {
    fontFamily: 'var(--font-mono)',
    fontSize: '1.3rem',
    fontWeight: 800,
  },
  scoreOvers: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: '0.82rem',
  },
  crrBadge: {
    background: 'rgba(16,185,129,0.2)',
    color: 'var(--emerald-400)',
    fontSize: '0.75rem',
    fontWeight: 700,
    padding: '1px 6px',
    borderRadius: 8,
    border: '1px solid rgba(16,185,129,0.3)',
  },
  resultLine: {
    color: '#f6c90e',
    fontSize: '0.88rem',
    fontWeight: 600,
    width: '100%',
    marginTop: 4,
  },
  tabBar: {
    display: 'flex',
    background: 'var(--surface-1)',
    borderBottom: '1px solid var(--surface-3)',
    position: 'sticky',
    top: 0,
    zIndex: 10,
  },
  tabBtn: {
    flex: 1,
    padding: '12px 0',
    background: 'none',
    border: 'none',
    borderBottom: '2px solid transparent',
    color: 'var(--text-2)',
    fontSize: '0.88rem',
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    transition: 'all 0.15s',
  },
  tabActive: {
    color: 'var(--emerald-400)',
    borderBottomColor: 'var(--emerald-400)',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: '50%',
    background: '#ef4444',
    animation: 'pulse 1.5s infinite',
  },
  sectionCard: {
    background: 'var(--surface-1)',
    border: '1px solid var(--surface-3)',
    borderRadius: 10,
    padding: '12px 14px',
    marginTop: 12,
  },
  sectionLabel: {
    fontSize: '0.72rem',
    fontWeight: 800,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    color: 'var(--text-3)',
    marginTop: 16,
    marginBottom: 2,
  },
  tableHeader: {
    display: 'flex',
    alignItems: 'center',
    paddingBottom: 8,
    marginBottom: 4,
  },
  tableRow: {
    display: 'flex',
    alignItems: 'center',
    paddingBottom: 10,
    marginBottom: 2,
  },
  th: {
    width: 44,
    textAlign: 'right',
    color: 'var(--text-3)',
    fontSize: '0.78rem',
    fontWeight: 600,
  },
  td: {
    width: 44,
    textAlign: 'right',
    fontFamily: 'var(--font-mono)',
    fontSize: '0.88rem',
    color: 'var(--text-1)',
  },
  innHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    padding: '14px 0 4px',
    borderBottom: '1px solid var(--surface-3)',
    marginBottom: 0,
  },
  innTitle: {
    fontFamily: 'var(--font-display)',
    fontSize: '1rem',
    fontWeight: 700,
    color: 'var(--text-0)',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  innScore: {
    fontFamily: 'var(--font-mono)',
    fontSize: '1.15rem',
    fontWeight: 800,
    color: '#fff',
  },
  innOvers: {
    fontSize: '0.82rem',
    color: 'var(--text-3)',
    fontWeight: 400,
  },
  soTag: {
    background: '#dc2626',
    color: '#fff',
    fontSize: '0.68rem',
    fontWeight: 800,
    padding: '1px 6px',
    borderRadius: 4,
    letterSpacing: '0.06em',
  },
  extrasRow: {
    fontSize: '0.86rem',
    color: 'var(--text-1)',
    padding: '6px 0',
  },
  recentBalls: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    flexWrap: 'wrap',
    marginTop: 6,
  },
  ball: {
    width: 30,
    height: 30,
    borderRadius: '50%',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '0.78rem',
    fontWeight: 700,
    fontFamily: 'var(--font-mono)',
    background: 'var(--surface-2)',
    color: 'var(--text-0)',
    flexShrink: 0,
  },
  superOverBadge: {
    background: '#dc2626',
    color: '#fff',
    fontSize: '0.78rem',
    fontWeight: 800,
    letterSpacing: '0.08em',
    padding: '4px 12px',
    borderRadius: 6,
    display: 'inline-block',
    marginBottom: 12,
    marginTop: 12,
  },
  teamToggle: {
    flex: 1,
    padding: '8px 0',
    border: '1px solid var(--surface-3)',
    borderRadius: 8,
    background: 'var(--surface-1)',
    color: 'var(--text-2)',
    fontSize: '0.88rem',
    fontWeight: 600,
    cursor: 'pointer',
  },
  teamToggleActive: {
    background: 'var(--emerald-500)',
    color: '#fff',
    borderColor: 'var(--emerald-500)',
  },
  roleLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: '0.74rem',
    fontWeight: 700,
    color: 'var(--text-3)',
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    padding: '6px 0 4px',
  },
  roleDot: {
    width: 8,
    height: 8,
    borderRadius: '50%',
  },
  playerRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '7px 0',
    borderBottom: '1px solid var(--surface-2)',
  },
  playerName: {
    color: 'var(--text-0)',
    fontSize: '0.92rem',
  },
};