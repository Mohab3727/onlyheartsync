import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, type Persona, type Region } from '../lib/api';
import { PersonaCard, PersonaSkeletonCard } from '../components/PersonaCard';
import { AIBadge } from '../components/Brand';

type ProfilesResponse = {
  profiles: Persona[];
  total: number;
  counts: { us: number; eu: number };
  vibes: string[];
  regions: Record<string, Region>;
  disclosure: string;
};

const REGION_TABS = [
  { key: '', label: 'All personalities', flag: '✦' },
  { key: 'us', label: 'American', flag: '🇺🇸' },
  { key: 'eu', label: 'European', flag: '🇪🇺' }
];

export default function Discover() {
  const [params, setParams] = useSearchParams();
  const region = params.get('region') || '';
  const q = params.get('q') || '';
  const vibe = params.get('vibe') || '';
  const sort = params.get('sort') || 'recommended';

  const [data, setData] = useState<ProfilesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState(q);
  const reqSeq = useRef(0);

  const setParam = useCallback((key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  }, [params, setParams]);

  // Debounce the search box into the URL.
  useEffect(() => {
    const t = setTimeout(() => { if (query !== q) setParam('q', query.trim()); }, 260);
    return () => clearTimeout(t);
  }, [query, q, setParam]);

  useEffect(() => {
    const seq = ++reqSeq.current;
    setLoading(true);
    setError('');
    const qs = new URLSearchParams();
    if (region) qs.set('region', region);
    if (q) qs.set('q', q);
    if (vibe) qs.set('vibe', vibe);
    if (sort && sort !== 'recommended') qs.set('sort', sort);
    api<ProfilesResponse>(`/api/profiles${qs.toString() ? `?${qs}` : ''}`)
      .then((r) => { if (seq === reqSeq.current) { setData(r); setLoading(false); } })
      .catch((e) => { if (seq === reqSeq.current) { setError(e.message || 'Profiles could not be loaded.'); setLoading(false); } });
  }, [region, q, vibe, sort]);

  useEffect(() => { setQuery(q); }, [q]);

  const usList = useMemo(() => (data?.profiles || []).filter((p) => p.region === 'us'), [data]);
  const euList = useMemo(() => (data?.profiles || []).filter((p) => p.region === 'eu'), [data]);
  const hasFilters = !!(region || q || vibe || sort !== 'recommended');

  function resetFilters() {
    setQuery('');
    setParams(new URLSearchParams(), { replace: true });
  }

  return (
    <main className="discover">
      <div className="container">
        {/* Header */}
        <header className="discover-head">
          <span className="eyebrow">Discover</span>
          <h1>Fifty personalities. <em>Zero</em> illusions.</h1>
          <p>
            Meet 25 American and 25 European AI characters, each written with her own story, humour and way of talking.
            Every profile is clearly labelled as an AI-generated character — never a real person.
          </p>
          <div className="discover-counts" aria-live="polite">
            <div><strong>{data?.counts.us ?? 25}</strong><span>🇺🇸 American AI personalities</span></div>
            <div><strong>{data?.counts.eu ?? 25}</strong><span>🇪🇺 European AI personalities</span></div>
            <div><strong>50</strong><span>Total AI profiles</span></div>
          </div>
        </header>

        {/* Controls */}
        <div className="discover-controls">
          <div className="region-tabs" role="tablist" aria-label="Filter by region">
            {REGION_TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={region === t.key}
                className={`region-tab${region === t.key ? ' active' : ''}`}
                onClick={() => setParam('region', t.key)}
              >
                <span aria-hidden="true">{t.flag}</span> {t.label}
                {t.key === 'us' && <span className="count">{data?.counts.us ?? 25}</span>}
                {t.key === 'eu' && <span className="count">{data?.counts.eu ?? 25}</span>}
                {t.key === '' && <span className="count">50</span>}
              </button>
            ))}
          </div>

          <div className="discover-filters">
            <div className="search-field">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
              <input
                type="search"
                aria-label="Search personalities by name, city, country or interest"
                placeholder="Search name, city or interest…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && <button className="clear-btn" aria-label="Clear search" onClick={() => setQuery('')}>✕</button>}
            </div>
            <select aria-label="Filter by personality style" value={vibe} onChange={(e) => setParam('vibe', e.target.value)}>
              <option value="">All personality styles</option>
              {(data?.vibes || []).map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
            <select aria-label="Sort personalities" value={sort} onChange={(e) => setParam('sort', e.target.value)}>
              <option value="recommended">Curated order</option>
              <option value="name">Name (A–Z)</option>
              <option value="age">Age (youngest first)</option>
              <option value="city">City (A–Z)</option>
            </select>
          </div>
        </div>

        <div className="discover-disclosure">
          <AIBadge subtle />
          <span>{data?.disclosure || 'Every HeartSync personality is an AI-generated character — not a real person.'}</span>
        </div>

        {/* Results */}
        {error && (
          <div className="empty-state error" role="alert">
            <div className="empty-icon">!</div>
            <h3>We couldn't load the profiles</h3>
            <p>{error}</p>
            <button className="btn" onClick={() => setParam('q', q)}>Try again</button>
          </div>
        )}

        {!error && loading && !data && (
          <div className="persona-grid" aria-busy="true" aria-label="Loading profiles">
            {Array.from({ length: 8 }).map((_, i) => <PersonaSkeletonCard key={i} />)}
          </div>
        )}

        {!error && data && data.profiles.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon">♡</div>
            <h3>No personalities match that search</h3>
            <p>{hasFilters ? 'Try a different name, city or style — or reset the filters to see all 50 characters.' : 'Profiles will appear here soon.'}</p>
            {hasFilters && <button className="btn" onClick={resetFilters}>Reset filters</button>}
          </div>
        )}

        {!error && data && data.profiles.length > 0 && (
          <div className={loading ? 'results loading' : 'results'}>
            {(!region || region === 'us') && usList.length > 0 && (
              <section className="region-section" aria-labelledby="region-us">
                <div className="region-section-head">
                  <div>
                    <span className="region-chip us">🇺🇸 United States</span>
                    <h2 id="region-us">The American Collection</h2>
                  </div>
                  <span className="muted">{usList.length} character{usList.length === 1 ? '' : 's'}</span>
                </div>
                <div className="persona-grid">
                  {usList.map((p) => <PersonaCard key={p.slug} p={p} />)}
                </div>
              </section>
            )}
            {(!region || region === 'eu') && euList.length > 0 && (
              <section className="region-section" aria-labelledby="region-eu">
                <div className="region-section-head">
                  <div>
                    <span className="region-chip eu">🇪🇺 Europe</span>
                    <h2 id="region-eu">The European Collection</h2>
                  </div>
                  <span className="muted">{euList.length} character{euList.length === 1 ? '' : 's'}</span>
                </div>
                <div className="persona-grid">
                  {euList.map((p) => <PersonaCard key={p.slug} p={p} />)}
                </div>
              </section>
            )}
          </div>
        )}

        <p className="discover-footnote">
          Curious how conversations work? <Link to="/ai-disclosure">Read our AI disclosure</Link> or visit the <Link to="/safety">Safety Center</Link>.
        </p>
      </div>
    </main>
  );
}
