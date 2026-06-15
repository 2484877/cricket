import { Link } from 'react-router-dom';

export default function Landing() {
  return (
    <div className="shell">
      <div /> {/* empty for gutter alignment */}
      <main className="shell-main fade-in" style={{ minHeight: '70vh' }}>
        <section style={{ paddingTop: 60, paddingBottom: 60 }}>
          <span className="eyebrow">Fantasy cricket, refined</span>
          <h1 style={{ marginTop: 14, maxWidth: 720 }}>
            Pick your <em style={{ fontStyle: 'italic', color: 'var(--emerald-400)' }}>eleven</em>.
            Play the over. Bank the win.
          </h1>
          <p
            style={{
              color: 'var(--text-2)',
              fontSize: '1.05rem',
              maxWidth: 580,
              marginTop: 20,
            }}
          >
            Free-entry contests, ball-by-ball live scoring, and a clean wallet you control.
            No nonsense — just cricket.
          </p>
          <div style={{ marginTop: 32, display: 'flex', gap: 12 }}>
            <Link to="/signup" className="btn btn-primary btn-lg">Create account</Link>
            <Link to="/login" className="btn btn-ghost btn-lg">Log in</Link>
          </div>
        </section>

        <section className="match-grid" style={{ marginTop: 40 }}>
          {[
            { t: 'Free entry, always', d: 'Every contest is free to join. You watch a quick ad, you play.' },
            { t: 'Two wallets', d: 'Real money for cashouts. Runs for consolation prizes — convertible 100:1.' },
            { t: 'Live updates', d: 'Scorecards refresh every 30 seconds and the leaderboard moves with each over.' },
          ].map((f, i) => (
            <div key={i} className="card hover">
              <span className="eyebrow">0{i + 1}</span>
              <h3 style={{ marginTop: 10, marginBottom: 8 }}>{f.t}</h3>
              <p style={{ color: 'var(--text-2)' }}>{f.d}</p>
            </div>
          ))}
        </section>
      </main>
      <div />
    </div>
  );
}