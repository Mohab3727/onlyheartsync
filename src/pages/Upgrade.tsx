import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, priceLabel, type BillingStatus, type Plan, type User } from '../lib/api';
import { useAuth } from '../lib/auth';
import { AIBadge, Spinner } from '../components/Brand';
import { IconCheck, IconCrown, IconInfo, IconSpark } from '../components/Layout';

type PlansResponse = { plans: Plan[]; billing: BillingStatus; currentPlan: string; usage: { count: number; limit: number | null } };

export default function Upgrade() {
  const { user, refresh } = useAuth();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<PlansResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  useEffect(() => {
    api<PlansResponse>('/api/billing/plans')
      .then((r) => setData(r))
      .catch((e) => setError(e.message || 'Plans could not be loaded.'))
      .finally(() => setLoading(false));
  }, []);

  // Return from Stripe Checkout: confirm the session server-side (never trust the redirect alone).
  useEffect(() => {
    const sessionId = params.get('session_id');
    const outcome = params.get('outcome');
    if (outcome === 'cancelled') {
      setNotice({ tone: 'warn', text: 'Checkout was cancelled — no payment was taken.' });
      setParams(new URLSearchParams(), { replace: true });
      return;
    }
    if (!sessionId) return;
    const clean = new URLSearchParams(params);
    clean.delete('session_id'); clean.delete('outcome'); clean.delete('plan');
    setParams(clean, { replace: true });
    api<{ upgraded: boolean; plan: string; message: string }>(`/api/billing/confirm?session_id=${encodeURIComponent(sessionId)}`)
      .then(async (r) => {
        setNotice({ tone: r.upgraded ? 'ok' : 'warn', text: r.message });
        await refresh();
      })
      .catch((e) => setNotice({ tone: 'warn', text: e.message || 'We could not confirm the payment yet.' }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function checkout(planId: string) {
    if (!user) { window.location.href = `/login?next=${encodeURIComponent('/upgrade')}`; return; }
    setBusy(planId); setNotice(null); setError('');
    try {
      const r = await api<{ url: string }>('/api/billing/checkout', { method: 'POST', body: JSON.stringify({ planId }) });
      window.location.href = r.url;
    } catch (e: any) {
      setNotice({ tone: 'warn', text: e.message || 'Checkout is unavailable right now.' });
      setBusy(null);
    }
  }

  async function manage() {
    setBusy('portal'); setNotice(null);
    try {
      const r = await api<{ url: string }>('/api/billing/portal', { method: 'POST', body: '{}' });
      window.location.href = r.url;
    } catch (e: any) {
      setNotice({ tone: 'warn', text: e.message || 'The billing portal is unavailable right now.' });
      setBusy(null);
    }
  }

  if (loading) return <div className="page-center" role="status"><Spinner /><span>Loading plans…</span></div>;
  if (error || !data) return <div className="page-center" role="alert"><h2>Plans unavailable</h2><p>{error}</p><button className="btn" onClick={() => location.reload()}>Try again</button></div>;

  const current = data.currentPlan;
  const stripeReady = data.billing.configured;

  return (
    <div className="page upgrade-page">
      {notice && (
        <div className={`notice ${notice.tone}`} role={notice.tone === 'warn' ? 'alert' : 'status'}>
          {notice.tone === 'warn' ? <IconInfo size={18} /> : <IconCheck size={18} />}
          <span>{notice.text}</span>
        </div>
      )}

      <header className="page-head center">
        <span className="eyebrow"><IconCrown size={14} /> Membership</span>
        <h1>Make every connection count</h1>
        <p>HeartSync is free to explore. Members get generous daily conversation, priority replies and early access to new AI personalities.</p>
      </header>

      {!stripeReady && (
        <div className="notice warn billing-unavailable" role="status">
          <IconInfo size={18} />
          <span>
            <strong>Card checkout is not connected yet.</strong> This deployment has no payment provider configured, so paid upgrades
            can’t be purchased right now — everything on the Spark plan works in full. No charges will be made.
          </span>
        </div>
      )}

      <div className="plan-grid">
        {data.plans.map((p) => {
          const isCurrent = p.id === current;
          const isFree = p.id === 'free';
          return (
            <article key={p.id} className={`plan-card${p.recommended ? ' featured' : ''}${isCurrent ? ' current' : ''}`}>
              {p.recommended && <span className="plan-ribbon">Most popular</span>}
              {isCurrent && <span className="plan-current-tag"><IconCheck size={13} /> Your plan</span>}
              <h3>{p.name}</h3>
              <div className="plan-price">
                <strong>{priceLabel(p.priceCents)}</strong>
                <span>{p.priceCents === 0 ? 'forever' : p.cadence}</span>
              </div>
              <p className="plan-blurb">{p.blurb}</p>
              <ul className="plan-features">
                {p.features.map((f) => <li key={f}><IconCheck size={15} /><span>{f}</span></li>)}
              </ul>
              {isFree ? (
                isCurrent
                  ? <button className="btn btn-outline btn-block" disabled>Current plan</button>
                  : <button className="btn btn-outline btn-block" disabled>Included</button>
              ) : isCurrent ? (
                stripeReady
                  ? <button className="btn btn-outline btn-block" onClick={manage} disabled={busy === 'portal'}>
                      {busy === 'portal' ? <Spinner small /> : 'Manage billing'}
                    </button>
                  : <button className="btn btn-outline btn-block" disabled>Active subscription</button>
              ) : (
                <button
                  className={`btn btn-block${p.recommended ? '' : ' btn-outline'}`}
                  onClick={() => checkout(p.id)}
                  disabled={!stripeReady || busy === p.id}
                  title={!stripeReady ? 'Requires a payment provider to be configured in Settings' : undefined}
                >
                  {busy === p.id ? <Spinner small /> : !stripeReady ? 'Checkout unavailable' : `Choose ${p.name}`}
                </button>
              )}
            </article>
          );
        })}
      </div>

      <section className="upgrade-notes">
        <div className="upgrade-note-card">
          <AIBadge subtle label="AI-powered" />
          <h3>What “priority replies” means</h3>
          <p>Replies always come from AI characters. Membership increases how many messages you can exchange per day and lets your messages skip the queue during busy hours — it never changes who you are talking to: always an AI character, never a real person.</p>
        </div>
        <div className="upgrade-note-card">
          <IconSpark size={18} />
          <h3>Honest billing</h3>
          <p>Payments are processed by Stripe when configured. HeartSync never shows a paid state that the payment provider hasn’t confirmed. Cancel any time from the billing portal.</p>
          {user && (
            <p className="muted small">
              Current plan: <strong>{data.plans.find((p) => p.id === current)?.name || current}</strong>
              {data.usage.limit != null ? ` · ${Math.max(0, data.usage.limit - data.usage.count)} of ${data.usage.limit} messages left today` : ''}
            </p>
          )}
          {!user && <p className="muted small"><Link to="/login?next=%2Fupgrade">Sign in</Link> to choose a plan.</p>}
        </div>
      </section>

      <p className="fineprint center">
        By subscribing you agree to the <Link to="/terms">Terms</Link> and acknowledge the <Link to="/ai-disclosure">AI disclosure</Link>.
        HeartSync is for adults 18+ only.
      </p>
    </div>
  );
}
