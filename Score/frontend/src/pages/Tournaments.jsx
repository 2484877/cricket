import { useEffect, useState } from 'react';
import { Spinner, Empty, Modal } from '../components/UI';
import { tournamentApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { fmtDateTime } from '../utils/format';

const empty = { name: '', shortName: '', startDate: '', endDate: '' };

export default function Tournaments() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);

  const load = () => tournamentApi.list().then(setItems).catch(() => setItems([]));
  useEffect(() => { load(); }, []);

  const create = async () => {
    try {
      const body = {
        ...form,
        startDate: form.startDate ? new Date(form.startDate).toISOString() : null,
        endDate:   form.endDate   ? new Date(form.endDate).toISOString()   : null,
      };
      await tournamentApi.create(body);
      toast.success('Created');
      setOpen(false);
      setForm(empty);
      load();
    } catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <span className="eyebrow">Catalog</span>
          <h1 style={{ marginTop: 6 }}>Tournaments</h1>
        </div>
        <button className="btn btn-primary" onClick={() => setOpen(true)}>+ New tournament</button>
      </div>

      <div className="card">
        {!items && <Spinner />}
        {items && items.length === 0 && <Empty title="No tournaments yet" hint="Tournaments are optional — matches can also be one-offs." />}
        {items && items.length > 0 && (
          <table>
            <thead>
              <tr><th>Name</th><th>Short</th><th>Start</th><th>End</th></tr>
            </thead>
            <tbody>
              {items.map((t) => (
                <tr key={t.id}>
                  <td><strong>{t.name}</strong></td>
                  <td className="mono" style={{ color: 'var(--text-2)' }}>{t.shortName || '—'}</td>
                  <td className="mono" style={{ color: 'var(--text-3)' }}>{fmtDateTime(t.startDate)}</td>
                  <td className="mono" style={{ color: 'var(--text-3)' }}>{fmtDateTime(t.endDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)}>
        <h3>New tournament</h3>
        <div className="form-row" style={{ marginTop: 14 }}>
          <label>Name</label>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div className="form-row">
          <label>Short name</label>
          <input value={form.shortName} onChange={(e) => setForm({ ...form, shortName: e.target.value })} placeholder="IPL 2026" />
        </div>
        <div className="form-grid">
          <div className="form-row">
            <label>Start date</label>
            <input type="datetime-local" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </div>
          <div className="form-row">
            <label>End date</label>
            <input type="datetime-local" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={create}>Create</button>
        </div>
      </Modal>
    </>
  );
}
