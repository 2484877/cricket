import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Shell from '../../components/Shell';
import { Spinner, StatusBadge, Empty } from '../../components/UI';
import RewardedAdModal from '../../components/RewardedAdModal';
import TeamPreview from './TeamPreview';
import { contestApi, matchApi, scorecardApi, teamApi } from '../../api/endpoints';
import { fmtDateTime } from '../../utils/format';
import { useToast } from '../../context/ToastContext';

/* ── Countdown timer hook ─────────────────────────────────────── */
function useCountdown(targetIso) {
  const [diff, setDiff] = useState(0);
  useEffect(() => {
    if (!targetIso) return;
    const tick = () => setDiff(new Date(targetIso) - new Date());
    tick();
    const h = setInterval(tick, 1000);
    return () => clearInterval(h);
  }, [targetIso]);
  return diff;
}

function fmtCountdown(ms) {
  if (ms <= 0) return 'Starting soon…';
  const s  = Math.floor(ms / 1000);
  const d  = Math.floor(s / 86400);
  const h  = Math.floor((s % 86400) / 3600);
  const m  = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (d > 0) return `${d}d ${pad(h)}h ${pad(m)}m ${pad(ss)}s`;
  return `${pad(h)}:${pad(m)}:${pad(ss)}`;
}

export default function MatchDetail() {
  const { id } = useParams();
  const toast = useToast();

  const [match,      setMatch]      = useState(null);
  const [contests,   setContests]   = useState([]);
  const [teams,      setTeams]      = useState([]);
  const [tab,        setTab]        = useState('contests');
  const [scorecard,  setScorecard]  = useState(null);
  const [leaderboardCache, setLeaderboardCache] = useState({});
  const [joining,    setJoining]    = useState(null);
  const [previewTeam,setPreviewTeam]= useState(null);

  const pollRef = useRef(null);
  const countdown = useCountdown(match?.startsAt);

  /* ── Initial load ── */
  useEffect(() => {
    matchApi.get(id).then(setMatch).catch(() => setMatch({ error: true }));
    contestApi.listForMatch(id).then(setContests).catch(() => setContests([]));
    teamApi.listForMatch(id).then(setTeams).catch(() => setTeams([]));
  }, [id]);

  /* ── Scorecard polling ── */
  useEffect(() => {
    clearInterval(pollRef.current);
    if (!match) return;
    // Fetch immediately for LIVE and COMPLETED
    if (match.status === 'LIVE' || match.status === 'COMPLETED') {
      scorecardApi.get(id).then(setScorecard).catch(() => {});
    }
    // Keep polling when LIVE
    if (match.status === 'LIVE') {
      pollRef.current = setInterval(() => {
        scorecardApi.get(id).then(setScorecard).catch(() => {});
      }, 30_000);
    }
    return () => clearInterval(pollRef.current);
  }, [match?.status, id]);

  /* ── Leaderboard polling ── */
  useEffect(() => {
    if (!match || match.status === 'UPCOMING') return;
    if (tab !== 'contests') return;
    let cancelled = false;
    const tick = async () => {
      for (const c of contests) {
        try {
          const lb = await contestApi.leaderboard(c.id, 10);
          if (!cancelled) setLeaderboardCache((p) => ({ ...p, [c.id]: lb }));
        } catch {}
      }
    };
    tick();
    const h = setInterval(tick, 30_000);
    return () => { cancelled = true; clearInterval(h); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.status, contests.length, tab]);

  if (!match) return <Shell><Spinner /></Shell>;
  if (match.error) return <Shell><Empty title="Match not found" /></Shell>;

  const isBeforeStart = match.status === 'UPCOMING';

  const playersByIdMap = {};
  (match.squad || []).forEach((p) => { playersByIdMap[p.playerId] = p; });

  const playerPointsMap = buildPlayerPointsFromScorecard(scorecard);

  /* ── Join flow ── */
  const openJoin = (contest) => {
    if (teams.length === 0) { toast.error('Create a team first'); return; }
    setJoining({ contest, step: 'ad', teamId: teams[0].id });
  };
  const onAdComplete = async () => {
    try {
      const { adViewToken } = await contestApi.issueAdToken(joining.contest.id);
      setJoining((j) => ({ ...j, step: 'pickTeam', adViewToken }));
    } catch (e) { toast.error(e.message); setJoining(null); }
  };
  const confirmJoin = async () => {
    try {
      await contestApi.join({
        contestId: joining.contest.id,
        teamId: joining.teamId,
        adViewToken: joining.adViewToken,
      });
      toast.success(`Joined ${joining.contest.name}`);
      setJoining(null);
      contestApi.listForMatch(id).then(setContests);
    } catch (e) { toast.error(e.message); }
  };

  return (
    <Shell>
      {/* ── Hero ── */}
      <div className="match-hero">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <span className="eyebrow">{match.format || 'Match'}</span>
          <StatusBadge status={match.status} />
        </div>
        <div className="teams-big" style={{ marginTop: 12 }}>
          {match.teamAName || match.teamAShortName}{' '}
          <em style={{ color: 'var(--text-3)', fontStyle: 'italic' }}>vs</em>{' '}
          {match.teamBName || match.teamBShortName}
        </div>
        <div className="meta">
          {match.venue && <span><strong>{match.venue}</strong></span>}
          {!isBeforeStart && (
            <span>Started <strong>{fmtDateTime(match.startsAt)}</strong></span>
          )}
          {match.squad && <span>Squad <strong>{match.squad.length}</strong></span>}
        </div>

        {/* Countdown for upcoming matches */}
        {isBeforeStart && (
          <div style={heroCountdownStyle}>
            <span style={heroCountdownLabel}>Match starts in</span>
            <span style={heroCountdownTimer}>{fmtCountdown(countdown)}</span>
            <span style={heroCountdownDate}>{fmtDateTime(match.startsAt)}</span>
          </div>
        )}
      </div>

      {/* ── Tabs — all three always present, Scorecard is an in-page tab ── */}
      <div className="tabs">
        <button className={`tab ${tab === 'contests' ? 'active' : ''}`} onClick={() => setTab('contests')}>
          Contests
        </button>
        <button className={`tab ${tab === 'teams' ? 'active' : ''}`} onClick={() => setTab('teams')}>
          My Teams
        </button>
        <button className={`tab ${tab === 'score' ? 'active' : ''}`} onClick={() => setTab('score')}>
          Scorecard
        </button>
      </div>

      {/* ══════════════════════════════════════
          Tab: Contests
          ══════════════════════════════════════ */}
      {tab === 'contests' && (
        <>
          <div className="section-title">
            <h2>Open contests</h2>
            <span className="hint">{contests.length} available</span>
          </div>

          {contests.length === 0 && (
            <Empty title="No contests yet" hint="An admin can create one from the dashboard." />
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {contests.map((c) => (
              <div key={c.id} className="card hover">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, flexWrap: 'wrap' }}>
                  <div>
                    <h3 style={{ marginBottom: 4 }}>{c.name}</h3>
                    <p style={{ color: 'var(--text-2)', fontSize: '0.92rem' }}>
                      {c.description || 'Free-entry contest'}
                    </p>
                    <div style={{ display: 'flex', gap: 18, marginTop: 12, fontSize: '0.85rem', flexWrap: 'wrap' }}>
                      <span className="mono" style={{ color: 'var(--gold)' }}>
                        Pool size {c.currentSize}{c.sizeLocked ? ' 🔒' : ''}
                      </span>
                      <span className="mono" style={{ color: 'var(--text-2)' }}>
                        {c.participantCount}/{c.currentSize} joined
                      </span>
                      <Link to={`/contests/${c.id}/leaderboard`}
                            style={{ color: 'var(--emerald-400)', fontSize: '0.85rem' }}>
                        View prize breakup →
                      </Link>
                      <span className="badge upcoming">FREE</span>
                    </div>
                    {c.announcements?.length > 0 && (
                      <div style={{
                        marginTop: 10, padding: '6px 10px',
                        background: 'rgba(217,119,6,0.1)', borderLeft: '2px solid var(--gold)',
                        borderRadius: 'var(--r-sm)', fontSize: '0.82rem', color: 'var(--text-1)',
                      }}>
                        📣 {c.announcements[c.announcements.length - 1].message}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {isBeforeStart && c.status === 'OPEN' && (
                      <button className="btn btn-primary" onClick={() => openJoin(c)}>
                        Join contest
                      </button>
                    )}
                    <Link to={`/contests/${c.id}/leaderboard`} className="btn btn-ghost">
                      Leaderboard
                    </Link>
                  </div>
                </div>

                {/* Mini live leaderboard */}
                {leaderboardCache[c.id]?.length > 0 && (
                  <table style={{ marginTop: 16 }}>
                    <thead>
                      <tr>
                        <th style={{ width: 60 }}>Rank</th>
                        <th>Player</th><th>Team</th>
                        <th style={{ textAlign: 'right' }}>Pts</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaderboardCache[c.id].slice(0, 5).map((row) => (
                        <tr key={`${c.id}-${row.userId}`}>
                          <td>
                            <span className={`rank-cell ${row.rank <= 3 ? `r${row.rank}` : 'norm'}`}>
                              {row.rank}
                            </span>
                          </td>
                          <td>{row.username}</td>
                          <td style={{ color: 'var(--text-2)' }}>{row.teamName}</td>
                          <td className="mono" style={{ textAlign: 'right', color: 'var(--emerald-400)' }}>
                            {row.points.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* ══════════════════════════════════════
          Tab: My Teams
          ══════════════════════════════════════ */}
      {tab === 'teams' && (
        <>
          <div className="section-title">
            <h2>Your teams</h2>
            {isBeforeStart && (
              <Link to={`/matches/${id}/team/new`} className="btn btn-primary">+ Create team</Link>
            )}
          </div>

          {teams.length === 0 && (
            <Empty
              title="No teams yet"
              hint={isBeforeStart
                ? 'Build your first 11 to join contests.'
                : 'Match started — team creation closed.'}
            />
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
            {teams.map((t) => (
              <div key={t.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <h3>{t.teamName}</h3>
                  <span className="badge gold mono">{t.points?.toFixed(1) || '0.0'} pts</span>
                </div>
                <p style={{ color: 'var(--text-3)', marginTop: 6, fontSize: '0.85rem' }}>
                  11 players · captain &amp; vice-captain set
                </p>
                <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ color: 'var(--emerald-400)' }}
                    onClick={() => setPreviewTeam(t)}
                  >
                    👁 Preview
                  </button>
                  {isBeforeStart && (
                    <Link to={`/matches/${id}/team/${t.id}`} className="btn btn-ghost btn-sm">
                      ✏ Edit
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ══════════════════════════════════════
          Tab: Scorecard — inline Cricbuzz-style
          ══════════════════════════════════════ */}
      {tab === 'score' && (
        <ScorecardInline match={match} scorecard={scorecard} countdown={countdown} contests={contests} />
      )}

      {/* ── Team Preview modal ── */}
      {previewTeam && (
        <TeamPreview
          match={match}
          team={{
            teamName: previewTeam.teamName,
            captainId: previewTeam.captainId,
            viceCaptainId: previewTeam.viceCaptainId,
            playerIds: previewTeam.playerIds || [],
          }}
          players={(previewTeam.playerIds || []).map((pid) => {
            const sp = playersByIdMap[pid];
            if (!sp) return null;
            return { ...sp, points: playerPointsMap[pid] || 0 };
          }).filter(Boolean)}
          onClose={() => setPreviewTeam(null)}
        />
      )}

      {/* ── Rewarded-ad gate ── */}
      <RewardedAdModal
        open={!!joining && joining.step === 'ad'}
        contestName={joining?.contest?.name}
        onCancel={() => setJoining(null)}
        onComplete={onAdComplete}
      />

      {/* ── Pick-team modal ── */}
      {joining && joining.step === 'pickTeam' && (
        <div className="modal-backdrop" onClick={() => setJoining(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Pick a team</h3>
            <p style={{ color: 'var(--text-2)', marginBottom: 14 }}>
              Which team do you want to enter into <strong>{joining.contest.name}</strong>?
            </p>
            {teams.map((t) => (
              <label key={t.id} style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '10px 12px', border: '1px solid var(--line-1)',
                borderRadius: 10, marginBottom: 8, cursor: 'pointer',
                background: joining.teamId === t.id ? 'rgba(31,170,89,0.08)' : 'transparent',
                borderColor: joining.teamId === t.id ? 'var(--line-emerald)' : 'var(--line-1)',
              }}>
                <input type="radio" checked={joining.teamId === t.id}
                       onChange={() => setJoining((j) => ({ ...j, teamId: t.id }))}
                       style={{ accentColor: 'var(--emerald-500)' }} />
                <span style={{ color: 'var(--text-0)' }}>{t.teamName}</span>
              </label>
            ))}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
              <button className="btn btn-ghost" onClick={() => setJoining(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={confirmJoin}>Confirm entry</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}

/* ================================================================
   Countdown hero styles
   ================================================================ */
const heroCountdownStyle = {
  marginTop: 14,
  padding: '12px 14px',
  background: 'rgba(16,185,129,0.08)',
  border: '1px solid rgba(16,185,129,0.2)',
  borderRadius: 10,
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
};
const heroCountdownLabel = {
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: 'var(--text-3)',
};
const heroCountdownTimer = {
  fontFamily: 'var(--font-mono)',
  fontSize: '1.6rem',
  fontWeight: 800,
  color: 'var(--emerald-400)',
  letterSpacing: '0.04em',
};
const heroCountdownDate = {
  fontSize: '0.8rem',
  color: 'var(--text-3)',
};

/* ================================================================
   Inline Scorecard component (Cricbuzz-style, stays within the tab)
   ================================================================ */
function ScorecardInline({ match, scorecard, countdown, contests }) {
  const [scTab, setScTab] = useState('live');

  const isUpcoming  = match.status === 'UPCOMING';
  const isLive      = match.status === 'LIVE';

  // Collect all announcements across all contests, newest-first
  const allAnnouncements = (contests || [])
    .flatMap(c => (c.announcements || []).map(a => ({
      ...a,
      contestName: c.name,
    })))
    .sort((a, b) => new Date(b.postedAt) - new Date(a.postedAt));

  return (
    <div style={{ marginTop: 12 }}>
      {/* Cricbuzz-style sub-tabs: Live · Scorecard · Squads */}
      <div style={scStyles.subTabBar}>
        {['live', 'scorecard', 'squads'].map((t) => (
          <button key={t} style={{ ...scStyles.subTab, ...(scTab === t ? scStyles.subTabActive : {}) }}
                  onClick={() => setScTab(t)}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
            {t === 'live' && isLive && <span style={scStyles.livePulse} />}
          </button>
        ))}
      </div>

      {/* ── Live sub-tab ── */}
      {scTab === 'live' && (
        <div>
          {isUpcoming && (
            <UpcomingPlaceholder match={match} countdown={countdown} announcements={allAnnouncements} />
          )}
          {!isUpcoming && !scorecard && (
            <div style={{ padding: '40px 0', textAlign: 'center' }}><Spinner /></div>
          )}
          {!isUpcoming && scorecard && (
            <LiveView scorecard={scorecard} match={match} announcements={allAnnouncements} />
          )}
        </div>
      )}

      {/* ── Scorecard sub-tab ── */}
      {scTab === 'scorecard' && (
        <div>
          {isUpcoming && <UpcomingPlaceholder match={match} countdown={countdown} announcements={allAnnouncements} />}
          {!isUpcoming && !scorecard && <div style={{ padding: '40px 0', textAlign: 'center' }}><Spinner /></div>}
          {!isUpcoming && scorecard && <FullScorecard scorecard={scorecard} />}
        </div>
      )}

      {/* ── Squads sub-tab ── */}
      {scTab === 'squads' && <SquadsView match={match} scorecard={scorecard} />}
    </div>
  );
}

/* ── Upcoming placeholder with countdown + admin announcements ── */
function UpcomingPlaceholder({ match, countdown, announcements }) {
  return (
    <div style={{ padding: '16px 0' }}>
      <div style={scStyles.upcomingBox}>
        <div style={scStyles.upcomingEmoji}>🏏</div>
        <div style={scStyles.upcomingTitle}>
          {match.teamAShortName || match.teamAName} vs {match.teamBShortName || match.teamBName}
        </div>
        <div style={scStyles.upcomingVenue}>
          {match.venue || 'Venue TBC'}
          {match.tournamentName && <span> · {match.tournamentName}</span>}
        </div>

        {/* Live countdown */}
        <div style={scStyles.countdownBlock}>
          <div style={scStyles.cdLabel}>Match starts in</div>
          <div style={scStyles.cdTimer}>{fmtCountdown(countdown)}</div>
          <div style={scStyles.cdDate}>{fmtDateTime(match.startsAt)}</div>
        </div>

        {/* Admin announcements — show if any exist, otherwise default notice */}
        {announcements && announcements.length > 0 ? (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {announcements.map((a, i) => (
              <AnnouncementCard key={i} announcement={a} />
            ))}
          </div>
        ) : (
          <div style={scStyles.announcementBox}>
            <span style={{ fontSize: '1rem' }}>📢</span>
            <span style={{ color: 'var(--text-2)', fontSize: '0.88rem' }}>
              Toss and playing XI will be announced before the match.
              Scorecard will appear once the first ball is bowled.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Live view: current batters + bowler + recent balls ── */
function LiveView({ scorecard, match, announcements }) {
  const innings = scorecard.innings || [];
  const current = innings.find((i) => !i.closed) || innings[innings.length - 1];
  if (!current) {
    return (
      <div style={scStyles.upcomingBox}>
        <div style={scStyles.upcomingEmoji}>🏏</div>
        <div style={scStyles.upcomingTitle}>Innings not yet started</div>
        <div style={scStyles.announcementBox}>
          <span>📢</span>
          <span style={{ color: 'var(--text-2)', fontSize: '0.88rem' }}>
            Waiting for the first ball. Playing XI and toss details will appear here.
          </span>
        </div>
      </div>
    );
  }

  const striker    = current.batters?.[current.strikerIdx];
  const nonStriker = current.batters?.[current.nonStrikerIdx];
  const currentBowler = (current.bowlers || []).find(b => b.playerId === current.currentBowlerId);
  const recentOvers   = (current.overs || []).slice(-2);

  return (
    <div>
      {current.superOver && (
        <div style={scStyles.soTag}>SUPER OVER</div>
      )}

      {/* Innings score summary */}
      <div style={scStyles.innsScoreRow}>
        <span style={scStyles.innsTeam}>{current.battingTeamName}</span>
        <span style={scStyles.innsRuns}>{current.totalRuns}/{current.wickets}</span>
        <span style={scStyles.innsOvers}>({fmtOvers(current)} ov)</span>
        <span style={scStyles.crrBadge}>CRR: {calcCRR(current)}</span>
      </div>

      {/* Batter table */}
      <div style={scStyles.card}>
        <div style={scStyles.tableHead}>
          <span style={{ flex: 1, color: 'var(--text-3)', fontSize: '0.78rem' }}>Batter</span>
          {['R','B','4s','6s','SR'].map(h => (
            <span key={h} style={scStyles.th}>{h}</span>
          ))}
        </div>
        {[striker, nonStriker].filter(Boolean).map((b, i) => {
          const isStriker = i === 0;
          const sr = b.ballsFaced > 0 ? ((b.runs / b.ballsFaced) * 100).toFixed(2) : '0.00';
          return (
            <div key={b.playerId} style={scStyles.tableRow}>
              <span style={{ flex: 1, fontWeight: isStriker ? 700 : 400, color: 'var(--text-0)', fontSize: '0.9rem' }}>
                {b.playerName}{isStriker ? ' *' : ''}
              </span>
              <span style={scStyles.td}>{b.runs}</span>
              <span style={scStyles.td}>{b.ballsFaced}</span>
              <span style={scStyles.td}>{b.fours || 0}</span>
              <span style={scStyles.td}>{b.sixes || 0}</span>
              <span style={{ ...scStyles.td, color: srColor(parseFloat(sr)) }}>{sr}</span>
            </div>
          );
        })}
      </div>

      {/* Bowler table */}
      {currentBowler && (
        <div style={{ ...scStyles.card, marginTop: 10 }}>
          <div style={scStyles.tableHead}>
            <span style={{ flex: 1, color: 'var(--text-3)', fontSize: '0.78rem' }}>Bowler</span>
            {['O','M','R','W','ECO'].map(h => (
              <span key={h} style={scStyles.th}>{h}</span>
            ))}
          </div>
          <div style={scStyles.tableRow}>
            <span style={{ flex: 1, fontWeight: 700, color: 'var(--text-0)', fontSize: '0.9rem' }}>
              {currentBowler.playerName} *
            </span>
            <span style={scStyles.td}>{oversDisp(currentBowler.ballsBowled)}</span>
            <span style={scStyles.td}>{currentBowler.maidens || 0}</span>
            <span style={scStyles.td}>{currentBowler.runsConceded}</span>
            <span style={{ ...scStyles.td, color: 'var(--emerald-400)', fontWeight: 700 }}>{currentBowler.wickets}</span>
            <span style={{ ...scStyles.td, color: ecoColor(currentBowler) }}>{ecoDisp(currentBowler)}</span>
          </div>
        </div>
      )}

      {/* Recent balls */}
      {recentOvers.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={scStyles.recentLabel}>Recent</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
            {recentOvers.map((o, oi) => (
              <span key={oi} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                {oi > 0 && <span style={{ color: 'var(--text-3)', margin: '0 4px' }}>|</span>}
                {(o.balls || []).map((b, bi) => (
                  <span key={bi} style={ballDotStyle(b.label)}>{b.label || '•'}</span>
                ))}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Extras */}
      {current.extras && (
        <div style={scStyles.extras}>
          <strong>Extras {totalExtras(current.extras)}</strong>{' '}
          <span style={{ color: 'var(--text-3)', fontSize: '0.82rem' }}>
            (b {current.extras.byes || 0}, lb {current.extras.legByes || 0},
            nb {current.extras.noBalls || 0}, wd {current.extras.wides || 0})
          </span>
        </div>
      )}

      {/* Admin announcements */}
      {announcements && announcements.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <div style={scStyles.recentLabel}>📢 Announcements</div>
          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {announcements.map((a, i) => (
              <AnnouncementCard key={i} announcement={a} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Full scorecard ── */
function FullScorecard({ scorecard }) {
  const innings = scorecard.innings || [];
  if (!innings.length) return (
    <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--text-3)' }}>
      Waiting for the first ball…
    </div>
  );
  return (
    <div>
      {innings.map((inn, i) => <InningsCard key={i} inn={inn} />)}
    </div>
  );
}

function InningsCard({ inn }) {
  const battersPlayed = (inn.batters || []).filter(b => b.out || b.runs > 0 || b.ballsFaced > 0);
  const bowlersUsed   = (inn.bowlers || []).filter(b => b.ballsBowled > 0);
  return (
    <div style={{ marginBottom: 24 }}>
      {/* Innings header */}
      <div style={scStyles.innHeader}>
        <span style={scStyles.innName}>
          {inn.battingTeamName}
          {inn.superOver && <span style={scStyles.soTagSmall}>SUPER OVER</span>}
        </span>
        <span style={scStyles.innScore}>
          {inn.totalRuns}/{inn.wickets}
          <span style={{ fontSize: '0.82rem', color: 'var(--text-3)', fontWeight: 400 }}>
            {' '}({fmtOvers(inn)} ov)
          </span>
        </span>
      </div>
      {/* Batting */}
      <div style={scStyles.card}>
        <div style={{ ...scStyles.tableHead, borderBottom: '1px solid var(--surface-3)', paddingBottom: 6 }}>
          <span style={{ flex: 1, color: 'var(--text-3)', fontSize: '0.76rem', fontWeight: 600 }}>Batter</span>
          {['R','B','4s','6s','SR'].map(h => <span key={h} style={{ ...scStyles.th, color: 'var(--text-3)', fontSize: '0.76rem' }}>{h}</span>)}
        </div>
        {battersPlayed.map((b, i) => {
          const sr = b.ballsFaced > 0 ? ((b.runs / b.ballsFaced) * 100).toFixed(2) : '0.00';
          return (
            <div key={i} style={{ ...scStyles.tableRow, borderBottom: '1px solid var(--surface-2)', paddingBottom: 8, marginBottom: 6 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-0)' }}>{b.playerName}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: 1 }}>
                  {b.dismissal ? dismissalText(b.dismissal) : <span style={{ color: 'var(--emerald-400)' }}>not out</span>}
                </div>
              </div>
              <span style={{ ...scStyles.td, fontWeight: 700, color: b.runs >= 50 ? '#f6c90e' : 'var(--text-0)' }}>{b.runs}</span>
              <span style={scStyles.td}>{b.ballsFaced}</span>
              <span style={scStyles.td}>{b.fours || 0}</span>
              <span style={scStyles.td}>{b.sixes || 0}</span>
              <span style={{ ...scStyles.td, color: srColor(parseFloat(sr)) }}>{sr}</span>
            </div>
          );
        })}
        {inn.extras && (
          <div style={scStyles.extras}>
            <strong>Extras {totalExtras(inn.extras)}</strong>{' '}
            <span style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>
              (b {inn.extras.byes||0}, lb {inn.extras.legByes||0},
              nb {inn.extras.noBalls||0}, wd {inn.extras.wides||0})
            </span>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0',
                      borderTop: '1px solid var(--surface-3)', marginTop: 4, fontWeight: 700 }}>
          <span>Total</span>
          <span style={{ fontFamily: 'var(--font-mono)' }}>{inn.totalRuns}/{inn.wickets} ({fmtOvers(inn)} Ov)</span>
        </div>
      </div>
      {/* Bowling */}
      {bowlersUsed.length > 0 && (
        <div style={{ ...scStyles.card, marginTop: 8 }}>
          <div style={{ ...scStyles.tableHead, borderBottom: '1px solid var(--surface-3)', paddingBottom: 6 }}>
            <span style={{ flex: 1, color: 'var(--text-3)', fontSize: '0.76rem', fontWeight: 600 }}>Bowler</span>
            {['O','M','R','W','ECO'].map(h => <span key={h} style={{ ...scStyles.th, color: 'var(--text-3)', fontSize: '0.76rem' }}>{h}</span>)}
          </div>
          {bowlersUsed.map((b, i) => (
            <div key={i} style={{ ...scStyles.tableRow, borderBottom: i < bowlersUsed.length - 1 ? '1px solid var(--surface-2)' : 'none', paddingBottom: 6, marginBottom: 4 }}>
              <span style={{ flex: 1, fontSize: '0.9rem' }}>{b.playerName}</span>
              <span style={scStyles.td}>{oversDisp(b.ballsBowled)}</span>
              <span style={scStyles.td}>{b.maidens || 0}</span>
              <span style={scStyles.td}>{b.runsConceded}</span>
              <span style={{ ...scStyles.td, fontWeight: 700, color: b.wickets > 0 ? 'var(--emerald-400)' : 'var(--text-0)' }}>{b.wickets}</span>
              <span style={{ ...scStyles.td, color: ecoColor(b) }}>{ecoDisp(b)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Squads ── */
function SquadsView({ match, scorecard }) {
  const [side, setSide] = useState('A');
  const ROLE_ORDER = ['WICKET_KEEPER','BATSMAN','ALL_ROUNDER','BOWLER'];
  const ROLE_LABEL = { WICKET_KEEPER:'WK', BATSMAN:'BAT', ALL_ROUNDER:'AR', BOWLER:'BOWL' };
  const ROLE_COLOR = { WICKET_KEEPER:'#4fc3f7', BATSMAN:'#81c784', ALL_ROUNDER:'#ffb74d', BOWLER:'#f48fb1' };

  const squad = (match.squad || []).filter(p => p.teamSide === side);
  const xi    = scorecard ? ((side==='A' ? scorecard.teamA : scorecard.teamB)?.playingXi || []) : [];
  const playing = squad.filter(p => xi.includes(p.playerId));
  const bench   = squad.filter(p => !xi.includes(p.playerId));
  const grouped = {};
  playing.forEach(p => (grouped[p.role] = grouped[p.role] || []).push(p));

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, marginTop: 4 }}>
        {[['A', match.teamAShortName || match.teamAName], ['B', match.teamBShortName || match.teamBName]].map(([s, name]) => (
          <button key={s} onClick={() => setSide(s)}
                  style={{ flex: 1, padding: '8px 0', border: '1px solid var(--surface-3)',
                           borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: '0.88rem',
                           background: side===s ? 'var(--emerald-500)' : 'var(--surface-1)',
                           color: side===s ? '#fff' : 'var(--text-2)' }}>
            {name}
          </button>
        ))}
      </div>

      {playing.length > 0 && (
        <>
          <div style={scStyles.sqLabel}>Playing XI</div>
          <div style={scStyles.card}>
            {ROLE_ORDER.filter(r => grouped[r]?.length).map(role => (
              <div key={role}>
                <div style={{ display:'flex', alignItems:'center', gap:6, fontSize:'0.72rem',
                              fontWeight:800, color:'var(--text-3)', letterSpacing:'0.08em',
                              textTransform:'uppercase', padding:'6px 0 4px' }}>
                  <span style={{ width:8, height:8, borderRadius:'50%', background:ROLE_COLOR[role] }} />
                  {ROLE_LABEL[role]}
                </div>
                {grouped[role].map(p => (
                  <div key={p.playerId} style={{ display:'flex', justifyContent:'space-between',
                       padding:'7px 0', borderBottom:'1px solid var(--surface-2)' }}>
                    <span style={{ fontSize:'0.9rem', color:'var(--text-0)' }}>{p.name}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      {bench.length > 0 && (
        <>
          <div style={{ ...scStyles.sqLabel, marginTop: 14 }}>Squad</div>
          <div style={scStyles.card}>
            {bench.map(p => (
              <div key={p.playerId} style={{ display:'flex', justifyContent:'space-between',
                   padding:'7px 0', borderBottom:'1px solid var(--surface-2)' }}>
                <span style={{ fontSize:'0.9rem', color:'var(--text-0)' }}>{p.name}</span>
                <span style={{ fontSize:'0.78rem', color:'var(--text-3)' }}>
                  {ROLE_LABEL[p.role] || p.role}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {squad.length === 0 && (
        <div style={{ padding:'32px 0', textAlign:'center', color:'var(--text-3)' }}>
          Squad will be announced before the match.
        </div>
      )}
    </div>
  );
}

/* ── Reusable announcement card ── */
function AnnouncementCard({ announcement }) {
  return (
    <div style={{
      display: 'flex', gap: 10, alignItems: 'flex-start',
      padding: '10px 12px',
      background: 'rgba(217,119,6,0.08)',
      border: '1px solid rgba(217,119,6,0.25)',
      borderLeft: '3px solid var(--gold)',
      borderRadius: 8,
    }}>
      <span style={{ fontSize: '1rem', flexShrink: 0 }}>📣</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: 'var(--text-0)', fontSize: '0.9rem', lineHeight: 1.4 }}>
          {announcement.message}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 4, fontSize: '0.76rem', color: 'var(--text-3)' }}>
          {announcement.contestName && (
            <span style={{
              background: 'rgba(255,255,255,0.06)', borderRadius: 4, padding: '1px 6px',
            }}>
              {announcement.contestName}
            </span>
          )}
          {announcement.postedAt && (
            <span>{new Date(announcement.postedAt).toLocaleString('en-IN', {
              day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
            })}</span>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   Inline scorecard styles
   ================================================================ */
const scStyles = {
  subTabBar: {
    display: 'flex',
    borderBottom: '1px solid var(--surface-3)',
    marginBottom: 14,
  },
  subTab: {
    flex: 1, padding: '10px 0',
    background: 'none', border: 'none',
    borderBottom: '2px solid transparent',
    color: 'var(--text-2)', fontSize: '0.88rem', fontWeight: 600,
    cursor: 'pointer', display: 'flex', alignItems: 'center',
    justifyContent: 'center', gap: 5, transition: 'all 0.15s',
  },
  subTabActive: {
    color: 'var(--emerald-400)',
    borderBottomColor: 'var(--emerald-400)',
  },
  livePulse: {
    width: 7, height: 7, borderRadius: '50%',
    background: '#ef4444', flexShrink: 0,
  },
  card: {
    background: 'var(--surface-1)',
    border: '1px solid var(--surface-3)',
    borderRadius: 10, padding: '12px 14px',
    marginTop: 10,
  },
  tableHead: {
    display: 'flex', alignItems: 'center',
    paddingBottom: 8, marginBottom: 4,
  },
  tableRow: {
    display: 'flex', alignItems: 'center',
    paddingBottom: 8, marginBottom: 2,
  },
  th: { width: 44, textAlign: 'right', fontSize: '0.78rem', fontWeight: 600 },
  td: { width: 44, textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.88rem', color: 'var(--text-1)' },
  innsScoreRow: {
    display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 10, marginBottom: 4,
  },
  innsTeam: {
    fontFamily: 'var(--font-display)', fontSize: '0.88rem', fontWeight: 700,
    color: 'var(--emerald-400)', textTransform: 'uppercase', letterSpacing: '0.05em',
  },
  innsRuns: {
    fontFamily: 'var(--font-mono)', fontSize: '1.4rem', fontWeight: 800, color: '#fff',
  },
  innsOvers: { color: 'var(--text-3)', fontSize: '0.82rem' },
  crrBadge: {
    background: 'rgba(16,185,129,0.15)', color: 'var(--emerald-400)',
    fontSize: '0.76rem', fontWeight: 700, padding: '2px 8px',
    borderRadius: 8, border: '1px solid rgba(16,185,129,0.25)',
  },
  innHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
    padding: '12px 0 4px', borderBottom: '1px solid var(--surface-3)',
  },
  innName: {
    fontFamily: 'var(--font-display)', fontSize: '1rem', fontWeight: 700,
    color: 'var(--text-0)', display: 'flex', alignItems: 'center', gap: 8,
  },
  innScore: {
    fontFamily: 'var(--font-mono)', fontSize: '1.1rem', fontWeight: 800, color: '#fff',
  },
  soTag: {
    background: '#dc2626', color: '#fff', fontSize: '0.72rem', fontWeight: 800,
    letterSpacing: '0.08em', padding: '4px 12px', borderRadius: 6,
    display: 'inline-block', marginBottom: 10, marginTop: 6,
  },
  soTagSmall: {
    background: '#dc2626', color: '#fff', fontSize: '0.66rem', fontWeight: 800,
    padding: '1px 6px', borderRadius: 4, letterSpacing: '0.06em',
  },
  recentLabel: {
    fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.1em',
    textTransform: 'uppercase', color: 'var(--text-3)',
  },
  extras: { fontSize: '0.86rem', color: 'var(--text-1)', padding: '6px 0' },
  upcomingBox: {
    background: 'var(--surface-1)', border: '1px solid var(--surface-3)',
    borderRadius: 12, padding: '28px 20px', textAlign: 'center',
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
  },
  upcomingEmoji: { fontSize: '2.4rem', lineHeight: 1 },
  upcomingTitle: {
    fontFamily: 'var(--font-display)', fontSize: '1.1rem',
    fontWeight: 700, color: 'var(--text-0)',
  },
  upcomingVenue: { fontSize: '0.84rem', color: 'var(--text-3)' },
  countdownBlock: {
    marginTop: 8, padding: '14px 20px',
    background: 'rgba(16,185,129,0.07)',
    border: '1px solid rgba(16,185,129,0.18)',
    borderRadius: 10, textAlign: 'center', width: '100%',
  },
  cdLabel: {
    fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.1em',
    textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 4,
  },
  cdTimer: {
    fontFamily: 'var(--font-mono)', fontSize: '1.8rem',
    fontWeight: 800, color: 'var(--emerald-400)', letterSpacing: '0.04em',
  },
  cdDate: { fontSize: '0.78rem', color: 'var(--text-3)', marginTop: 4 },
  announcementBox: {
    display: 'flex', alignItems: 'flex-start', gap: 8,
    background: 'rgba(217,119,6,0.08)', border: '1px solid rgba(217,119,6,0.2)',
    borderRadius: 8, padding: '10px 14px', textAlign: 'left', width: '100%',
  },
  sqLabel: {
    fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.1em',
    textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 2,
  },
};

/* ================================================================
   Shared helpers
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
  const o = parseFloat(fmtOvers(inn));
  if (!o) return '0.00';
  return ((inn.totalRuns || 0) / o).toFixed(2);
}
function oversDisp(balls) {
  if (!balls) return '0';
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}
function ecoDisp(b) {
  if (!b.ballsBowled) return '—';
  return (b.runsConceded / (b.ballsBowled / 6)).toFixed(2);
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
  return (e.byes||0)+(e.legByes||0)+(e.noBalls||0)+(e.wides||0)+(e.penalty||0);
}
function dismissalText(dis) {
  if (!dis) return '';
  switch (dis.type) {
    case 'BOWLED':     return `b ${dis.bowlerName||''}`;
    case 'CAUGHT':     return `c ${dis.fielderName||''} b ${dis.bowlerName||''}`;
    case 'LBW':        return `lbw b ${dis.bowlerName||''}`;
    case 'RUN_OUT':    return `run out (${dis.fielderName||''})`;
    case 'STUMPED':    return `st ${dis.fielderName||''} b ${dis.bowlerName||''}`;
    case 'HIT_WICKET': return `hit wicket b ${dis.bowlerName||''}`;
    default:           return dis.type?.toLowerCase().replace(/_/g, ' ')||'';
  }
}
function ballDotStyle(label) {
  const base = {
    width: 32, height: 32, borderRadius: '50%',
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    fontSize: '0.76rem', fontWeight: 700, fontFamily: 'var(--font-mono)', flexShrink: 0,
  };
  if (!label || label === '•' || label === '0') return { ...base, background: 'var(--surface-3)', color: 'var(--text-2)' };
  if (label === 'W')  return { ...base, background: '#dc2626', color: '#fff' };
  if (label.includes('6')) return { ...base, background: '#16a34a', color: '#fff' };
  if (label.includes('4')) return { ...base, background: '#2563eb', color: '#fff' };
  if (label.startsWith('nb') || label.startsWith('wd')) return { ...base, background: '#ca8a04', color: '#fff' };
  return { ...base, background: 'var(--surface-2)', color: 'var(--text-0)' };
}

/* Full Dream11 points calculation (mirrors backend) */
function buildPlayerPointsFromScorecard(scorecard) {
  if (!scorecard || !scorecard.innings) return {};
  const pts = {}, roles = {};
  for (const side of ['teamA','teamB'])
    for (const p of (scorecard[side]?.squad||[])) if (p.playerId&&p.role) roles[p.playerId]=p.role.toUpperCase();
  const add = (pid,n) => { if(pid) pts[pid]=(pts[pid]||0)+n; };
  for (const side of ['teamA','teamB'])
    for (const pid of (scorecard[side]?.playingXi||[])) add(pid,4);
  for (const inn of scorecard.innings) {
    if (inn.superOver) continue;
    for (const b of (inn.batters||[])) {
      const pid=b.playerId; if(!pid) continue;
      const r=b.runs||0, balls=b.ballsFaced||0;
      add(pid,r); add(pid,b.fours||0); add(pid,(b.sixes||0)*2);
      if (r>=100) add(pid,16); else if (r>=50) add(pid,8);
      const role=roles[pid]||'';
      if (b.dismissal&&r===0&&(role==='BATSMAN'||role==='WICKET_KEEPER'||role==='ALL_ROUNDER')) add(pid,-2);
      if (balls>=10){const sr=(r*100)/balls; if(sr<50) add(pid,-6); else if(sr<60) add(pid,-4); else if(sr<70) add(pid,-2);}
    }
    for (const bw of (inn.bowlers||[])) {
      const pid=bw.playerId; if(!pid) continue;
      const w=bw.wickets||0;
      add(pid,w*25);
      if(w>=5) add(pid,16); else if(w>=4) add(pid,8); else if(w>=3) add(pid,4);
      add(pid,(bw.maidens||0)*8);
      const overs=parseOversF(bw.oversBowled);
      if(overs>=2){const eco=(bw.runsConceded||0)/overs;
        if(eco<=4) add(pid,6); else if(eco<=5) add(pid,4); else if(eco<=6) add(pid,2);
        else if(eco<=9) add(pid,0); else if(eco<=10) add(pid,-2); else if(eco<=11) add(pid,-4); else add(pid,-6);}
    }
    for (const b of (inn.batters||[])) {
      const dis=b.dismissal; if(!dis) continue;
      const fid=dis.fielderId, fid2=dis.fielderId2; if(!fid) continue;
      if(dis.type==='CAUGHT') add(fid,8);
      if(dis.type==='STUMPED') add(fid,12);
      if(dis.type==='RUN_OUT'){if(fid2){add(fid,6);add(fid2,12);}else add(fid,12);}
    }
  }
  return pts;
}
function parseOversF(val){if(!val) return 0; const v=parseFloat(val)||0; return Math.floor(v)+(Math.round((v-Math.floor(v))*10))/6;}