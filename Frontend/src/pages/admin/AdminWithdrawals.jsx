import { useEffect, useState } from 'react';
import { Spinner, Empty } from '../../components/UI';
import { adminApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import { fmtINR, fmtDateTime } from '../../utils/format';

export default function AdminWithdrawals() {
  const toast = useToast();
  const [pending, setPending] = useState(null);

  const load = () => adminApi.pendingWithdrawals().then(setPending).catch(() => setPending([]));
  useEffect(() => { load(); }, []);

  const review = async (w, decision) => {
    const note = prompt(`Note for ${decision}?`, decision === 'REJECT' ? 'KYC mismatch' : '');
    if (note === null) return;
    try {
      await adminApi.review(w.id, { decision, note });
      toast.success(`Withdrawal ${decision.toLowerCase()}d`);
      load();
    } catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <span className="eyebrow">Payouts</span>
      <h1 style={{ marginTop: 8 }}>Withdrawals</h1>
      <p style={{ color: 'var(--text-2)', marginTop: 6 }}>
        Reject if you spot rule violations — the amount is auto-refunded to the user's wallet.
      </p>

      <div className="card" style={{ marginTop: 24 }}>
        {!pending && <Spinner />}
        {pending && pending.length === 0 && <Empty title="Clean queue" hint="No pending withdrawals." />}
        {pending && pending.length > 0 && (
          <table>
            <thead>
              <tr><th>Requested</th><th>User</th><th>Amount</th><th>Method</th><th>Destination</th><th></th></tr>
            </thead>
            <tbody>
              {pending.map((w) => (
                <tr key={w.id} className="row-hover">
                  <td className="mono" style={{ color: 'var(--text-3)' }}>{fmtDateTime(w.createdAt)}</td>
                  <td className="mono" style={{ color: 'var(--text-2)' }}>{w.userId.slice(-8)}</td>
                  <td className="mono" style={{ color: 'var(--gold)' }}>{fmtINR(w.amount)}</td>
                  <td>{w.payoutMethod}</td>
                  <td style={{ color: 'var(--text-2)' }}>{w.payoutDestination}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-primary btn-sm" onClick={() => review(w, 'APPROVE')}>Approve</button>{' '}
                    <button className="btn btn-ghost btn-sm" onClick={() => review(w, 'MARK_PAID')}>Mark paid</button>{' '}
                    <button className="btn btn-danger btn-sm" onClick={() => review(w, 'REJECT')}>Reject</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}