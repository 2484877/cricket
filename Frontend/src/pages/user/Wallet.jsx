import { useEffect, useState } from 'react';
import Shell from '../../components/Shell';
import { Spinner, Empty } from '../../components/UI';
import { walletApi, withdrawalApi } from '../../api/endpoints';
import { fmtINR, fmtCoins, fmtDateTime } from '../../utils/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function Wallet() {
  const { refreshUser } = useAuth();
  const toast = useToast();

  const [wallet, setWallet] = useState(null);
  const [txs, setTxs] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [tab, setTab] = useState('overview');

  const [coinsToConvert, setCoinsToConvert] = useState(100);
  const [wd, setWd] = useState({ amount: '', payoutMethod: 'UPI', payoutDestination: '' });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [w, t, ws] = await Promise.all([
        walletApi.get(),
        walletApi.transactions(),
        withdrawalApi.mine(),
      ]);
      setWallet(w);
      setTxs(t);
      setWithdrawals(ws);
    } catch (e) { toast.error(e.message); }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const onConvert = async () => {
    const coins = Number(coinsToConvert);
    if (!coins || coins < 100) return toast.error('Minimum 100 Runs');
    setBusy(true);
    try {
      const r = await walletApi.convert(coins);
      toast.success(`Converted: ${fmtINR(r.creditedRupees)} credited`);
      setCoinsToConvert(100);
      await load();
      await refreshUser();
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  const onWithdraw = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await withdrawalApi.request({
        amount: Number(wd.amount),
        payoutMethod: wd.payoutMethod,
        payoutDestination: wd.payoutDestination,
      });
      toast.success('Withdrawal requested — awaiting review');
      setWd({ amount: '', payoutMethod: 'UPI', payoutDestination: '' });
      await load();
      await refreshUser();
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  if (!wallet) return <Shell><Spinner /></Shell>;

  return (
    <Shell>
      <span className="eyebrow">Your money</span>
      <h1 style={{ marginTop: 10 }}>Wallet</h1>

      {/* Balance cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 24 }}>
        <div className="card" style={{ background: 'linear-gradient(135deg, var(--ink-3), var(--ink-1))', borderColor: 'var(--line-emerald)' }}>
          <span className="eyebrow">Real money</span>
          <div className="mono" style={{ fontSize: '2.4rem', marginTop: 8, color: 'var(--emerald-400)', letterSpacing: '-0.02em' }}>
            {fmtINR(wallet.realMoney)}
          </div>
          <p style={{ color: 'var(--text-3)', fontSize: '0.85rem', marginTop: 6 }}>
            Withdraw to UPI or bank.
          </p>
        </div>
        <div className="card" style={{ background: 'linear-gradient(135deg, var(--ink-3), var(--ink-1))', borderColor: 'rgba(232,194,107,0.35)' }}>
          <span className="eyebrow" style={{ color: 'var(--gold)' }}>Runs</span>
          <div className="mono" style={{ fontSize: '2.4rem', marginTop: 8, color: 'var(--gold)', letterSpacing: '-0.02em' }}>
            {wallet.gameCoins}
          </div>
          <p style={{ color: 'var(--text-3)', fontSize: '0.85rem', marginTop: 6 }}>
            100 Runs = ₹1. Convert below.
          </p>
        </div>
      </div>

      <div className="tabs" style={{ marginTop: 28 }}>
        <button className={`tab ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>Overview</button>
        <button className={`tab ${tab === 'convert' ? 'active' : ''}`} onClick={() => setTab('convert')}>Convert</button>
        <button className={`tab ${tab === 'withdraw' ? 'active' : ''}`} onClick={() => setTab('withdraw')}>Withdraw</button>
        <button className={`tab ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>History</button>
      </div>

      {tab === 'overview' && (
        <div className="card">
          <h3>Recent activity</h3>
          {txs.length === 0
            ? <Empty title="Nothing yet" hint="Win a contest to see your first credit here." />
            : (
              <table style={{ marginTop: 8 }}>
                <thead>
                  <tr><th>When</th><th>Type</th><th>Note</th><th style={{ textAlign: 'right' }}>Amount</th></tr>
                </thead>
                <tbody>
                  {txs.slice(0, 8).map((t) => (
                    <tr key={t.id}>
                      <td className="mono" style={{ color: 'var(--text-3)' }}>{fmtDateTime(t.createdAt)}</td>
                      <td>
                        <span className={`badge ${t.type === 'CREDIT' ? 'upcoming' : 'completed'}`}>
                          {t.type}
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-2)' }}>{t.note}</td>
                      <td className="mono" style={{
                        textAlign: 'right',
                        color: t.type === 'CREDIT' ? 'var(--emerald-400)' : 'var(--crimson-soft)',
                      }}>
                        {t.currency === 'REAL' ? fmtINR(t.amount) : fmtCoins(t.gameCoinAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </div>
      )}

      {tab === 'convert' && (
        <div className="card" style={{ maxWidth: 480 }}>
          <h3 style={{ marginBottom: 6 }}>Convert Runs → real money</h3>
          <p style={{ color: 'var(--text-2)', fontSize: '0.9rem', marginBottom: 16 }}>
            Available: <strong style={{ color: 'var(--gold)' }}>R {wallet.gameCoins}</strong>.
            You'll receive <strong style={{ color: 'var(--emerald-400)' }}>{fmtINR(coinsToConvert / 100)}</strong>.
          </p>
          <div className="form-row">
            <label>Runs to convert</label>
            <input
              type="number"
              min="100"
              step="100"
              value={coinsToConvert}
              onChange={(e) => setCoinsToConvert(e.target.value)}
            />
          </div>
          <button className="btn btn-primary" onClick={onConvert} disabled={busy}>
            {busy ? 'Converting…' : 'Convert'}
          </button>
        </div>
      )}

      {tab === 'withdraw' && (
        <>
          <form className="card" style={{ maxWidth: 480 }} onSubmit={onWithdraw}>
            <h3 style={{ marginBottom: 6 }}>Request withdrawal</h3>
            <p style={{ color: 'var(--text-2)', fontSize: '0.9rem', marginBottom: 16 }}>
              Funds are debited immediately and refunded if the request is rejected.
            </p>
            <div className="form-row">
              <label>Amount (₹)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={wd.amount}
                onChange={(e) => setWd({ ...wd, amount: e.target.value })}
                required
              />
            </div>
            <div className="form-grid">
              <div className="form-row">
                <label>Method</label>
                <select value={wd.payoutMethod} onChange={(e) => setWd({ ...wd, payoutMethod: e.target.value })}>
                  <option value="UPI">UPI</option>
                  <option value="BANK">Bank transfer</option>
                </select>
              </div>
              <div className="form-row">
                <label>{wd.payoutMethod === 'UPI' ? 'UPI id' : 'Account number'}</label>
                <input
                  type="text"
                  value={wd.payoutDestination}
                  onChange={(e) => setWd({ ...wd, payoutDestination: e.target.value })}
                  required
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Submitting…' : 'Request withdrawal'}
            </button>
          </form>

          <div className="card" style={{ marginTop: 22 }}>
            <h3>Past requests</h3>
            {withdrawals.length === 0
              ? <Empty title="No withdrawals yet" />
              : (
                <table style={{ marginTop: 10 }}>
                  <thead>
                    <tr><th>When</th><th>Amount</th><th>Method</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {withdrawals.map((w) => (
                      <tr key={w.id}>
                        <td className="mono" style={{ color: 'var(--text-3)' }}>{fmtDateTime(w.createdAt)}</td>
                        <td className="mono">{fmtINR(w.amount)}</td>
                        <td>{w.payoutMethod} · {w.payoutDestination}</td>
                        <td>
                          <span className={`badge ${
                            w.status === 'PAID' ? 'upcoming' :
                            w.status === 'REJECTED' ? 'live' : 'completed'
                          }`}>{w.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </div>
        </>
      )}

      {tab === 'history' && (
        <div className="card">
          <h3>All transactions</h3>
          {txs.length === 0
            ? <Empty title="Nothing yet" />
            : (
              <table style={{ marginTop: 8 }}>
                <thead>
                  <tr><th>When</th><th>Type</th><th>Currency</th><th>Note</th><th style={{ textAlign: 'right' }}>Amount</th></tr>
                </thead>
                <tbody>
                  {txs.map((t) => (
                    <tr key={t.id}>
                      <td className="mono" style={{ color: 'var(--text-3)' }}>{fmtDateTime(t.createdAt)}</td>
                      <td><span className={`badge ${t.type === 'CREDIT' ? 'upcoming' : 'completed'}`}>{t.type}</span></td>
                      <td style={{ color: 'var(--text-2)' }}>{t.currency}</td>
                      <td style={{ color: 'var(--text-2)' }}>{t.note}</td>
                      <td className="mono" style={{
                        textAlign: 'right',
                        color: t.type === 'CREDIT' ? 'var(--emerald-400)' : 'var(--crimson-soft)',
                      }}>
                        {t.currency === 'REAL' ? fmtINR(t.amount) : fmtCoins(t.gameCoinAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </div>
      )}
    </Shell>
  );
}