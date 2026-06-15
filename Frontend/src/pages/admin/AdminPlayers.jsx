import { useEffect, useState } from 'react';
import { Spinner, Modal } from '../../components/UI';
import { adminApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';

const empty = { name: '', country: '', role: 'BATSMAN', credits: 8.0, active: true };

export default function AdminPlayers() {
  const toast = useToast();
  const [players, setPlayers] = useState(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);

  // See AdminUsers for the explainer — never pass an async function as the
  // useEffect callback; React will try to call the returned Promise as cleanup.
  const load = () => adminApi.listPlayers().then(setPlayers).catch(() => setPlayers([]));
  useEffect(() => { load(); }, []);

  const openCreate = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (p) => { setEditing(p); setForm({ ...p }); setOpen(true); };

  const save = async () => {
    try {
      if (editing) await adminApi.updatePlayer(editing.id, form);
      else await adminApi.createPlayer(form);
      toast.success(editing ? 'Updated' : 'Added');
      setOpen(false); load();
    } catch (e) { toast.error(e.message); }
  };

  const del = async (p) => {
    if (!confirm(`Remove ${p.name}?`)) return;
    try { await adminApi.deletePlayer(p.id); toast.success('Removed'); load(); }
    catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <span className="eyebrow">Master list</span>
          <h1 style={{ marginTop: 8 }}>Cricket players</h1>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>+ Add player</button>
      </div>

      <div className="card" style={{ marginTop: 24 }}>
        {!players && <Spinner />}
        {players && players.length === 0 && <p style={{ color: 'var(--text-3)' }}>No players yet.</p>}
        {players && players.length > 0 && (
          <table>
            <thead>
              <tr><th>Name</th><th>Country</th><th>Role</th><th>Credits</th><th>Active</th><th></th></tr>
            </thead>
            <tbody>
              {players.map((p) => (
                <tr key={p.id} className="row-hover">
                  <td><strong>{p.name}</strong></td>
                  <td style={{ color: 'var(--text-2)' }}>{p.country}</td>
                  <td><span className="badge completed">{p.role}</span></td>
                  <td className="mono" style={{ color: 'var(--gold)' }}>{p.credits?.toFixed(1)}</td>
                  <td>
                    <span className={`badge ${p.active ? 'upcoming' : 'completed'}`}>
                      {p.active ? 'Yes' : 'No'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => openEdit(p)}>Edit</button>{' '}
                    <button className="btn btn-danger btn-sm" onClick={() => del(p)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)}>
        <h3>{editing ? 'Edit player' : 'Add player'}</h3>
        <div className="form-row" style={{ marginTop: 14 }}>
          <label>Name</label>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div className="form-grid">
          <div className="form-row">
            <label>Country</label>
            <input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
          </div>
          <div className="form-row">
            <label>Role</label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option>BATSMAN</option><option>BOWLER</option><option>ALL_ROUNDER</option><option>WICKET_KEEPER</option>
            </select>
          </div>
        </div>
        <div className="form-grid">
          <div className="form-row">
            <label>Credits</label>
            <input type="number" step="0.5" value={form.credits} onChange={(e) => setForm({ ...form, credits: Number(e.target.value) })} />
          </div>
          <div className="form-row">
            <label>Active</label>
            <select value={String(form.active)} onChange={(e) => setForm({ ...form, active: e.target.value === 'true' })}>
              <option value="true">Yes</option><option value="false">No</option>
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={save}>{editing ? 'Save' : 'Add'}</button>
        </div>
      </Modal>
    </>
  );
}