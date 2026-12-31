import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, timeAgo, type Persona, type User } from '../lib/api';
import { useAuth } from '../lib/auth';
import { AIBadge, Spinner } from '../components/Brand';
import { ConfirmDialog, Modal } from '../components/Modal';
import { IconCheck, IconInfo, IconLock, IconShield, IconTrash, IconUser } from '../components/Layout';

type AccountData = {
  user: User;
  stats: { conversations: number; messages: number };
  blocked: { slug: string; name: string; avatarUrl: string; tagline: string; blockedAt: string }[];
  reports: { id: string; slug: string; name: string; category: string; status: string; createdAt: string }[];
};

type Notice = { tone: 'ok' | 'warn'; text: string } | null;

export default function Account() {
  const { user, refresh, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<AccountData | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [showExport, setShowExport] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [exportJson, setExportJson] = useState<string>('');

  useEffect(() => {
    api<AccountData>('/api/account').then((d) => { setData(d); setName(d.user.displayName); })
      .catch((e) => setError(e.message || 'Account details could not be loaded.'));
  }, []);

  const assurance = user?.ageAssurance;
  const verified = !!user?.ageVerified;

  async function saveName(e: FormEvent) {
    e.preventDefault();
    setSavingName(true); setNotice(null);
    try {
      const r = await api<{ user: User }>('/api/auth/profile', { method: 'POST', body: JSON.stringify({ displayName: name }) });
      setUser(r.user);
      setNotice({ tone: 'ok', text: 'Display name updated.' });
    } catch (e: any) { setNotice({ tone: 'warn', text: e.message || 'Could not update your name.' }); }
    finally { setSavingName(false); }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwError('');
    if (pw.next !== pw.confirm) { setPwError('New passwords do not match.'); return; }
    setPwBusy(true);
    try {
      await api('/api/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword: pw.current, newPassword: pw.next }) });
      setShowPw(false); setPw({ current: '', next: '', confirm: '' });
      setNotice({ tone: 'ok', text: 'Password changed. Other sessions were signed out.' });
    } catch (e: any) { setPwError(e.message || 'Could not change your password.'); }
    finally { setPwBusy(false); }
  }

  async function unblock(slug: string) {
    try {
      await api(`/api/profiles/${slug}/block`, { method: 'DELETE' });
      setData((d) => d && { ...d, blocked: d.blocked.filter((b) => b.slug !== slug) });
      setNotice({ tone: 'ok', text: 'Character unblocked.' });
    } catch (e: any) { setNotice({ tone: 'warn', text: e.message || 'Could not unblock.' }); }
  }

  async function loadExport() {
    setExportJson('');
    setShowExport(true);
    try {
      const r = await api<Record<string, unknown>>('/api/account/export');
      setExportJson(JSON.stringify(r, null, 2));
    } catch (e: any) { setExportJson(`Could not export data: ${e.message || 'unknown error'}`); }
  }

  function downloadExport() {
    const blob = new Blob([exportJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'heartsync-export.json'; a.click();
    URL.revokeObjectURL(url);
  }

  async function deleteAccount() {
    await api('/api/account', { method: 'DELETE', body: JSON.stringify({ confirm: 'DELETE' }) });
    await logout();
    navigate('/', { replace: true });
  }

  if (error) return <div className="page-center" role="alert"><h2>Account unavailable</h2><p>{error}</p></div>;
  if (!user) return null;

  return (
    <div className="page account-page">
      <header className="page-head">
        <span className="eyebrow"><IconUser size={14} /> Profile</span>
        <h1>Your account</h1>
        <p>Manage your details, privacy, age assurance and safety settings.</p>
      </header>

      {notice && (
        <div className={`notice ${notice.tone}`} role={notice.tone === 'warn' ? 'alert' : 'status'} onClick={() => setNotice(null)}>
          {notice.tone === 'ok' ? <IconCheck size={18} /> : <IconInfo size={18} />}<span>{notice.text}</span>
        </div>
      )}

      <div className="account-grid">
        {/* Identity */}
        <section className="account-card">
          <div className="account-avatar" aria-hidden>{user.displayName.slice(0, 1).toUpperCase()}</div>
          <div className="account-ident">
            <h2>{user.displayName}</h2>
            <p className="muted">{user.email}</p>
            <span className="plan-chip">{user.plan === 'free' ? 'Spark · Free' : user.plan}</span>
          </div>
          <form className="account-form" onSubmit={saveName}>
            <label>Display name
              <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            </label>
            <button className="btn btn-sm" disabled={savingName || name.trim() === user.displayName}>{savingName ? <Spinner small /> : 'Save name'}</button>
          </form>
          <form className="account-form" onSubmit={changePassword}>
            <label>Password
              <input type="password" placeholder="••••••••" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
            </label>
            <label>New password
              <input type="password" placeholder="At least 8 characters" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            </label>
            <label>Confirm new password
              <input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
            </label>
            {pwError && <div className="form-error" role="alert">{pwError}</div>}
            <button className="btn btn-sm btn-outline" disabled={pwBusy || !pw.current || !pw.next}>{pwBusy ? <Spinner small /> : 'Change password'}</button>
          </form>
          <p className="muted small">Member since {new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
        </section>

        {/* Age assurance */}
        <section className="account-card">
          <div className="card-title-row">
            <h3><IconShield size={18} /> Age assurance</h3>
            <span className={`status-pill ${verified ? 'ok' : 'pending'}`}>{verified ? 'Verified 18+' : 'Not verified'}</span>
          </div>
          {verified && assurance ? (
            <>
              <dl className="account-facts">
                <div><dt>Status</dt><dd>Adult age assurance passed</dd></div>
                <div><dt>Method</dt><dd>Document-assisted on-device check ({assurance.documentType?.replace('_', ' ')})</dd></div>
                <div><dt>Birth year</dt><dd>{assurance.birthYear}</dd></div>
                <div><dt>Verified</dt><dd>{new Date(assurance.verifiedAt).toLocaleDateString()}</dd></div>
                {assurance.expiresAt && <div><dt>Document expiry</dt><dd>{new Date(assurance.expiresAt).toLocaleDateString()}</dd></div>}
              </dl>
              <p className="muted small">We store only this result — never your document image or full date of birth.</p>
              <button className="btn btn-sm btn-outline" onClick={async () => {
                const r = await api<{ user: User }>('/api/auth/age-assurance', { method: 'POST', body: JSON.stringify({} ) }).catch(() => null);
                await refresh();
                if (!r) setNotice({ tone: 'warn', text: 'Re-verification needs your document again.' });
              }}>Re-verify</button>
            </>
          ) : (
            <>
              <p>Profiles and messaging are locked until you complete document-assisted age assurance.</p>
              <Link to="/assurance?next=/discover" className="btn btn-sm">Complete age assurance</Link>
            </>
          )}
        </section>

        {/* Activity */}
        <section className="account-card">
          <h3><IconUser size={18} /> Activity</h3>
          <div className="stat-row">
            <div className="stat"><strong>{data?.stats.conversations ?? '—'}</strong><span>Conversations</span></div>
            <div className="stat"><strong>{data?.stats.messages ?? '—'}</strong><span>Messages exchanged</span></div>
            <div className="stat"><strong>{data?.stats.conversations ?? 0}/50</strong><span>Characters met</span></div>
          </div>
          <Link to="/messages" className="btn btn-sm btn-outline">Open messages</Link>
        </section>

        {/* Blocked */}
        <section className="account-card">
          <h3><IconLock size={18} /> Blocked characters</h3>
          {data && data.blocked.length === 0 && <p className="muted">You haven’t blocked anyone. You can block any character from their profile or a conversation.</p>}
          {data && data.blocked.length > 0 && (
            <ul className="blocked-list">
              {data.blocked.map((b) => (
                <li key={b.slug}>
                  <img src={b.avatarUrl} alt="" width={40} height={40} />
                  <div><strong>{b.name}</strong><span className="muted small">Blocked {timeAgo(b.blockedAt)}</span></div>
                  <button className="btn btn-sm btn-outline" onClick={() => unblock(b.slug)}>Unblock</button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Reports */}
        <section className="account-card">
          <h3><IconShield size={18} /> Your reports</h3>
          {data && data.reports.length === 0 && <p className="muted">No reports filed. Reporting a character helps us keep HeartSync safe.</p>}
          {data && data.reports.length > 0 && (
            <ul className="report-list">
              {data.reports.map((r) => (
                <li key={r.id}>
                  <div>
                    <strong>{r.name}</strong> · <span className="muted">{r.category.replace(/_/g, ' ')}</span>
                    <div className="muted small">Ref #{r.id} · {new Date(r.createdAt).toLocaleDateString()}</div>
                  </div>
                  <span className={`status-pill ${r.status === 'closed' ? 'ok' : 'pending'}`}>{r.status === 'closed' ? 'Reviewed' : 'Received'}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Privacy & danger zone */}
        <section className="account-card">
          <h3><IconInfo size={18} /> Privacy & data</h3>
          <p>Download a copy of your account data and conversations at any time.</p>
          <div className="btn-row">
            <button className="btn btn-sm btn-outline" onClick={loadExport}>Export my data</button>
            <button className="btn btn-sm btn-outline" onClick={() => setShowExport(true)}>View export</button>
          </div>
          <hr className="divider" />
          <h4 className="danger-title"><IconTrash size={16} /> Danger zone</h4>
          <p className="muted small">Deleting your account permanently removes your profile, conversations, memories and reports. This cannot be undone.</p>
          <button className="btn btn-sm btn-danger" onClick={() => setShowDelete(true)}>Delete account</button>
        </section>
      </div>

      {showExport && (
        <Modal title="Your data export" subtitle="Everything HeartSync holds about your account" onClose={() => setShowExport(false)}>
          {exportJson ? (
            <>
              <div className="btn-row">
                <button className="btn btn-sm" onClick={downloadExport}>Download JSON</button>
              </div>
              <pre className="export-pre">{exportJson}</pre>
            </>
          ) : <div className="page-center small"><Spinner small /> Preparing export…</div>}
        </Modal>
      )}
      {showDelete && (
        <ConfirmDialog
          title="Delete your HeartSync account?"
          message="This permanently removes your account, all conversations, AI memories, blocks and reports. There is no way to recover it. Active paid subscriptions are not refunded automatically — cancel them in the billing portal first."
          confirmLabel="Delete my account"
          danger
          onConfirm={deleteAccount}
          onClose={() => setShowDelete(false)}
        />
      )}
    </div>
  );
}
