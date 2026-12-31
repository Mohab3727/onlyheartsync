import { Link } from 'react-router-dom';
import { AIBadge } from './Brand';
import type { Persona } from '../lib/api';

export function PersonaCard({ p }: { p: Persona }) {
  return (
    <article className="persona-card">
      <div className="persona-media">
        <img src={p.gallery?.[0] || p.avatarUrl} alt={`Illustrated portrait of ${p.name}, an AI character`} loading="lazy" decoding="async" width={320} height={368} />
        <div className="persona-media-top">
          <span className="tag tag-region">{p.region === 'us' ? '🇺🇸 USA' : '🇪🇺 Europe'}</span>
          <AIBadge subtle />
        </div>
        <div className="persona-media-bottom">
          <div>
            <div className="persona-name">{p.name}<span className="persona-age">{p.age}</span></div>
            <div className="persona-city">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" /></svg>
              {p.city}, {p.country}
            </div>
          </div>
        </div>
      </div>
      <div className="persona-body">
        <div className="persona-archetype">{p.archetype}</div>
        <p className="persona-tagline">{p.tagline}</p>
        <div className="persona-tags">
          {p.interests.slice(0, 2).map((i) => <span key={i} className="tag">{i}</span>)}
          {p.interests.length > 2 && <span className="tag">+{p.interests.length - 2}</span>}
        </div>
        <Link to={`/discover/${p.slug}`} className="persona-cta" aria-label={`View ${p.name}'s profile`}>
          <span>View profile</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </Link>
      </div>
    </article>
  );
}

export function PersonaSkeletonCard() {
  return (
    <div className="skeleton-card" aria-hidden="true">
      <div className="skeleton sk-media" />
      <div className="sk-body">
        <div className="skeleton" style={{ height: 10, width: '42%' }} />
        <div className="skeleton" style={{ height: 14, width: '92%' }} />
        <div className="skeleton" style={{ height: 14, width: '74%' }} />
        <div className="skeleton" style={{ height: 22, width: '60%', borderRadius: 999 }} />
      </div>
    </div>
  );
}
