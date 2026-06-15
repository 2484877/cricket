import { useEffect, useMemo, useState } from 'react';
import { matchApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/UI';
import { fmtOvers, fmtStrikeRate, fmtEconomy, inningsLegalBalls } from '../../utils/format';

const DISMISSAL_TYPES = [
  { value: 'BOWLED',            label: 'Bowled',          needsFielder: false, needsBowler: true  },
  { value: 'CAUGHT',            label: 'Caught',          needsFielder: true,  needsBowler: true  },
  { value: 'LBW',               label: 'LBW',             needsFielder: false, needsBowler: true  },
  { value: 'RUN_OUT',           label: 'Run out',         needsFielder: true,  needsBowler: false },
  { value: 'STUMPED',           label: 'Stumped',         needsFielder: true,  needsBowler: true  },
  { value: 'HIT_WICKET',        label: 'Hit wicket',      needsFielder: false, needsBowler: true  },
  { value: 'CAUGHT_AND_BOWLED', label: 'Caught & bowled', needsFielder: false, needsBowler: true  },
];

/**
 * Phase 3 view — the live scorer. This is where most of the action lives:
 *
 *   [ score banner (current innings totals) ]
 *
 *   [  scorecard cards   ]   [ scoring controls ]
 *   - batters cards            - current over strip
 *   - bowlers cards            - "next bowler" picker (when over ends)
 *   - fall of wickets          - "next batter" picker (when wicket falls)
 *                              - the click-pad (0,1,2,3,4,6,wide,nb,bye,leg-bye,W)
 *
 * Everything is driven by the match document — when the server responds to
 * an action we just replace the local match state and re-render.
 */
export default function PhaseLive({ match, refresh }) {
  const toast = useToast();
  const innings = match.innings[match.currentInningsIdx];
  const otherInnings = match.innings[match.currentInningsIdx === 0 ? null : 0]; // first innings ref for chase
  const battingTeam = match.teamA.teamId === innings.battingTeamId ? match.teamA : match.teamB;
  const bowlingTeam = match.teamA.teamId === innings.bowlingTeamId ? match.teamA : match.teamB;

  // Modals
  const [bowlerOpen, setBowlerOpen] = useState(false);
  const [changeBowlerOpen, setChangeBowlerOpen] = useState(false);
  const [batterOpen, setBatterOpen] = useState(false);
  const [switchBatterOpen, setSwitchBatterOpen] = useState(false);
  const [wicketOpen, setWicketOpen] = useState(false);
  const [extraOpen,  setExtraOpen]  = useState(null);   // 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE'
  const [oversOpen, setOversOpen]   = useState(false);
  const [targetOpen, setTargetOpen] = useState(false);

  // Open the right picker automatically based on game state
  const needsBowler = !innings.currentBowlerId && !innings.closed;
  const needsBatter = innings.strikerIdx == null && !innings.closed;

  useEffect(() => {
    if (needsBowler) setBowlerOpen(true);
    else if (needsBatter) setBatterOpen(true);
  }, [needsBowler, needsBatter]);

  /* ------------ ball helpers ------------ */

  // extraOpen can be:
  //   'WIDE' | 'BYE' | 'LEG_BYE'         → simple run picker
  //   'NO_BALL'                            → no-ball sub-flow (3 modes)
  const [noBallMode, setNoBallMode] = useState(null); // 'bat' | 'bye' | 'wide'

  const fireBall = async (runsOffBat, extra = 'NONE', extraRuns = 0, byeRuns = 0, wicket = null) => {
    try {
      await matchApi.ball(match.id, {
        runsOffBat, extraType: extra, extraRuns, byeRuns, wicket,
      });
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  const undo = async () => {
    try { await matchApi.undo(match.id); toast.success('Last ball undone'); refresh(); }
    catch (e) { toast.error(e.message); }
  };

  // Called by ExtraPicker when admin confirms the run count.
  // type = 'WIDE' | 'BYE' | 'LEG_BYE' | 'NO_BALL_BAT' | 'NO_BALL_BYE' | 'NO_BALL_WIDE'
  const recordExtra = async (type, runs, byeRuns = 0) => {
    try {
      let payload;
      if (type === 'WIDE') {
        // Wide: 1 auto penalty + any additional (boundary etc.)
        // Strike rotates if batters ran odd times beyond the auto-1
        payload = { runsOffBat: 0, extraType: 'WIDE', extraRuns: Math.max(1, runs), byeRuns: 0 };
      } else if (type === 'BYE' || type === 'LEG_BYE') {
        payload = { runsOffBat: 0, extraType: type, extraRuns: runs, byeRuns: 0 };
      } else if (type === 'NO_BALL_BAT') {
        // No-ball, batter scored runs off the bat
        // runsOffBat = runs the batter hit, extraRuns = 1 (nb penalty)
        payload = { runsOffBat: runs, extraType: 'NO_BALL', extraRuns: 1, byeRuns: 0 };
      } else if (type === 'NO_BALL_BYE') {
        // No-ball + byes (ball missed bat, batters ran)
        // runsOffBat = 0, extraRuns = 1 (nb penalty), byeRuns = runs
        payload = { runsOffBat: 0, extraType: 'NO_BALL', extraRuns: 1, byeRuns: runs };
      } else if (type === 'NO_BALL_WIDE') {
        // No-ball + wide + optional byes
        // extraRuns = 2 (1 nb + 1 wd minimum), byeRuns = additional byes
        payload = { runsOffBat: 0, extraType: 'NO_BALL_WIDE', extraRuns: 2, byeRuns: byeRuns };
      }
      await matchApi.ball(match.id, payload);
      setExtraOpen(null);
      setNoBallMode(null);
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  const recordWicket = async (req) => {
    try {
      await matchApi.ball(match.id, {
        runsOffBat: 0, extraType: 'NONE', extraRuns: 0, byeRuns: 0,
        wicket: req,
      });
      setWicketOpen(false);
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  /* ------------ helpers for crease ------------ */
  const striker    = innings.strikerIdx != null ? innings.batters[innings.strikerIdx] : null;
  const nonStriker = innings.nonStrikerIdx != null ? innings.batters[innings.nonStrikerIdx] : null;
  const currentOver = innings.overs.length > 0 ? innings.overs[innings.overs.length - 1] : null;
  const legalBalls  = inningsLegalBalls(innings);

  // Target & required — whoever is the SECOND batting side of the most
  // recent innings pair (regulation match: innings 0+1, super over: latest two).
  // The "previous innings" for super-over chase is the one immediately before
  // the current one in match.innings.
  const isChase = match.currentInningsIdx >= 1;
  let target = null, runsToWin = null, ballsLeft = null;
  if (isChase) {
    const prev = match.innings[match.currentInningsIdx - 1];
    // For super over, ignore targetOverride (which is a regulation DLS knob)
    target = innings.superOver
      ? prev.totalRuns + 1
      : (match.targetOverride ?? (prev.totalRuns + 1));
    runsToWin = target - innings.totalRuns;
    // Balls-left uses per-innings override if set, else match default.
    const limit = innings.oversLimitOverride ?? match.oversPerInnings;
    ballsLeft = (limit * 6) - legalBalls;
  }

  return (
    <>
      {/* Free-hit pill (above banner) */}
      {innings.freeHitNext && (
        <div style={{
          padding: '8px 14px', marginBottom: 12,
          background: 'linear-gradient(90deg, var(--amber), #b45309)',
          color: '#fff', borderRadius: 'var(--r-md)',
          fontSize: '0.92rem', fontWeight: 700, letterSpacing: '0.02em',
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <span style={{ background: 'rgba(255,255,255,0.2)', padding: '2px 8px', borderRadius: 4, fontSize: '0.74rem' }}>FREE HIT</span>
          Next legal delivery is a free hit — only run out is a valid dismissal.
        </div>
      )}

      {/* Score banner */}
      <div className="score-banner">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontSize: '0.85rem', opacity: 0.8 }}>
              {battingTeam.name} — Innings {innings.inningsNumber}
              {innings.superOver && (
                <span style={{
                  marginLeft: 8, padding: '2px 8px', borderRadius: 4,
                  background: 'var(--hot)', color: '#fff',
                  fontSize: '0.7rem', letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 700,
                }}>Super Over</span>
              )}
            </div>
            <div className="total">
              {innings.totalRuns}<span className="wkts">/{innings.wickets}</span>
            </div>
            <div className="meta">
              {fmtOvers(legalBalls)} overs · CRR {legalBalls ? (innings.totalRuns / (legalBalls / 6)).toFixed(2) : '0.00'}
            </div>
          </div>
          {isChase && (
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.85rem', opacity: 0.7 }}>Target {target}</div>
              <div className="mono" style={{ fontSize: '1.4rem', color: 'var(--hot)' }}>
                {runsToWin > 0 ? `${runsToWin} runs` : 'Won!'}
              </div>
              <div className="meta">{ballsLeft} balls left</div>
            </div>
          )}
        </div>

        {/* Current over strip */}
        {currentOver && (
          <div className="over-strip" style={{ marginTop: 14, background: 'rgba(255,255,255,0.06)' }}>
            <span style={{ color: 'rgba(255,255,255,0.6)', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', alignSelf: 'center', marginRight: 6 }}>
              Over {currentOver.overNumber} ({currentOver.bowlerName}):
            </span>
            {currentOver.balls.map((b, i) => (
              <span key={i} className={`over-ball ${ballClass(b)}`}>{b.label}</span>
            ))}
            {/* pending balls left in over */}
            {[...Array(Math.max(0, 6 - currentOver.legalBalls))].map((_, i) => (
              <span key={`p${i}`} className="over-ball" style={{ background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.06)' }}>·</span>
            ))}
          </div>
        )}
      </div>

      <div className="scorer-grid">
        {/* LEFT: scorecard tables */}
        <div>
          {/* Crease */}
          <div className="crease">
            <CreasePlayer player={striker} bowlsFaced bowler={false} striker />
            <CreasePlayer player={nonStriker} bowlsFaced bowler={false} />
          </div>

          {/* Batters card */}
          <div className="card">
            <h3>Batting — {battingTeam.name}</h3>
            <table style={{ marginTop: 10 }}>
              <thead>
                <tr>
                  <th>Batter</th><th>Status</th>
                  <th style={{ textAlign: 'right' }}>R</th><th style={{ textAlign: 'right' }}>B</th>
                  <th style={{ textAlign: 'right' }}>4s</th><th style={{ textAlign: 'right' }}>6s</th>
                  <th style={{ textAlign: 'right' }}>SR</th>
                </tr>
              </thead>
              <tbody>
                {innings.batters.filter((b) => b.ballsFaced > 0 || b.out || b.runs > 0 || b.retired
                                                 || b.playerId === striker?.playerId
                                                 || b.playerId === nonStriker?.playerId).map((b) => (
                  <tr key={b.playerId}>
                    <td><strong>{b.playerName}</strong>
                      {b.playerId === striker?.playerId && <span style={{ color: 'var(--hot)', marginLeft: 4 }}>*</span>}
                    </td>
                    <td style={{ color: 'var(--text-3)', fontSize: '0.82rem' }}>
                      {b.out ? (b.dismissal?.description || 'out')
                        : b.retired ? `retired (${b.retiredReason || 'not specified'})`
                        : (b.playerId === striker?.playerId || b.playerId === nonStriker?.playerId) ? 'not out' : ''}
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
            <div style={{ marginTop: 12, fontSize: '0.85rem', color: 'var(--text-2)', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <strong>Extras</strong> {(innings.extras.wides || 0) + (innings.extras.noBalls || 0) + (innings.extras.byes || 0) + (innings.extras.legByes || 0) + (innings.extras.penalty || 0)}
              {' '}· wd {innings.extras.wides || 0}
              · nb {innings.extras.noBalls || 0} · b {innings.extras.byes || 0} · lb {innings.extras.legByes || 0}
            </div>
          </div>

          {/* Bowlers card */}
          <div className="card">
            <h3>Bowling — {bowlingTeam.name}</h3>
            <table style={{ marginTop: 10 }}>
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
                {innings.bowlers.map((b) => (
                  <tr key={b.playerId}>
                    <td>
                      <strong>{b.playerName}</strong>
                      {b.playerId === innings.currentBowlerId && <span className="mono" style={{ color: 'var(--hot)', marginLeft: 4 }}>•</span>}
                    </td>
                    <td className="mono" style={{ textAlign: 'right' }}>{fmtOvers(b.ballsBowled)}</td>
                    <td className="mono" style={{ textAlign: 'right' }}>{b.maidens}</td>
                    <td className="mono" style={{ textAlign: 'right' }}>{b.runsConceded}</td>
                    <td className="mono" style={{ textAlign: 'right', color: 'var(--hot)' }}>{b.wickets}</td>
                    <td className="mono" style={{ textAlign: 'right' }}>{fmtEconomy(b.runsConceded, b.ballsBowled)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Fall of wickets */}
          {innings.fallOfWickets.length > 0 && (
            <div className="card">
              <h3>Fall of wickets</h3>
              <div style={{ marginTop: 10, fontSize: '0.88rem', color: 'var(--text-2)' }}>
                {innings.fallOfWickets.map((w) => (
                  <span key={w.wicketNumber} style={{ marginRight: 16, whiteSpace: 'nowrap' }}>
                    <strong style={{ color: 'var(--text-0)' }}>{w.teamScoreAtFall}/{w.wicketNumber}</strong>
                    {' '}<span style={{ color: 'var(--text-3)' }}>({w.outBatterName}, {w.oversAtFall} ov)</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: scoring pad */}
        <div>
          <div className="scorer-pad-wrap">
            <div className="card">
              <h3>Ball</h3>
              <p style={{ color: 'var(--text-2)', fontSize: '0.82rem', marginTop: 4, marginBottom: 12 }}>
                {needsBowler ? 'Pick a bowler first ↓'
                  : needsBatter ? 'Send the next batter to the crease ↓'
                  : `Bowler: ${innings.bowlers.find((b) => b.playerId === innings.currentBowlerId)?.playerName || '—'}`}
              </p>

              <div className="pad">
                <button className="zero" disabled={needsBowler || needsBatter} onClick={() => fireBall(0)}>0</button>
                <button disabled={needsBowler || needsBatter} onClick={() => fireBall(1)}>1</button>
                <button disabled={needsBowler || needsBatter} onClick={() => fireBall(2)}>2</button>
                <button disabled={needsBowler || needsBatter} onClick={() => fireBall(3)}>3</button>
                <button className="boundary" disabled={needsBowler || needsBatter} onClick={() => fireBall(4)}>4</button>
                <button disabled={needsBowler || needsBatter} onClick={() => fireBall(5)}>5</button>
                <button className="six" disabled={needsBowler || needsBatter} onClick={() => fireBall(6)}>6</button>
                <button className="wicket" disabled={needsBowler || needsBatter} onClick={() => setWicketOpen(true)}>W</button>

                <button className="special" disabled={needsBowler || needsBatter} onClick={() => setExtraOpen('WIDE')}>WD</button>
                <button className="special" disabled={needsBowler || needsBatter} onClick={() => { setExtraOpen('NO_BALL'); setNoBallMode(null); }}>NB</button>
                <button className="special" disabled={needsBowler || needsBatter} onClick={() => setExtraOpen('BYE')}>B</button>
                <button className="special" disabled={needsBowler || needsBatter} onClick={() => setExtraOpen('LEG_BYE')}>LB</button>
              </div>

              {/* Custom runs on a single ball (helmet-on-ground 5s, overthrows, etc.) */}
              <div style={{ marginTop: 10, padding: 10, background: 'var(--surface-2)', borderRadius: 'var(--r-md)' }}>
                <div style={{ fontSize: '0.74rem', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 6 }}>
                  Custom runs
                </div>
                <CustomRunsInput disabled={needsBowler || needsBatter} onFire={(n) => fireBall(n)} />
              </div>

              <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
                <button className="btn btn-ghost btn-sm" onClick={undo} style={{ flex: 1 }}>← Undo last ball</button>
              </div>

              {/* Crease / bowler management */}
              <div style={{ borderTop: '1px solid var(--border)', marginTop: 14, paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <button className="btn btn-ghost btn-sm" onClick={() => setBowlerOpen(true)}>
                  Set next over bowler
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => setChangeBowlerOpen(true)}
                        disabled={!innings.currentBowlerId || (currentOver?.closed ?? false)}>
                  Change current bowler (injury)
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => setBatterOpen(true)}>
                  Bring in batter
                </button>
                <button className="btn btn-ghost btn-sm"
                        onClick={() => setSwitchBatterOpen(true)}
                        disabled={innings.strikerIdx == null && innings.nonStrikerIdx == null}>
                  Switch batter (no out)
                </button>
              </div>

              {/* Overs + target (DLS-style adjustments) */}
              <div style={{ borderTop: '1px solid var(--border)', marginTop: 14, paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <button className="btn btn-ghost btn-sm" onClick={() => setOversOpen(true)}>
                  Change overs per innings
                </button>
                {isChase && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setTargetOpen(true)}>
                    Set revised target
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <BowlerPicker open={bowlerOpen} onClose={() => setBowlerOpen(false)} match={match}
                    innings={innings} bowlingTeam={bowlingTeam} refresh={refresh} />
      <ChangeBowlerPicker open={changeBowlerOpen} onClose={() => setChangeBowlerOpen(false)} match={match}
                          innings={innings} bowlingTeam={bowlingTeam} refresh={refresh} />
      <BatterPicker open={batterOpen} onClose={() => setBatterOpen(false)} match={match}
                    innings={innings} battingTeam={battingTeam} refresh={refresh} />
      <SwitchBatterPicker open={switchBatterOpen} onClose={() => setSwitchBatterOpen(false)} match={match}
                          innings={innings} battingTeam={battingTeam} refresh={refresh} />
      <ExtraPicker open={extraOpen} noBallMode={noBallMode} setNoBallMode={setNoBallMode}
                   onClose={() => { setExtraOpen(null); setNoBallMode(null); }}
                   onSubmit={recordExtra} />
      <WicketPicker open={wicketOpen} onClose={() => setWicketOpen(false)} match={match}
                    innings={innings} bowlingTeam={bowlingTeam} onSubmit={recordWicket} />
      <OversPicker open={oversOpen} onClose={() => setOversOpen(false)} match={match} refresh={refresh} />
      <TargetPicker open={targetOpen} onClose={() => setTargetOpen(false)} match={match} refresh={refresh} />
    </>
  );
}

/* ------------------- helpers ------------------- */

/**
 * Free-text runs input — used for unusual deliveries (helmet-on-ground 5s,
 * overthrows beyond 6, etc.). Anything 0+ is accepted; the server doesn't
 * cap at 6.
 */
function CustomRunsInput({ disabled, onFire }) {
  const [value, setValue] = useState('');
  const submit = () => {
    const n = parseInt(value, 10);
    if (isNaN(n) || n < 0) return;
    onFire(n);
    setValue('');
  };
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      <input
        type="number"
        min="0"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
        placeholder="e.g. 5, 7…"
        disabled={disabled}
        style={{ flex: 1, padding: '8px 10px', fontSize: '0.92rem' }}
      />
      <button className="btn btn-secondary btn-sm" disabled={disabled || !value} onClick={submit}>
        Record
      </button>
    </div>
  );
}

function ballClass(b) {
  if (b.wicket) return 'wicket';
  if (b.extraType && b.extraType !== 'NONE') return 'extra';
  if (b.runsOffBat === 6) return 'six';
  if (b.runsOffBat === 4) return 'boundary';
  if (b.runsOffBat > 0) return 'run';
  return 'dot';
}

function CreasePlayer({ player, striker }) {
  if (!player) return <div className="crease-player"><div className="role">Crease</div><div className="name">—</div></div>;
  return (
    <div className={`crease-player ${striker ? 'striker' : ''}`}>
      <div className="role">{striker ? 'Striker *' : 'Non-striker'}</div>
      <div className="name">{player.playerName}</div>
      <div className="stat">{player.runs} ({player.ballsFaced}) · {player.fours}×4 · {player.sixes}×6</div>
    </div>
  );
}

/* --- Modals --- */

function BowlerPicker({ open, onClose, match, innings, bowlingTeam, refresh }) {
  const toast = useToast();
  if (!open) return null;
  const eligibleIds = bowlingTeam.playingXi.filter((pid) => pid !== innings.previousBowlerId);
  const playerById = (pid) => bowlingTeam.squad.find((p) => p.playerId === pid);

  const choose = async (pid) => {
    try { await matchApi.setBowler(match.id, { playerId: pid }); onClose(); refresh(); }
    catch (e) { toast.error(e.message); }
  };

  return (
    <Modal open={open} onClose={onClose}>
      <h3>Pick bowler for next over</h3>
      <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 12 }}>
        The bowler from the previous over isn't shown (cannot bowl consecutive overs).
      </p>
      <div style={{ maxHeight: 360, overflowY: 'auto' }}>
        {eligibleIds.map((pid) => {
          const p = playerById(pid);
          if (!p) return null;
          return (
            <button key={pid} className="btn btn-ghost"
                    onClick={() => choose(pid)}
                    style={{ width: '100%', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>{p.name}</span>
              <span style={{ color: 'var(--text-3)', fontSize: '0.78rem' }}>{p.bowlingStyle?.replace('_', ' ') || ''}</span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

function BatterPicker({ open, onClose, match, innings, battingTeam, refresh }) {
  const toast = useToast();
  if (!open) return null;
  // Available = playing XI, not yet out, not currently at the crease
  const usedIds = new Set();
  if (innings.strikerIdx != null) usedIds.add(innings.batters[innings.strikerIdx].playerId);
  if (innings.nonStrikerIdx != null) usedIds.add(innings.batters[innings.nonStrikerIdx].playerId);
  innings.batters.forEach((b) => { if (b.out) usedIds.add(b.playerId); });

  const available = battingTeam.playingXi.filter((pid) => !usedIds.has(pid));

  const choose = async (pid) => {
    try { await matchApi.setBatter(match.id, { playerId: pid }); onClose(); refresh(); }
    catch (e) { toast.error(e.message); }
  };

  return (
    <Modal open={open} onClose={onClose}>
      <h3>Send next batter in</h3>
      <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 12 }}>
        Out batters cannot return. Only Playing XI shown.
      </p>
      <div style={{ maxHeight: 360, overflowY: 'auto' }}>
        {available.length === 0 && <p style={{ color: 'var(--text-3)' }}>No batters left — innings is over.</p>}
        {available.map((pid) => {
          const p = battingTeam.squad.find((sp) => sp.playerId === pid);
          if (!p) return null;
          return (
            <button key={pid} className="btn btn-ghost"
                    onClick={() => choose(pid)}
                    style={{ width: '100%', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>{p.name}</span>
              <span style={{ color: 'var(--text-3)', fontSize: '0.78rem' }}>{p.role}</span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

function ExtraPicker({ open, noBallMode, setNoBallMode, onClose, onSubmit }) {
  const [runs, setRuns] = useState(0);
  const [byeRuns, setByeRuns] = useState(0);
  useEffect(() => { if (open) { setRuns(0); setByeRuns(0); } }, [open]);
  if (!open) return null;

  // ── Wide / Bye / Leg-bye: simple run picker ─────────────────────────
  if (open === 'WIDE' || open === 'BYE' || open === 'LEG_BYE') {
    const labels = { WIDE: 'Wide', BYE: 'Bye', LEG_BYE: 'Leg-bye' };
    const help = {
      WIDE:    'Automatic 1 run penalty. Select additional runs if batters ran.',
      BYE:     'Ball missed bat and keeper. Select how many runs batters took.',
      LEG_BYE: 'Runs off the body, not the bat. Select how many runs batters took.',
    };
    // Wide: show 0-6 as "extra runs beyond the auto-1"
    const options = open === 'WIDE' ? [0,1,2,3,4,5,6] : [0,1,2,3,4,5,6];
    return (
      <Modal open onClose={onClose}>
        <h3>{labels[open]}</h3>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 14 }}>
          {help[open]}
        </p>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {options.map((n) => (
            <button key={n} className={`btn ${runs === n ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setRuns(n)}
                    style={{ flex: '1 1 60px', padding: '14px 0', fontSize: '1.1rem', fontFamily: 'var(--font-mono)' }}>
              {open === 'WIDE' ? (n === 0 ? '1wd' : `${n+1}wd`) : n}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => onSubmit(open, open === 'WIDE' ? runs + 1 : runs)}>Record</button>
        </div>
      </Modal>
    );
  }

  // ── No-ball: step 1 — choose sub-type ────────────────────────────────
  if (open === 'NO_BALL' && !noBallMode) {
    return (
      <Modal open onClose={onClose}>
        <h3>No-ball</h3>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 16 }}>
          Automatic +1 penalty run. What happened off the bat?
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className="btn btn-ghost" style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '12px 14px' }}
                  onClick={() => setNoBallMode('bat')}>
            <strong>Batter scored runs</strong>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginTop: 2 }}>
              Runs go to batter's score. Strike rotates on odd runs.
            </div>
          </button>
          <button className="btn btn-ghost" style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '12px 14px' }}
                  onClick={() => setNoBallMode('bye')}>
            <strong>Byes (missed bat, batters ran)</strong>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginTop: 2 }}>
              Runs go to extras. Strike rotates on odd bye runs.
            </div>
          </button>
          <button className="btn btn-ghost" style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '12px 14px' }}
                  onClick={() => setNoBallMode('wide')}>
            <strong>Also a wide (ball out of reach)</strong>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-2)', marginTop: 2 }}>
              +2 minimum (nb + wd). Optional byes on top.
            </div>
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </Modal>
    );
  }

  // ── No-ball + bat: how many runs did the batter score? ───────────────
  if (open === 'NO_BALL' && noBallMode === 'bat') {
    return (
      <Modal open onClose={() => setNoBallMode(null)}>
        <h3>No-ball — batter's runs</h3>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 14 }}>
          +1 no-ball penalty is automatic. Select runs scored by the batter.
          Strike rotates on 1, 3, or 5 runs.
        </p>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[0,1,2,3,4,5,6].map((n) => (
            <button key={n} className={`btn ${runs === n ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setRuns(n)}
                    style={{ flex: '1 1 60px', padding: '14px 0', fontSize: '1.1rem', fontFamily: 'var(--font-mono)' }}>
              {n}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={() => setNoBallMode(null)}>Back</button>
          <button className="btn btn-primary" onClick={() => onSubmit('NO_BALL_BAT', runs)}>
            Record nb+{runs === 0 ? '0' : runs}
          </button>
        </div>
      </Modal>
    );
  }

  // ── No-ball + bye: ball missed bat, batters ran ───────────────────────
  if (open === 'NO_BALL' && noBallMode === 'bye') {
    return (
      <Modal open onClose={() => setNoBallMode(null)}>
        <h3>No-ball — byes</h3>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 14 }}>
          Ball missed the bat. +1 no-ball penalty is automatic. Select
          bye runs taken. Strike rotates on odd bye runs.
        </p>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[0,1,2,3,4,5,6].map((n) => (
            <button key={n} className={`btn ${runs === n ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setRuns(n)}
                    style={{ flex: '1 1 60px', padding: '14px 0', fontSize: '1.1rem', fontFamily: 'var(--font-mono)' }}>
              {n}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={() => setNoBallMode(null)}>Back</button>
          <button className="btn btn-primary" onClick={() => onSubmit('NO_BALL_BYE', runs)}>
            Record nb+{runs}b
          </button>
        </div>
      </Modal>
    );
  }

  // ── No-ball + wide: ask about additional byes ─────────────────────────
  if (open === 'NO_BALL' && noBallMode === 'wide') {
    return (
      <Modal open onClose={() => setNoBallMode(null)}>
        <h3>No-ball + Wide</h3>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 14 }}>
          Automatic +2 penalty (1 nb + 1 wd). If batters also ran byes
          off this ball, select them below. Strike rotates on odd bye runs.
        </p>
        <label style={{ display: 'block', marginBottom: 8, fontWeight: 600, fontSize: '0.88rem' }}>
          Additional byes
        </label>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[0,1,2,3,4,5,6].map((n) => (
            <button key={n} className={`btn ${byeRuns === n ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setByeRuns(n)}
                    style={{ flex: '1 1 60px', padding: '14px 0', fontSize: '1.1rem', fontFamily: 'var(--font-mono)' }}>
              {n}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={() => setNoBallMode(null)}>Back</button>
          <button className="btn btn-primary" onClick={() => onSubmit('NO_BALL_WIDE', 0, byeRuns)}>
            Record nb+wd{byeRuns > 0 ? `+${byeRuns}b` : ''}
          </button>
        </div>
      </Modal>
    );
  }

  return null;
}

function WicketPicker({ open, onClose, match, innings, bowlingTeam, onSubmit }) {
  const [type, setType] = useState('BOWLED');
  const [fielderId, setFielderId] = useState('');
  const [outBatterId, setOutBatterId] = useState('');

  const freeHit = innings.freeHitNext === true;

  // ICC playing conditions: on a free hit only run out is permitted (we
  // don't track obstructing-field / hit-the-ball-twice in the UI).
  // Otherwise any dismissal is possible — this modal is for LEGAL-delivery
  // wickets, so we don't need to restrict for wides/no-balls here (those go
  // through the extras flow).
  const availableTypes = freeHit
    ? DISMISSAL_TYPES.filter((d) => d.value === 'RUN_OUT')
    : DISMISSAL_TYPES;

  const config = availableTypes.find((d) => d.value === type) || availableTypes[0];

  // Default the "out batter" to the striker. Reset the dismissal type when
  // the modal opens so it never lands on a now-disallowed option.
  useEffect(() => {
    if (open && innings.strikerIdx != null) {
      setOutBatterId(innings.batters[innings.strikerIdx].playerId);
      setType(freeHit ? 'RUN_OUT' : 'BOWLED');
      setFielderId('');
    }
  }, [open, innings, freeHit]);

  if (!open) return null;

  const submit = () => {
    onSubmit({
      type,
      bowlerId: config.needsBowler ? innings.currentBowlerId : null,
      fielderId: config.needsFielder ? (fielderId || null) : null,
      outBatterId: outBatterId || null,
    });
  };

  return (
    <Modal open={open} onClose={onClose}>
      <h3>Wicket</h3>
      {freeHit && (
        <p style={{ background: 'var(--amber-soft)', color: 'var(--amber)', padding: '8px 10px',
                    borderRadius: 'var(--r-sm)', fontSize: '0.82rem', marginTop: 8, marginBottom: 8 }}>
          Free hit — only run out is allowed by ICC playing conditions.
        </p>
      )}
      <div className="form-row" style={{ marginTop: 14 }}>
        <label>How?</label>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          {availableTypes.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
        </select>
      </div>

      <div className="form-row">
        <label>Out batter</label>
        <select value={outBatterId} onChange={(e) => setOutBatterId(e.target.value)}>
          {[innings.strikerIdx, innings.nonStrikerIdx].filter((i) => i != null).map((i) => {
            const b = innings.batters[i];
            return <option key={b.playerId} value={b.playerId}>{b.playerName} {i === innings.strikerIdx ? '(striker)' : '(non-striker)'}</option>;
          })}
        </select>
      </div>

      {config.needsFielder && (
        <div className="form-row">
          <label>{type === 'STUMPED' ? 'Wicket-keeper' : type === 'RUN_OUT' ? 'Fielder' : 'Catcher'}</label>
          <select value={fielderId} onChange={(e) => setFielderId(e.target.value)}>
            <option value="">— pick —</option>
            {bowlingTeam.playingXi.map((pid) => {
              const p = bowlingTeam.squad.find((sp) => sp.playerId === pid);
              return p ? <option key={pid} value={pid}>{p.name}</option> : null;
            })}
          </select>
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={submit}>Record wicket</button>
      </div>
    </Modal>
  );
}

/* ============================================================
   Change current bowler mid-over (injury)
   ============================================================ */
function ChangeBowlerPicker({ open, onClose, match, innings, bowlingTeam, refresh }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  if (!open) return null;
  // Eligible: anyone on the bowling XI who isn't the previous over's bowler
  // and isn't the current bowler.
  const eligibleIds = bowlingTeam.playingXi.filter(
    (pid) => pid !== innings.previousBowlerId && pid !== innings.currentBowlerId
  );
  const playerById = (pid) => bowlingTeam.squad.find((p) => p.playerId === pid);

  const choose = async (pid) => {
    try {
      await matchApi.changeBowler(match.id, { incomingPlayerId: pid, reason });
      toast.success('Bowler changed');
      onClose();
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  return (
    <Modal open={open} onClose={onClose}>
      <h3>Change current bowler</h3>
      <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 12 }}>
        The outgoing bowler keeps the balls already bowled this over. The new
        bowler will pick up from the next legal delivery.
      </p>
      <div className="form-row">
        <label>Reason (optional)</label>
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Injury, ICC suspension, ..." />
      </div>
      <div style={{ maxHeight: 280, overflowY: 'auto' }}>
        {eligibleIds.length === 0 && <p style={{ color: 'var(--text-3)' }}>No eligible replacement bowlers.</p>}
        {eligibleIds.map((pid) => {
          const p = playerById(pid);
          if (!p) return null;
          return (
            <button key={pid} className="btn btn-ghost"
                    onClick={() => choose(pid)}
                    style={{ width: '100%', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>{p.name}</span>
              <span style={{ color: 'var(--text-3)', fontSize: '0.78rem' }}>{p.bowlingStyle?.replace('_', ' ') || ''}</span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

/* ============================================================
   Switch batter (lineup change or retired-hurt) — NOT a dismissal
   ============================================================ */
function SwitchBatterPicker({ open, onClose, match, innings, battingTeam, refresh }) {
  const toast = useToast();
  const [outgoingId, setOutgoingId] = useState('');
  const [incomingId, setIncomingId] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) {
      setOutgoingId(innings.strikerIdx != null ? innings.batters[innings.strikerIdx].playerId : '');
      setIncomingId('');
      setReason('');
    }
  }, [open, innings]);

  if (!open) return null;

  // Outgoing list: batters currently at the crease.
  const outgoingCandidates = [];
  if (innings.strikerIdx != null) outgoingCandidates.push({ idx: innings.strikerIdx, label: '(striker)' });
  if (innings.nonStrikerIdx != null) outgoingCandidates.push({ idx: innings.nonStrikerIdx, label: '(non-striker)' });

  // Incoming list: any XI player not currently at the crease and not out.
  const usedIds = new Set();
  if (innings.strikerIdx != null) usedIds.add(innings.batters[innings.strikerIdx].playerId);
  if (innings.nonStrikerIdx != null) usedIds.add(innings.batters[innings.nonStrikerIdx].playerId);

  const incomingCandidates = battingTeam.playingXi.filter((pid) => {
    if (usedIds.has(pid)) return false;
    const bc = innings.batters.find((b) => b.playerId === pid);
    if (bc && bc.out) return false;
    return true;
  });

  // Reason required if any ball already bowled.
  const ballsBowled = innings.overs.reduce((s, o) => s + (o.legalBalls || 0), 0);
  const reasonRequired = ballsBowled > 0;

  const submit = async () => {
    if (!outgoingId || !incomingId) return toast.error('Pick both batters');
    if (reasonRequired && !reason.trim()) return toast.error('Reason is required mid-innings');
    try {
      await matchApi.switchBatter(match.id, {
        outgoingPlayerId: outgoingId,
        incomingPlayerId: incomingId,
        reason: reason.trim() || null,
      });
      toast.success('Batter switched');
      onClose();
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  return (
    <Modal open={open} onClose={onClose}>
      <h3>Switch batter</h3>
      <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 12 }}>
        Use this for a lineup change (no ball faced) or to retire a batter. The leaving batter
        stays eligible to return later — they are NOT marked out.
      </p>

      <div className="form-row">
        <label>Out — who's leaving</label>
        <select value={outgoingId} onChange={(e) => setOutgoingId(e.target.value)}>
          {outgoingCandidates.map((c) => {
            const b = innings.batters[c.idx];
            return <option key={b.playerId} value={b.playerId}>{b.playerName} {c.label}</option>;
          })}
        </select>
      </div>

      <div className="form-row">
        <label>In — replacement</label>
        <select value={incomingId} onChange={(e) => setIncomingId(e.target.value)}>
          <option value="">— pick —</option>
          {incomingCandidates.map((pid) => {
            const p = battingTeam.squad.find((sp) => sp.playerId === pid);
            const bc = innings.batters.find((b) => b.playerId === pid);
            const note = bc?.retired ? ' (returning, retired earlier)' : '';
            return p ? <option key={pid} value={pid}>{p.name}{note}</option> : null;
          })}
        </select>
      </div>

      <div className="form-row">
        <label>Reason {reasonRequired && <span style={{ color: 'var(--hot)' }}>*</span>}</label>
        <input value={reason} onChange={(e) => setReason(e.target.value)}
               placeholder={reasonRequired ? 'Retired hurt, runner needed, ...' : 'Optional — pre-first-ball lineup change'} />
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={submit}>Switch</button>
      </div>
    </Modal>
  );
}

/* ============================================================
   Change overs per innings (DLS rain cut)
   ============================================================ */
function OversPicker({ open, onClose, match, refresh }) {
  const toast = useToast();
  const [overs, setOvers] = useState(match.oversPerInnings);
  // Default scope is the current innings — that's the common case for an
  // in-progress DLS adjustment. Admin can broaden to "all innings" (match
  // default) or pin to a specific innings if multiple are in play.
  const [scope, setScope] = useState(String(match.currentInningsIdx ?? 0));

  useEffect(() => {
    if (open) {
      setOvers(match.oversPerInnings);
      setScope(String(match.currentInningsIdx ?? 0));
    }
  }, [open, match]);
  if (!open) return null;

  const submit = async () => {
    const n = parseInt(overs, 10);
    if (isNaN(n) || n < 1) return toast.error('Overs must be >= 1');
    try {
      const body = { oversPerInnings: n };
      if (scope !== 'default') body.inningsIdx = parseInt(scope, 10);
      await matchApi.setOvers(match.id, body);
      toast.success('Overs updated');
      onClose();
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  // Show the existing per-innings override (if any) so admin knows what's
  // currently in force before they override it.
  const currentForScope = (() => {
    if (scope === 'default') return match.oversPerInnings;
    const inn = match.innings?.[parseInt(scope, 10)];
    return inn?.oversLimitOverride ?? match.oversPerInnings;
  })();

  return (
    <Modal open={open} onClose={onClose}>
      <h3>Overs per innings</h3>
      <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 12 }}>
        For DLS / rain cuts. Choose which innings the new overs apply to —
        most rain cuts only affect the chasing innings, so the default is the
        current one.
      </p>

      <div className="form-row">
        <label>Apply to</label>
        <select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="default">Match default (all innings without their own override)</option>
          {match.innings?.map((inn, idx) => (
            <option key={idx} value={String(idx)}>
              Innings {inn.inningsNumber} — {inn.battingTeamName}
              {inn.oversLimitOverride != null ? ` (currently ${inn.oversLimitOverride} ov)` : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="form-row">
        <label>New overs limit</label>
        <input type="number" min="1" value={overs}
               onChange={(e) => setOvers(e.target.value)} autoFocus />
        <div style={{ fontSize: '0.78rem', color: 'var(--text-3)', marginTop: 4 }}>
          Currently in force for this scope: {currentForScope}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={submit}>Save</button>
      </div>
    </Modal>
  );
}

/* ============================================================
   Set revised target — only used in innings 2 with DLS-style adjustment
   ============================================================ */
function TargetPicker({ open, onClose, match, refresh }) {
  const toast = useToast();
  const i1 = match.innings?.[0];
  const naturalTarget = i1 ? (i1.totalRuns + 1) : null;
  const [target, setTarget] = useState(match.targetOverride ?? naturalTarget ?? '');

  useEffect(() => {
    if (open) setTarget(match.targetOverride ?? naturalTarget ?? '');
  }, [open, match, naturalTarget]);

  if (!open) return null;

  const submit = async () => {
    const n = parseInt(target, 10);
    if (isNaN(n) || n < 1) return toast.error('Target must be >= 1');
    try {
      await matchApi.setTarget(match.id, { target: n });
      toast.success('Target set');
      onClose();
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  return (
    <Modal open={open} onClose={onClose}>
      <h3>Revised target</h3>
      <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 12 }}>
        Use this if the chase target differs from innings-1 total + 1 (e.g. DLS revision after rain).
        Natural target was <strong>{naturalTarget ?? '—'}</strong>.
      </p>
      <div className="form-row">
        <label>Target runs</label>
        <input type="number" min="1" value={target}
               onChange={(e) => setTarget(e.target.value)} autoFocus />
      </div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={submit}>Save target</button>
      </div>
    </Modal>
  );
}