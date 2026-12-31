import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type Persona } from '../lib/api';
import { AIBadge, Spinner } from '../components/Brand';
import { ConfirmDialog, ReportDialog } from '../components/Modal';
import { IconHeart, IconLock, IconMessage, IconShield } from '../components/Layout';

type DetailResponse = { profile: Persona; blocked: boolean; threadId: string | null };

export default function PersonaDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<DetailResponse | null>(null);
  const [error, setError] = useState('');
  const [imgIndex, setImgIndex] = useState(0);
  const [starting, setStarting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [showBlock, setShowBlock] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!slug) return;
    setData(null); setError(''); setImgIndex(0);
    api<DetailResponse>(`/api/profiles/${slug}`)
      .then(setData)
      .catch((e) => setError(e.message || 'Profile could not be loaded.'));
  }, [slug]);

  if (error) {
    return (
      <div className="empty-state error" role="alert" style={{ margin: '60px auto' }}>
        <h3>Profile unavailable</h3>
        <p>{error}</p>
        <Link to="/discover" className="btn">Back to Discover</Link>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page-loader" role="status" aria-live="polite"><Spinner /><span>Loading profile…</span></div>
    );
  }

  const p = data.profile;
  const blocked = data.blocked;

  async function startConversation(starter?: string) {
    if (!p || blocked) return;
    setStarting(true); setActionError('');
    try {
      const r = await api<{ conversation: { id: string }; created: boolean }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({ slug: p.slug })
      });
      const id = r.conversation.id;
      navigate(`/messages/${id}${starter ? `?starter=${encodeURIComponent(starter)}` : ''}`);
    } catch (e: any) {
      if (e.code === 'PLAN_LIMIT') {
        setActionError(`${e.message} You can upgrade to unlock more conversations.`);
      } else {
        setActionError(e.message || 'We could not open the conversation.');
      }
    } finally { setStarting(false); }
  }

  async function toggleBlock() {
    if (!p) return;
    const res = await api<{ blocked: boolean }>('/api/blocks', {
      method: 'POST',
      body: JSON.stringify({ slug: p.slug, blocked: !blocked })
    });
    setData((d) => (d ? { ...d, blocked: res.blocked } : d));
    setNotice(res.blocked ? `You blocked ${p.name}. She can no longer appear in your conversations.` : `${p.name} has been unblocked.`);
  }

  return (
    <div className="profile-page">
      <div className="container">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/discover">← Back to Discover</Link>
          <span>/</span>
          <span>{p.regionLabel}</span>
          <span>/</span>
          <span className="current">{p.name}</span>
        </nav>

        {notice && <div className="form-success" role="status">{notice}</div>}
        {actionError && (
          <div className="form-error" role="alert" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>{actionError}</span>
            {actionError.toLowerCase().includes('upgrade') && <Link to="/upgrade" className="btn" style={{ padding: '6px 14px', fontSize: '0.8rem' }}>See plans</Link>}
          </div>
        )}

        <div className="profile-grid">
          {/* Gallery */}
          <section className="profile-gallery" aria-label="Profile gallery">
            <div className="profile-main-img">
              <img src={p.gallery[imgIndex]} alt={`Illustrated portrait of ${p.name}, an AI-generated character`} width={520} height={600} />
              <div className="profile-img-badges">
                <span className="tag tag-region">{p.region === 'us' ? '🇺🇸 United States' : '🇪🇺 Europe'}</span>
                <AIBadge />
              </div>
            </div>
            <div className="gallery-thumbs" role="tablist" aria-label="Portrait views">
              {p.gallery.map((src, i) => (
                <button key={src} role="tab" aria-selected={i === imgIndex} className={`gallery-thumb${i === imgIndex ? ' active' : ''}`} onClick={() => setImgIndex(i)} aria-label={`View portrait ${i + 1}`}>
                  <img src={src} alt="" loading="lazy" width={84} height={96} />
                </button>
              ))}
            </div>
            <p className="gallery-caption"><IconLock size={13} /> Portrait is an original illustration generated for {p.name}, an AI character.</p>
          </section>

          {/* Info */}
          <section className="profile-info">
            <div className="profile-title-row">
              <div>
                <span className="eyebrow">{p.archetype}</span>
                <h1>{p.name} <span className="age">{p.age}</span></h1>
                <p className="profile-loc">{p.city}, {p.country} · <span>fictional AI location</span></p>
              </div>
            </div>

            <div className="profile-ai-disclosure">
              <AIBadge />
              <p>{p.disclosure}. {p.name} is a fictional, AI-generated companion with a written personality — she cannot meet up, send real photos, or exist outside HeartSync. Conversations are generated by AI.</p>
            </div>

            <p className="profile-tagline">“{p.tagline}”</p>
            <p className="profile-bio">{p.bio}</p>

            <div className="profile-actions">
              <button className="btn btn-lg" onClick={() => startConversation()} disabled={starting || blocked}>
                <IconMessage size={18} /> {starting ? 'Opening conversation…' : data.threadId ? 'Continue conversation' : 'Start a conversation'}
              </button>
              <button className="btn btn-ghost btn-lg" onClick={() => setShowReport(true)}><IconShield size={17} /> Report</button>
              <button className="btn btn-ghost btn-lg" onClick={() => setShowBlock(true)} disabled={blocked}>{blocked ? 'Blocked' : <><IconLock size={16} /> Block</>}</button>
            </div>
            {blocked && (
              <div className="blocked-banner">
                You have blocked {p.name}. Conversation is disabled until you unblock her.
                <button className="link-btn" onClick={() => setShowBlock(true)}>Unblock</button>
              </div>
            )}

            <div className="profile-details-grid">
              <div className="detail-card"><h4>Personality</h4><p>{p.personality}</p></div>
              <div className="detail-card"><h4>What she does</h4><p>{p.work}</p></div>
              <div className="detail-card"><h4>Conversation style</h4><p>{typeof p.commStyle === 'string' ? p.commStyle : [p.commStyle.pace, p.commStyle.tone, p.commStyle.style].filter(Boolean).join(' · ')}</p></div>
              <div className="detail-card"><h4>A dream she talks about</h4><p>{p.dream}</p></div>
            </div>

            <div className="profile-block">
              <h3>Interests</h3>
              <div className="tag-row">{p.interests.map((i) => <span key={i} className="tag tag-lg">{i}</span>)}</div>
            </div>

            <div className="profile-lists">
              <div><h4>She lights up for</h4><ul>{(p.loves || []).map((l, i) => <li key={i}>{l}</li>)}</ul></div>
              <div><h4>She'll gently push back on</h4><ul>{(p.dislikes || []).map((l, i) => <li key={i}>{l}</li>)}</ul></div>
              <div><h4>Small quirks</h4><ul>{(p.quirks || []).map((l, i) => <li key={i}>{l}</li>)}</ul></div>
            </div>

            <div className="starters">
              <h3><IconHeart size={18} /> Conversation starters</h3>
              <p>Pick one to open the chat with {p.name} — she'll reply right away.</p>
              <div className="starter-grid">
                {(p.starters || []).map((s) => (
                  <button key={s} className="starter" disabled={starting || blocked} onClick={() => startConversation(s)}>
                    <span>{s}</span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>

      {showReport && (
        <ReportDialog slug={p.slug} personaName={p.name} conversationId={data.threadId} onClose={() => setShowReport(false)} onReported={() => setNotice(`Your report about ${p.name} was sent to our safety team.`)} />
      )}
      {showBlock && (
        <ConfirmDialog
          title={blocked ? `Unblock ${p.name}?` : `Block ${p.name}?`}
          message={blocked
            ? 'Unblocking restores your conversation history and lets you message her again.'
            : `Blocking hides ${p.name} from your conversations and prevents messaging. You can unblock in your account at any time.`}
          confirmLabel={blocked ? 'Unblock' : 'Block'}
          danger={!blocked}
          onConfirm={toggleBlock}
          onClose={() => setShowBlock(false)}
        />
      )}
    </div>
  );
}
