import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Spinner, Empty, PhaseBadge, Modal } from '../components/UI';
import { matchApi, teamApi, tournamentApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { fmtDateTime } from '../utils/format';

const emptyForm = {
  tournamentId: '',
  format: 'T20',
  oversPerInnings: 20,
  teamAId: '', teamBId: '',
  venue: '',
  startsAt: '',
};

export default function MatchesList() {
  const toast = useToast();
  const nav = useNavigate();
  const [matches, setMatches] = useState(null);
  const [teams, setTeams] = useState([]);
  const [tournaments, setTournaments] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const load = () => {
    matchApi.list().then(setMatches).catch(() => setMatches([]));
    teamApi.list().then(setTeams).catch(() => setTeams([]));
    tournamentApi.list().then(setTournaments).catch(() => setTournaments([]));
  };
  useEffect(() => { load(); }, []);

  const create = async () => {
    try {
      const body = {
        ...form,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        tournamentId: form.tournamentId || null,
      };
      const m = await matchApi.create(body);
      toast.success('Match created');
      setOpen(false);
      setForm(emptyForm);
      nav(`/matches/${m.id}`);
    } catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <span className="eyebrow">Schedule</span>
          <h1 style={{ marginTop: 6 }}>Matches</h1>
        </div>
        <button className="btn btn-primary" onClick={() => setOpen(true)}>+ New match</button>
      </div>

      <div className="card">
        {!matches && <Spinner />}
        {matches && matches.length === 0 && (
          <Empty title="No matches yet" hint="Create your first match to start scoring." />
        )}
        {matches && matches.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Teams</th>
                <th>Tournament</th>
                <th>Format</th>
                <th>Starts</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {matches.map((m) => (
                <tr key={m.id} className="row-hover" style={{ cursor: 'pointer' }}
                    onClick={() => nav(`/matches/${m.id}`)}>
                  <td>
                    <strong>{m.teamA?.shortName || m.teamA?.name}</strong>
                    <span style={{ color: 'var(--text-3)', margin: '0 8px' }}>vs</span>
                    <strong>{m.teamB?.shortName || m.teamB?.name}</strong>
                  </td>
                  <td style={{ color: 'var(--text-2)' }}>{m.tournamentName || '—'}</td>
                  <td><span className="badge completed">{m.format}</span></td>
                  <td className="mono" style={{ color: 'var(--text-3)' }}>{fmtDateTime(m.startsAt)}</td>
                  <td><PhaseBadge status={m.status} /></td>
                  <td style={{ textAlign: 'right' }}>
                    <Link className="btn btn-ghost btn-sm" to={`/matches/${m.id}`}>Open</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)}>
        <h3>New match</h3>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginBottom: 16 }}>
          Both teams must already have a squad of ≥11 players.
        </p>
        <div className="form-grid">
          <div className="form-row">
            <label>Team A</label>
            <select value={form.teamAId} onChange={(e) => setForm({ ...form, teamAId: e.target.value })}>
              <option value="">— pick —</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div className="form-row">
            <label>Team B</label>
            <select value={form.teamBId} onChange={(e) => setForm({ ...form, teamBId: e.target.value })}>
              <option value="">— pick —</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
        </div>
        <div className="form-grid">
          <div className="form-row">
            <label>Format</label>
            <select value={form.format} onChange={(e) => {
              const f = e.target.value;
              setForm({ ...form, format: f, oversPerInnings: f === 'T20' ? 20 : f === 'ODI' ? 50 : 90 });
            }}>
              <option>T20</option><option>ODI</option><option>TEST</option>
            </select>
          </div>
          <div className="form-row">
            <label>Overs per innings</label>
            <input type="number" min="1" value={form.oversPerInnings}
                   onChange={(e) => setForm({ ...form, oversPerInnings: Number(e.target.value) })} />
          </div>
        </div>
        <div className="form-row">
          <label>Tournament (optional)</label>
          <select value={form.tournamentId} onChange={(e) => setForm({ ...form, tournamentId: e.target.value })}>
            <option value="">— none —</option>
            {tournaments.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div className="form-row">
          <label>Venue</label>
          <input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
        </div>
        <div className="form-row">
          <label>Starts at</label>
          <input type="datetime-local" value={form.startsAt}
                 onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={create}>Create</button>
        </div>
      </Modal>
    </>
  );
}
